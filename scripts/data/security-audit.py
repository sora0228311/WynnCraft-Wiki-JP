"""F-06 bounded offline security review; reports never include matched content."""
import argparse,hashlib,importlib.metadata,json,re,subprocess,sys
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
import tarfile,struct
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[2]
TEXT={'.md','.json','.js','.mjs','.cjs','.py','.yml','.yaml','.txt','.css','.html','.svg','.xml','.toml','.ini','.psv'}
SECRET=[re.compile(x) for x in (r'\bgh[pousr]_[A-Za-z0-9]{36,}\b',r'\bgithub_pat_[A-Za-z0-9_]{60,}\b',r'\bAKIA[A-Z0-9]{16}\b',r'\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b',r'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----',r'\bAIza[A-Za-z0-9_-]{35}\b')]
CODE_REVIEW=[('DYNAMIC_CODE',re.compile(r'\b(?:eval|Function)\s*\(')),('HTML_SINK',re.compile(r'\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b')),('NETWORK_CALL',re.compile(r'\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|urlopen)\s*\(')),('FILE_DELETE',re.compile(r'\b(?:rmtree|unlink|rmSync)\s*\('))]
ACTIONS={'actions/checkout':'v4','actions/setup-node':'v4','actions/setup-python':'v5','actions/upload-artifact':'v4','actions/download-artifact':'v4','actions/configure-pages':'v5','actions/upload-pages-artifact':'v3','actions/deploy-pages':'v4'}
def ident(s):return hashlib.sha256(s.encode()).hexdigest()[:16]
class Audit:
    def __init__(self):self.issues=set();self.files=0;self.deps=[];self.history={'status':'not_requested'};self.vulnerabilityStatus='not_checked_offline';self.metadataFiles=0;self.archiveMembers=0
    def flag(self,level,code,path):self.issues.add((level,code,ident(path)))
    def report(self):
        findings=[dict(severity=s,code=c,fileId=p) for s,c,p in sorted(self.issues)]
        return dict(schemaVersion=1,status='blocked' if any(x[0]=='block' for x in self.issues) else 'pass_with_review' if findings else 'pass',files=self.files,findings=findings,dependencyInventory=self.deps,networkUsed=False,publicationApproval=False,vulnerabilityStatus=self.vulnerabilityStatus,history=self.history,metadataFiles=self.metadataFiles,archiveMembers=self.archiveMembers,secretValuesIncluded=False)
    def text(self,p,s,source=False):
        if any(r.search(s) for r in SECRET):self.flag('block','CREDENTIAL_PATTERN',p)
        if source and p.startswith(('docs/javascripts/','scripts/')) and not p.endswith('security-audit.py'):
            for name,rx in CODE_REVIEW:
                if rx.search(s):self.flag('review',name,p)
        if p.startswith('docs/') and re.search(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b',s):self.flag('review','POSSIBLE_CONTACT',p)
class Markup(HTMLParser):
    def __init__(self,a,path):super().__init__(convert_charrefs=True);self.a=a;self.path=path
    def handle_startendtag(self,tag,attrs):self.handle_starttag(tag,attrs)
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        for k,v in attrs:
            if k.startswith('on') or k=='srcdoc':self.a.flag('block','ACTIVE_ATTRIBUTE',self.path)
            if v is not None and k in ('href','src','action','formaction','xlink:href'):
                norm=re.sub(r'[\x00-\x20\x7f]+','',v).lower()
                if norm.startswith(('javascript:','vbscript:','data:text/html','data:image/svg+xml')):self.a.flag('block','ACTIVE_URL',self.path)
                if norm.startswith('http:'):self.a.flag('review','INSECURE_URL',self.path)
        if tag in ('script','iframe','object','embed','form'):
            src=d.get('src') or d.get('data') or d.get('action') or ''
            if src.startswith(('https:','http:','//')):self.a.flag('block','EXTERNAL_ACTIVE_RESOURCE',self.path)
            if tag in ('iframe','object','embed'):self.a.flag('review','EMBEDDED_CONTENT',self.path)

def safe_relative(rel):
    if not isinstance(rel,str) or not rel or '\\' in rel or ':' in rel or any(ord(c)<32 or ord(c)==127 for c in rel):raise ValueError('PATH_INVALID')
    if rel.startswith('/') or any(x in ('','.','..') for x in rel.split('/')):raise ValueError('PATH_INVALID')
    return PurePosixPath(rel)
def safe_under(root,rel):
    root=root.resolve(strict=True);name=safe_relative(rel);p=root
    for part in name.parts:
        p=p/part
        if p.is_symlink():raise ValueError('SYMLINK')
    if root not in p.resolve(strict=True).parents:raise ValueError('PATH_ESCAPE')
    return p
def inspect_archive(a,archive):
    # Only ordinary files/directories; all names checked before any extraction.
    seen=set();total=0
    if archive.is_symlink() or not archive.is_file() or archive.stat().st_size>256*1024*1024:raise ValueError('ARCHIVE_LIMIT')
    with tarfile.open(archive,'r:') as t:
        for m in t:
            if len(seen)>=20000:raise ValueError('ARCHIVE_LIMIT')
            name=m.name
            if name in ('.','./') and m.isdir():continue
            if name.startswith('./'):name=name[2:]
            if m.isdir():name=name.rstrip('/')
            safe_relative(name)
            if name in seen or not (m.isfile() or m.isdir()) or m.size<0:raise ValueError('ARCHIVE_MEMBER')
            seen.add(name);total+=m.size
            if total>256*1024*1024:raise ValueError('ARCHIVE_LIMIT')
    if 'index.html' not in seen:raise ValueError('ARCHIVE_INDEX')
    a.archiveMembers=len(seen)
def inspect_image(a,path,p):
    # Structural metadata detection only. No decoding personal metadata or pixels.
    if p.stat().st_size>32*1024*1024:raise ValueError('IMAGE_LIMIT')
    b=p.read_bytes();a.metadataFiles+=1;kind=p.suffix.lower();found=False
    if kind=='.png':
        if not b.startswith(b'\x89PNG\r\n\x1a\n'):raise ValueError('IMAGE_FORMAT')
        i=8;ended=False
        while i+12<=len(b):
            size=int.from_bytes(b[i:i+4],'big');tag=b[i+4:i+8];end=i+12+size
            if end>len(b):raise ValueError('IMAGE_FORMAT')
            if tag in (b'tEXt',b'zTXt',b'iTXt',b'eXIf',b'tIME'):found=True
            i=end
            if tag==b'IEND':ended=True;break
        if not ended or i!=len(b):raise ValueError('IMAGE_FORMAT')
    elif kind in ('.jpg','.jpeg'):
        if not b.startswith(b'\xff\xd8'):raise ValueError('IMAGE_FORMAT')
        # Detect metadata signatures; not a full JPEG parser.
        found=any(x in b for x in (b'Exif\x00\x00',b'http://ns.adobe.com/xap/',b'Photoshop 3.0',b'\xff\xfe'))
    elif kind=='.webp':
        if not b.startswith(b'RIFF') or b[8:12]!=b'WEBP':raise ValueError('IMAGE_FORMAT')
        found=any(x in b for x in (b'EXIF',b'XMP '))
    elif kind=='.gif':
        if not b.startswith((b'GIF87a',b'GIF89a')):raise ValueError('IMAGE_FORMAT')
        found=b'\x21\xfe' in b
    else:return
    if found:a.flag('review','IMAGE_METADATA_PRESENT',path)
def inspect_history(a,root):
    # Existing local Git objects only. No fetch, no credential/remote settings.
    def git(*args):return subprocess.check_output(['git',*args],cwd=root,timeout=20,stderr=subprocess.DEVNULL)
    commits=git('rev-list','--max-count=21','HEAD').decode().splitlines()
    shallow=git('rev-parse','--is-shallow-repository').strip()==b'true'
    seen=set();total=0;scanned=0;limited=len(commits)>20
    for commit in commits[:20]:
        for entry in git('ls-tree','-rz',commit).split(b'\0'):
            if not entry:continue
            meta,rel=entry.split(b'\t',1);mode,kind,oid=meta.decode().split()
            name=rel.decode('utf-8',errors='replace')
            if kind!='blob' or oid in seen:continue
            if Path(name).suffix.lower() not in TEXT and Path(name).name!='.env':continue
            size=int(git('cat-file','-s',oid))
            if size>4*1024*1024 or total+size>64*1024*1024 or len(seen)>=3000:
                limited=True;continue
            seen.add(oid);total+=size;scanned+=1
            b=git('cat-file','blob',oid)
            if any(rx.search(b.decode('utf-8',errors='replace')) for rx in SECRET):a.flag('block','HISTORICAL_CREDENTIAL_PATTERN',oid)
    a.history=dict(status='limited' if limited or shallow else 'local_head_ancestry_scanned',commits=min(len(commits),20),blobs=scanned,shallow=shallow,remoteFetched=False)
    if limited or shallow:a.flag('review','HISTORY_SCOPE_LIMITED','history')
def compare_advisories(a,advisories):
    # Operator-supplied local, explicitly scoped snapshot. No external requests.
    from packaging.specifiers import SpecifierSet
    from packaging.version import Version
    if not isinstance(advisories,dict) or set(advisories)!= {'schemaVersion','source','asOf','entries'} or advisories['schemaVersion']!=1 or not isinstance(advisories['source'],str) or not advisories['source'] or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',advisories['asOf']) or not isinstance(advisories['entries'],list) or len(advisories['entries'])>10000:raise ValueError('ADVISORY_FORMAT')
    for entry in advisories['entries']:
        if not isinstance(entry,dict) or set(entry)!= {'package','affected','id'} or not re.fullmatch(r'[A-Za-z0-9_.-]{1,100}',entry['package']) or not re.fullmatch(r'[A-Za-z0-9_-]{1,80}',entry['id']):raise ValueError('ADVISORY_FORMAT')
        spec=SpecifierSet(entry['affected'])
        for d in a.deps:
            if d['name'].lower().replace('_','-')==entry['package'].lower().replace('_','-') and d['installed'] and Version(d['installed']) in spec:
                a.flag('block','LOCAL_ADVISORY_MATCH',d['name']+':'+entry['id'])
    a.vulnerabilityStatus='local_snapshot_compared_not_complete'

def read_text(p):
    if p.stat().st_size>32*1024*1024:raise ValueError('FILE_LIMIT')
    return p.read_text(encoding='utf-8')
def inspect_site(a,site):
    if not site.is_dir() or site.is_symlink() or not (site/'index.html').is_file():raise ValueError('SITE_INVALID')
    for p in site.rglob('*'):
        rel=p.relative_to(site).as_posix()
        if p.is_symlink():a.flag('block','SYMLINK',rel);continue
        if not p.is_file():continue
        if any(x.startswith('.') for x in rel.split('/')) or p.suffix.lower() in ('.pem','.key','.env','.py','.mjs','.cjs','.yml','.yaml','.sql','.sqlite','.bak','.zip') or rel.split('/')[0] in ('management','tests','scripts','data'):
            a.flag('block','PRIVATE_ARTIFACT',rel)
        if p.suffix.lower() in TEXT:
            a.files+=1;s=read_text(p);a.text(rel,s)
            if p.suffix.lower() in ('.html','.svg'):Markup(a,rel).feed(s)
        elif p.suffix.lower() in ('.png','.jpg','.jpeg','.webp','.gif','.pdf'):a.flag('review','BINARY_MANUAL_REVIEW',rel);inspect_image(a,rel,p)
def inspect_workflow(a,path,s):
    import yaml
    obj=yaml.load(s,Loader=yaml.BaseLoader)
    def bad(code):a.flag('block',code,path)
    if not isinstance(obj,dict):bad('WORKFLOW_FORMAT');return
    on=obj.get('on',{})
    if not isinstance(on,dict) or set(on)&{'schedule','pull_request_target','workflow_run'}:bad('UNAPPROVED_TRIGGER')
    if obj.get('permissions')!={'contents':'read'}:bad('WORKFLOW_PERMISSIONS')
    for name,j in obj.get('jobs',{}).items():
        allowed={'contents':'read'}
        if path=='.github/workflows/pages.yml' and name=='build':allowed={'contents':'read','pages':'read'}
        if path=='.github/workflows/pages.yml' and name=='deploy':allowed={'pages':'write','id-token':'write'}
        if j.get('permissions',obj.get('permissions'))!=allowed:bad('JOB_PERMISSIONS')
        if 'uses' not in j and (j.get('runs-on')!='ubuntu-24.04' or not str(j.get('timeout-minutes','')).isdigit() or not 1<=int(j['timeout-minutes'])<=25):bad('RUNNER_OR_TIMEOUT')
        if 'uses' in j and j['uses']!='./.github/workflows/wiki-checks.yml':bad('UNKNOWN_REUSABLE_WORKFLOW')
        for step in j.get('steps',[]):
            u=step.get('uses','')
            if u:
                name_ref,_,version=u.partition('@')
                if name_ref not in ACTIONS or version!=ACTIONS[name_ref]:bad('UNREVIEWED_ACTION')
                elif version==ACTIONS[name_ref]:a.flag('review','ACTION_NOT_SHA_PINNED',path)
                if name_ref=='actions/checkout' and step.get('with',{}).get('persist-credentials')!='false':bad('CHECKOUT_CREDENTIALS')
            run=step.get('run','')
            if re.search(r'\$\{\{\s*(?:secrets\.|github\.event\.(?:issue|pull_request|comment)\.)',run):bad('UNSAFE_EXPRESSION')
            if re.search(r'\b(?:curl|wget)\b|\b(?:pip|npm)\s+install\b[^\n]*(?:https?://|--index-url|--extra-index-url)',run):bad('UNAPPROVED_DOWNLOAD')
            if u=='actions/upload-artifact@v4':
                artifact=step.get('with',{})
                allowed_paths={'verified-wiki-site':{'${{ runner.temp }}/verified-site'},'wiki-verification':{'${{ runner.temp }}/wiki-unit','${{ runner.temp }}/wiki-browser'}}
                actual={x.strip() for x in artifact.get('path','').splitlines() if x.strip()}
                if artifact.get('name') not in allowed_paths or actual!=allowed_paths[artifact['name']]:bad('ARTIFACT_SCOPE')
    if path=='.github/workflows/pages.yml':
        jobs=obj.get('jobs',{})
        for n,dep in [('build','checks'),('deploy','build')]:
            j=jobs.get(n,{})
            if j.get('needs')!=dep or "github.ref == 'refs/heads/main'" not in j.get('if','') or 'always()' in j.get('if',''):bad('DEPLOY_GATE')
def inspect_repo(a,root):
    raw=subprocess.check_output(['git','ls-files','-z'],cwd=root,timeout=20)
    for rel in raw.decode().split('\0'):
        if not rel:continue
        p=safe_under(root,rel)
        if p.is_symlink() or not p.is_file():a.flag('block','TRACKED_FILE_INVALID',rel);continue
        if p.suffix.lower() in ('.pem','.key','.env') or p.name=='.env':a.flag('block','PRIVATE_TRACKED_FILE',rel)
        if p.suffix.lower() in TEXT:
            a.files+=1;s=read_text(p);a.text(rel,s,True)
            if rel.startswith('.github/workflows/') and p.suffix in ('.yml','.yaml'):inspect_workflow(a,rel,s)
        elif p.suffix.lower() in ('.png','.jpg','.jpeg','.webp','.gif','.pdf'):
            a.flag('review','BINARY_MANUAL_REVIEW',rel);inspect_image(a,rel,p)
    for rel in ('requirements.txt','tests/data/requirements.txt','tests/e2e/requirements.txt'):
        for line in read_text(root/rel).splitlines():
            if not line.strip() or line.startswith('#'):continue
            m=re.fullmatch(r'([A-Za-z0-9_-]+)((?:==|>=|<=|<|>)[0-9.,<>=]+)',line.strip())
            if not m:a.flag('block','DEPENDENCY_SOURCE',rel);continue
            name,version=m.groups()
            try:installed=importlib.metadata.version(name)
            except importlib.metadata.PackageNotFoundError:installed=None
            a.deps.append(dict(name=name,declared=version,installed=installed,vulnerabilityStatus='unverified'))
            if not version.startswith('=='):a.flag('review','DEPENDENCY_NOT_PINNED',rel)
def main():
    p=argparse.ArgumentParser();p.add_argument('--repo',action='store_true');p.add_argument('--site',type=Path);p.add_argument('--history',action='store_true');p.add_argument('--archive',type=Path);p.add_argument('--advisories',type=Path);args=p.parse_args()
    a=Audit()
    try:
        if args.repo:inspect_repo(a,ROOT)
        if args.site:inspect_site(a,args.site)
        if args.history:inspect_history(a,ROOT)
        if args.archive:inspect_archive(a,args.archive)
        if args.advisories:
            if not args.repo:raise ValueError('ADVISORY_REQUIRES_REPO')
            compare_advisories(a,json.loads(read_text(args.advisories)))
        if not any((args.repo,args.site,args.history,args.archive)):raise ValueError()
    except Exception:a.flag('block','AUDIT_INCOMPLETE','audit')
    report=a.report();print(json.dumps(report,ensure_ascii=False));return int(report['status']=='blocked')
if __name__=='__main__':sys.exit(main())
