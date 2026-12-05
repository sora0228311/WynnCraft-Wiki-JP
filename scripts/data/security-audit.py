"""F-06 bounded offline security review; reports never include matched content."""
import argparse,hashlib,importlib.metadata,json,re,subprocess,sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[2]
TEXT={'.md','.json','.js','.mjs','.cjs','.py','.yml','.yaml','.txt','.css','.html','.svg','.xml','.toml','.ini','.psv'}
SECRET=[re.compile(x) for x in (r'\bgh[pousr]_[A-Za-z0-9]{36,}\b',r'\bgithub_pat_[A-Za-z0-9_]{60,}\b',r'\bAKIA[A-Z0-9]{16}\b',r'\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b',r'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----',r'\bAIza[A-Za-z0-9_-]{35}\b')]
CODE_REVIEW=[('DYNAMIC_CODE',re.compile(r'\b(?:eval|Function)\s*\(')),('HTML_SINK',re.compile(r'\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b')),('NETWORK_CALL',re.compile(r'\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|urlopen)\s*\(')),('FILE_DELETE',re.compile(r'\b(?:rmtree|unlink|rmSync)\s*\('))]
ACTIONS={'actions/checkout':'v4','actions/setup-node':'v4','actions/setup-python':'v5','actions/upload-artifact':'v4','actions/download-artifact':'v4','actions/configure-pages':'v5','actions/upload-pages-artifact':'v3','actions/deploy-pages':'v4'}
def ident(s):return hashlib.sha256(s.encode()).hexdigest()[:16]
class Audit:
    def __init__(self):self.issues=set();self.files=0;self.deps=[]
    def flag(self,level,code,path):self.issues.add((level,code,ident(path)))
    def report(self):
        findings=[dict(severity=s,code=c,fileId=p) for s,c,p in sorted(self.issues)]
        return dict(schemaVersion=1,status='blocked' if any(x[0]=='block' for x in self.issues) else 'pass_with_review' if findings else 'pass',files=self.files,findings=findings,dependencyInventory=self.deps,networkUsed=False,publicationApproval=False,vulnerabilityStatus='not_checked_offline',secretValuesIncluded=False)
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
        elif p.suffix.lower() in ('.png','.jpg','.jpeg','.webp','.gif','.pdf'):a.flag('review','BINARY_MANUAL_REVIEW',rel)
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
                if name_ref not in ACTIONS or (version!=ACTIONS[name_ref] and not re.fullmatch(r'[0-9a-f]{40}',version)):bad('UNREVIEWED_ACTION')
                elif version==ACTIONS[name_ref]:a.flag('review','ACTION_NOT_SHA_PINNED',path)
                if name_ref=='actions/checkout' and step.get('with',{}).get('persist-credentials')!='false':bad('CHECKOUT_CREDENTIALS')
            run=step.get('run','')
            if re.search(r'\$\{\{\s*(?:secrets\.|github\.event\.(?:issue|pull_request|comment)\.)',run):bad('UNSAFE_EXPRESSION')
            if re.search(r'\b(?:curl|wget)\b|\b(?:pip|npm)\s+install\b[^\n]*(?:https?://|--index-url|--extra-index-url)',run):bad('UNAPPROVED_DOWNLOAD')
            if u=='actions/upload-artifact@v4':
                artifact=step.get('with',{})
                if artifact.get('name') not in ('verified-wiki-site','wiki-verification') or any(not x.strip().startswith('${{ runner.temp }}/') for x in artifact.get('path','').splitlines() if x.strip()):bad('ARTIFACT_SCOPE')
    if path=='.github/workflows/pages.yml':
        jobs=obj.get('jobs',{})
        for n,dep in [('build','checks'),('deploy','build')]:
            j=jobs.get(n,{})
            if j.get('needs')!=dep or "github.ref == 'refs/heads/main'" not in j.get('if','') or 'always()' in j.get('if',''):bad('DEPLOY_GATE')
def inspect_repo(a,root):
    raw=subprocess.check_output(['git','ls-files','-z'],cwd=root,timeout=20)
    for rel in raw.decode().split('\0'):
        if not rel:continue
        p=root/rel
        if p.is_symlink() or not p.is_file():a.flag('block','TRACKED_FILE_INVALID',rel);continue
        if p.suffix.lower() in ('.pem','.key','.env') or p.name=='.env':a.flag('block','PRIVATE_TRACKED_FILE',rel)
        if p.suffix.lower() in TEXT:
            a.files+=1;s=read_text(p);a.text(rel,s,True)
            if rel.startswith('.github/workflows/') and p.suffix in ('.yml','.yaml'):inspect_workflow(a,rel,s)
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
    p=argparse.ArgumentParser();p.add_argument('--repo',action='store_true');p.add_argument('--site',type=Path);args=p.parse_args()
    a=Audit()
    try:
        if args.repo:inspect_repo(a,ROOT)
        if args.site:inspect_site(a,args.site)
        if not args.repo and not args.site:raise ValueError()
    except Exception:a.flag('block','AUDIT_INCOMPLETE','audit')
    report=a.report();print(json.dumps(report,ensure_ascii=False));return int(report['status']=='blocked')
if __name__=='__main__':sys.exit(main())
