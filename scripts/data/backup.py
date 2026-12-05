"""F-07 offline independent ZIP snapshots. Never restore over a checkout."""
import argparse,datetime,hashlib,importlib.util,json,os,re,stat,subprocess,sys,tempfile,unicodedata,uuid,zipfile,shutil
from contextlib import contextmanager
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
SPEC=importlib.util.spec_from_file_location('security',ROOT/'scripts/data/security-audit.py')
SEC=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(SEC)
MAX_FILES=10000;MAX_FILE=32*1024*1024;MAX_TOTAL=128*1024*1024
MANIFEST='manifest.json';SCHEMA=1
DEFAULT_QUOTA=1024*1024*1024;DEFAULT_GENERATIONS=20
PRIVATE_NAMES={'.env','.netrc','.npmrc','.pypirc','credentials.json','secrets.json','id_rsa','id_ed25519'}
PRIVATE_SUFFIX={'.pem','.key','.p12','.pfx','.kdbx','.sqlite','.db','.bak','.zip','.tar','.gz','.7z'}
EXCLUDE_DIRS={'.git','__pycache__','node_modules','.pytest_cache','.venv','site','backups'}
IMAGES={'.png','.jpg','.jpeg','.webp','.gif'}
TEXT_NAMES={'.gitignore','.gitkeep','.gitattributes','.editorconfig','LICENSE','LICENSE.txt','Dockerfile'}
REQUIRED={'AGENTS.md','README.md','mkdocs.yml','management/tasks.json','management/progress.json','management/publication-manifest.json','data/dataset-types.json'}
def require(ok,code):
    if not ok:raise ValueError(code)
def sha(b):return hashlib.sha256(b).hexdigest()
def canonical(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode('utf-8')
def strict_json(b):
    def pairs(xs):
        d={}
        for k,v in xs:
            require(k not in d,'DUPLICATE_JSON_KEY');d[k]=v
        return d
    def constant(_):raise ValueError('JSON_CONSTANT')
    return json.loads(b,object_pairs_hook=pairs,parse_constant=constant)
def safe_name(name):
    p=SEC.safe_relative(name)
    require(unicodedata.normalize('NFC',name)==name,'PATH_NORMALIZATION')
    for x in p.parts:
        require(not x.endswith((' ',' .','.')) and not any(c in '<>:"|?*' for c in x),'PATH_INVALID')
        require(not re.fullmatch(r'(?i:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?',x),'RESERVED_NAME')
    return p
def excluded(name):
    p=safe_name(name);parts=[x.lower() for x in p.parts];last=parts[-1]
    return any(x in EXCLUDE_DIRS for x in parts[:-1]) or last in PRIVATE_NAMES or last.startswith('.env.') or p.suffix.lower() in PRIVATE_SUFFIX
def check_bytes(name,b):
    require(not excluded(name),'PRIVATE_PATH')
    p=Path(name)
    if p.suffix.lower() in SEC.TEXT or p.name in TEXT_NAMES:
        try:s=b.decode('utf-8')
        except UnicodeError:raise ValueError('TEXT_ENCODING') from None
        a=SEC.Audit();a.text(name,s)
        require(a.report()['status']!='blocked','CREDENTIAL_PATTERN')
        if p.suffix.lower()=='.json':strict_json(b)
    elif p.suffix.lower() in IMAGES:
        # Metadata inspection uses the shared F-06 parser only on disposable files.
        with tempfile.TemporaryDirectory(prefix='wiki-image-review-') as d:
            x=Path(d)/('image'+p.suffix.lower());x.write_bytes(b);a=SEC.Audit();SEC.inspect_image(a,name,x)
            require(not a.issues,'IMAGE_METADATA_REVIEW')
    else:raise ValueError('UNKNOWN_FILE_TYPE')
def git(root,*args):return subprocess.check_output(['git',*args],cwd=root,timeout=20,stderr=subprocess.DEVNULL)
def external_dir(root,folder):
    folder=Path(folder).absolute()
    require(folder.is_dir() and folder.resolve(strict=True)==folder,'DESTINATION_INVALID')
    root=root.resolve(strict=True)
    require(folder!=root and root not in folder.parents and folder not in root.parents,'DESTINATION_INSIDE_SOURCE')
    return folder
def collect(root):
    root=root.resolve(strict=True)
    require(Path(git(root,'rev-parse','--show-toplevel').decode().strip()).resolve()==root,'SOURCE_NOT_ROOT')
    require(not git(root,'status','--porcelain','--untracked-files=no'),'DIRTY_TRACKED_SOURCE')
    commit=git(root,'rev-parse','HEAD').decode().strip()
    names=git(root,'ls-files','-z').decode('utf-8').split('\0');files={};omitted=0;size=0;seen=set()
    for name in filter(None,names):
        safe_name(name)
        require(name.casefold() not in seen,'PATH_COLLISION');seen.add(name.casefold())
        if excluded(name):omitted+=1;continue
        p=SEC.safe_under(root,name)
        require(p.is_file() and p.stat().st_size<=MAX_FILE,'SOURCE_FILE_LIMIT')
        b=p.read_bytes();size+=len(b)
        require(size<=MAX_TOTAL and len(files)<MAX_FILES,'SOURCE_LIMIT')
        check_bytes(name,b);files[name]=b
    require(REQUIRED<=files.keys(),'REQUIRED_FILE_MISSING')
    version=strict_json(files['management/tasks.json'])['wikiVersion']
    require(re.fullmatch(r'ver\.\d+\.\d+\.\d+',version) is not None,'VERSION_INVALID')
    require(strict_json(files['management/progress.json'])['wikiVersion']==version,'VERSION_MISMATCH')
    # Check all tracked inputs twice; fail if HEAD or the working tree changed.
    require(git(root,'rev-parse','HEAD').decode().strip()==commit and not git(root,'status','--porcelain','--untracked-files=no'),'SOURCE_CHANGED')
    require(all(sha(SEC.safe_under(root,n).read_bytes())==sha(b) for n,b in files.items()),'SOURCE_CHANGED')
    return files,version,commit,omitted
def manifest_for(files,version,commit,omitted):
    return dict(schemaVersion=SCHEMA,kind='full',backupId=uuid.uuid4().hex,createdAt=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),wikiVersion=version,commit=commit,excludedTrackedCount=omitted,files=[dict(path=n,size=len(b),sha256=sha(b)) for n,b in sorted(files.items())])
def checked_manifest(m):
    require(isinstance(m,dict) and set(m)=={'schemaVersion','kind','backupId','createdAt','wikiVersion','commit','excludedTrackedCount','files'},'MANIFEST_FIELDS')
    require(type(m['schemaVersion']) is int and m['schemaVersion']==SCHEMA and m['kind']=='full','MANIFEST_VERSION')
    for k,rx in [('backupId',r'[a-f0-9]{32}'),('createdAt',r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z'),('wikiVersion',r'ver\.\d+\.\d+\.\d+'),('commit',r'[a-f0-9]{40}')]:
        require(isinstance(m[k],str) and re.fullmatch(rx,m[k]) is not None,'MANIFEST_FORMAT')
    datetime.datetime.strptime(m['createdAt'],'%Y-%m-%dT%H:%M:%SZ')
    require(type(m['excludedTrackedCount']) is int and m['excludedTrackedCount']>=0,'MANIFEST_FORMAT')
    require(isinstance(m['files'],list) and 0<len(m['files'])<=MAX_FILES,'MANIFEST_LIMIT')
    seen=set();out={};total=0
    for e in m['files']:
        require(isinstance(e,dict) and set(e)=={'path','size','sha256'},'ENTRY_FIELDS');n=e['path'];safe_name(n)
        require(not excluded(n) and n.casefold() not in seen,'ENTRY_PATH');seen.add(n.casefold())
        require(type(e['size']) is int and 0<=e['size']<=MAX_FILE and isinstance(e['sha256'],str) and re.fullmatch(r'[a-f0-9]{64}',e['sha256']) is not None,'ENTRY_FORMAT')
        total+=e['size'];require(total<=MAX_TOTAL,'ENTRY_LIMIT');out[n]=e
    require(REQUIRED<=out.keys(),'REQUIRED_FILE_MISSING')
    require(not any('/'.join(n.casefold().split('/')[:i]) in seen for n in out for i in range(1,len(n.split('/')))),'PATH_COLLISION')
    return out
def read_archive(path,expected=None,base=None,base_expected=None):
    path=Path(path)
    require(path.is_file() and not path.is_symlink() and path.stat().st_size<=MAX_TOTAL+16*1024*1024,'ARCHIVE_INVALID')
    with path.open('rb') as stream:
        raw=stream.read(MAX_TOTAL+16*1024*1024+1)
    require(len(raw)<=MAX_TOTAL+16*1024*1024,'ARCHIVE_LIMIT')
    digest=sha(raw)
    if expected is not None:require(re.fullmatch(r'[a-f0-9]{64}',expected) is not None and digest==expected,'ARCHIVE_HASH')
    import io
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        infos=z.infolist();names=set();total=0
        require(0<len(infos)<=MAX_FILES+1,'ARCHIVE_LIMIT')
        for i in infos:
            safe_name(i.filename)
            require(i.filename.casefold() not in names and i.filename==i.orig_filename,'ZIP_DUPLICATE');names.add(i.filename.casefold())
            mode=i.external_attr>>16
            require(not i.is_dir() and (stat.S_IFMT(mode) in (0,stat.S_IFREG)) and not i.flag_bits&1 and i.compress_type==zipfile.ZIP_STORED,'ZIP_MEMBER')
            require(0<=i.file_size<=MAX_FILE and i.compress_size==i.file_size,'ZIP_SIZE')
            total+=i.file_size;require(total<=MAX_TOTAL+MAX_FILE,'ZIP_LIMIT')
        require(MANIFEST in z.namelist(),'MANIFEST_MISSING')
        wrapper=strict_json(z.read(MANIFEST));files={}
        if isinstance(wrapper,dict) and wrapper.get('kind')=='delta':
            require(set(wrapper)=={'schemaVersion','kind','baseSha256','target','removed'} and type(wrapper['schemaVersion']) is int and wrapper['schemaVersion']==SCHEMA,'DELTA_FORMAT')
            require(base is not None and base_expected is not None and base_expected==wrapper['baseSha256'],'DELTA_BASE_REQUIRED')
            _,old,_=read_archive(base,base_expected)
            m=wrapper['target'];entries=checked_manifest(m)
            require(wrapper['removed']==sorted(old.keys()-entries.keys()),'DELTA_REMOVALS')
            changed={n for n,e in entries.items() if n not in old or sha(old[n])!=e['sha256']}
            require(set(z.namelist())=={MANIFEST}|{'files/'+n for n in changed},'ZIP_INVENTORY')
            files={n:old[n] for n in entries if n not in changed}
        else:
            require(base is None and base_expected is None,'UNEXPECTED_BASE')
            m=wrapper;entries=checked_manifest(m);changed=set(entries)
            require(set(z.namelist())=={MANIFEST}|{'files/'+n for n in changed},'ZIP_INVENTORY')
        for n,e in entries.items():
            b=z.read('files/'+n) if n in changed else files[n]
            require(len(b)==e['size'] and sha(b)==e['sha256'],'FILE_HASH')
            check_bytes(n,b);files[n]=b
        require(strict_json(files['management/tasks.json'])['wikiVersion']==m['wikiVersion']==strict_json(files['management/progress.json'])['wikiVersion'],'VERSION_MISMATCH')
    return m,files,digest
def summary(m,digest):return dict(backupId=m['backupId'],createdAt=m['createdAt'],wikiVersion=m['wikiVersion'],commit=m['commit'],files=len(m['files']),bytes=sum(e['size'] for e in m['files']),excludedTrackedCount=m['excludedTrackedCount'],archiveSha256=digest,publicationApproval=False)
def space_guard(directory,needed):
    require(shutil.disk_usage(directory).free>=needed+16*1024*1024,'FREE_SPACE_LIMIT')
@contextmanager
def generation_lock(directory,quota,max_generations,estimate):
    require(type(quota) is int and 0<quota<=64*1024**3 and type(max_generations) is int and 1<=max_generations<=1000,'QUOTA_INVALID')
    lock=directory/'.wiki-backup-lock'
    try:lock.mkdir(mode=0o700)
    except FileExistsError:raise ValueError('BACKUP_LOCKED') from None
    try:
        generations=[]
        for p in directory.glob('wynnwiki-*.zip'):
            require(not p.is_symlink() and p.is_file(),'GENERATION_INVALID')
            generations.append(p)
        used=sum(p.stat().st_size for p in generations)
        require(len(generations)<max_generations,'GENERATION_LIMIT')
        require(used+estimate<=quota,'BACKUP_QUOTA')
        space_guard(directory,estimate)
        yield used
    finally:lock.rmdir()
def create(root,directory,quota=DEFAULT_QUOTA,max_generations=DEFAULT_GENERATIONS,base=None,base_expected=None):
    directory=external_dir(root,directory);files,version,commit,omitted=collect(root);m=manifest_for(files,version,commit,omitted)
    payload=files;wrapper=m;kind='full'
    if base is not None:
        require(base_expected is not None,'EXPECTED_HASH_REQUIRED')
        _,old,_=read_archive(base,base_expected)
        payload={n:b for n,b in files.items() if n not in old or old[n]!=b}
        wrapper=dict(schemaVersion=SCHEMA,kind='delta',baseSha256=base_expected,target=m,removed=sorted(old.keys()-files.keys()));kind='delta'
    else:require(base_expected is None,'UNEXPECTED_BASE')
    name='wynnwiki-'+version+'-'+m['createdAt'].replace(':','').replace('-','')+'-'+m['backupId']+'.zip'
    # Conservative upper bound for stored data, local headers and central directory.
    estimate=len(canonical(wrapper))+sum(len(b)+4*len(n.encode('utf-8'))+256 for n,b in payload.items())+4096
    with generation_lock(directory,quota,max_generations,estimate) as used:
        with tempfile.TemporaryDirectory(prefix='.wiki-backup-',dir=directory) as tmp:
            stage=Path(tmp)/'candidate.zip'
            with zipfile.ZipFile(stage,'x',compression=zipfile.ZIP_STORED) as z:
                z.writestr(MANIFEST,canonical(wrapper))
                for n,b in sorted(payload.items()):z.writestr('files/'+n,b)
            checked,restored,digest=read_archive(stage,base=base,base_expected=base_expected)
            require(checked==m and restored==files,'BACKUP_VERIFY')
            require(collect(root)==(files,version,commit,omitted),'SOURCE_CHANGED')
            require(used+stage.stat().st_size<=quota,'BACKUP_QUOTA')
            os.chmod(stage,0o600)
            # Hard link is atomic and cannot replace any existing destination.
            os.link(stage,directory/name)
    return dict(**summary(m,digest),filename=name,status='created',kind=kind,storedFiles=len(payload),removedFiles=len(wrapper.get('removed',[])),baseSha256=base_expected)
def plan(path,expected,selection=None,base=None,base_expected=None):
    m,files,digest=read_archive(path,expected,base,base_expected)
    require(expected is not None,'EXPECTED_HASH_REQUIRED')
    chosen=sorted(files) if selection is None else sorted(selection)
    require(bool(chosen) and len(set(chosen))==len(chosen) and all(n in files for n in chosen),'SELECTION_INVALID')
    view=dict(archiveSha256=digest,backupId=m['backupId'],wikiVersion=m['wikiVersion'],selection=chosen,mode='full' if len(chosen)==len(files) else 'selected')
    if base is not None:view['baseSha256']=base_expected
    return view,sha(canonical(view)),files
def restore(root,path,expected,selection,confirmation,directory,base=None,base_expected=None):
    directory=external_dir(root,directory);view,digest,files=plan(path,expected,selection,base,base_expected)
    require(confirmation==digest,'CONFIRMATION_MISMATCH')
    space_guard(directory,sum(len(files[n]) for n in view['selection']))
    # New private generation container, never an existing checkout. The final
    # restored directory becomes visible only after all bytes are verified.
    generation=Path(tempfile.mkdtemp(prefix='wiki-restore-'+view['backupId'][:12]+'-',dir=directory))
    try:
        temp=generation/'staging';temp.mkdir(mode=0o700)
        for n in view['selection']:
            p=temp/n;p.parent.mkdir(parents=True,exist_ok=True)
            with p.open('xb') as out:out.write(files[n])
        require(all(sha(SEC.safe_under(temp,n).read_bytes())==sha(files[n]) for n in view['selection']),'RESTORE_VERIFY')
        require(read_archive(path,expected,base,base_expected)[2]==expected,'ARCHIVE_CHANGED')
        temp.rename(generation/'restored')
    except Exception:
        shutil.rmtree(generation);raise
    return dict(status='restored_isolated',directory=generation.name+'/restored',planDigest=digest,files=len(view['selection']),mode=view['mode'],publicationApproval=False)
def compare(old,new):
    a,_,ah=read_archive(old);b,_,bh=read_archive(new);x={e['path']:e['sha256'] for e in a['files']};y={e['path']:e['sha256'] for e in b['files']}
    return dict(oldSha256=ah,newSha256=bh,added=sorted(y.keys()-x.keys()),removed=sorted(x.keys()-y.keys()),changed=sorted(n for n in x.keys()&y.keys() if x[n]!=y[n]),duplicate=x==y,publicationApproval=False)
def main():
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest='cmd',required=True)
    c=sub.add_parser('create');c.add_argument('--directory',type=Path,required=True);c.add_argument('--quota-bytes',type=int,default=DEFAULT_QUOTA);c.add_argument('--max-generations',type=int,default=DEFAULT_GENERATIONS);c.add_argument('--base',type=Path);c.add_argument('--base-sha256')
    for name in ('verify','plan','restore'):
        c=sub.add_parser(name);c.add_argument('archive',type=Path);c.add_argument('--sha256',required=name!='verify');c.add_argument('--base',type=Path);c.add_argument('--base-sha256')
        if name in ('plan','restore'):c.add_argument('--select',action='append')
        if name=='restore':c.add_argument('--confirm-plan',required=True);c.add_argument('--directory',type=Path,required=True)
    c=sub.add_parser('compare');c.add_argument('old',type=Path);c.add_argument('new',type=Path)
    args=p.parse_args()
    try:
        if args.cmd=='create':r=create(ROOT,args.directory,args.quota_bytes,args.max_generations,args.base,args.base_sha256)
        elif args.cmd=='verify':
            m,_,d=read_archive(args.archive,args.sha256,args.base,args.base_sha256);r=dict(status='verified',**summary(m,d))
        elif args.cmd=='plan':
            v,d,_=plan(args.archive,args.sha256,args.select,args.base,args.base_sha256);r=dict(status='candidate_only',plan=v,planDigest=d,publicationApproval=False)
        elif args.cmd=='restore':r=restore(ROOT,args.archive,args.sha256,args.select,args.confirm_plan,args.directory,args.base,args.base_sha256)
        else:r=compare(args.old,args.new)
        print(json.dumps(r,ensure_ascii=False));return 0
    except Exception as e:
        code=str(e) if re.fullmatch(r'[A-Z][A-Z_]{0,80}',str(e)) else 'BACKUP_FAILED'
        print(json.dumps(dict(status='blocked',code=code,publicationApproval=False)));return 1
if __name__=='__main__':sys.exit(main())
