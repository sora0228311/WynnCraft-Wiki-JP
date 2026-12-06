"""Test-only clean copy; never modify a source checkout or accept existing destinations."""
import hashlib,json,re,shutil
from pathlib import Path
def digest(b):return hashlib.sha256(b).hexdigest()
def require(ok):
    if not ok:raise ValueError('Unsafe or inconsistent fixture baseline')
def clean_copy(source,dest):
    source=source.resolve(strict=True);dest=dest.absolute()
    require(dest.parent.resolve(strict=True)==dest.parent and source!=dest and source not in dest.parents and not dest.exists())
    # Refuse symlink sources rather than dereference data outside the checkout.
    for name in ('data','scripts','docs','management','tests'):
        d=source/name
        require(d.is_dir() and not d.is_symlink() and not any(p.is_symlink() for p in d.rglob('*')))
    require((source/'mkdocs.yml').is_file() and not (source/'mkdocs.yml').is_symlink())
    dest.mkdir()
    try:
        for name in ('data','scripts','docs','management','tests'):
            shutil.copytree(source/name,dest/name,ignore=shutil.ignore_patterns('__pycache__','node_modules','.pytest_cache'))
        shutil.copy2(source/'mkdocs.yml',dest/'mkdocs.yml')
        manifest=dest/'management/publication-manifest.json'
        m=json.loads(manifest.read_text(encoding='utf-8'))
        require(m.get('schemaVersion')==1 and all(isinstance(m.get(k),dict) for k in ('records','files','blocks','recordMeta')))
        def file(path):
            require(isinstance(path,str) and re.fullmatch(r'[A-Za-z0-9_.\/-]+',path) and not any(x in ('','.','..') for x in path.split('/')))
            p=dest/path;require(p.is_file() and dest in p.resolve().parents and not p.is_symlink());return p
        removals=[]
        for name,h in m['files'].items():
            require(name=='docs/assets/data/b06-records.json' or re.fullmatch(r'docs/[a-z-]+/records/[a-z-]+/[A-Za-z0-9_.-]+\.md',name))
            p=file(name);require(digest(p.read_bytes())==h);removals.append(p)
        patches={}
        for name,h in m['blocks'].items():
            path,sep,key=name.partition('#');require(sep and re.fullmatch(r'[a-z-]+',key))
            p=file(path);require(p not in removals)
            if path=='mkdocs.yml':
                begin=('      # B06 BEGIN '+key).encode();end=('      # B06 END '+key).encode()
            else:
                require(path.startswith('docs/') and path.endswith('.md') and key in ('record','catalogue'))
                begin=('<!-- B06 BEGIN '+key+' -->').encode();end=('<!-- B06 END '+key+' -->').encode()
            b=patches.get(p,p.read_bytes());require(b.count(begin)==b.count(end)==1)
            i=b.index(begin);j=b.index(end)+len(end);require(i<j and digest(b[i:j])==h)
            patches[p]=b[:i]+b[j:]
        # Validate all ownership evidence before touching even the disposable copy.
        for p,b in patches.items():p.write_bytes(b)
        for p in removals:p.unlink()
        manifest.write_text(json.dumps(dict(schemaVersion=1,records={},files={},blocks={},recordMeta={}),indent=2)+'\n',encoding='utf-8')
        for p in (dest/'data/datasets').glob('*.json'):
            d=json.loads(p.read_text(encoding='utf-8'));d['records']=[];d['datasetRevision']=0
            p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        require(not (dest/'docs/assets/data/b06-records.json').exists())
        # Unowned B-06 markers mean the baseline cannot be safely reconstructed.
        for p in [dest/'mkdocs.yml',*(dest/'docs').rglob('*.md')]:
            b=p.read_bytes();require(b'B06 BEGIN' not in b and b'B06 END' not in b)
        return dest
    except Exception:
        shutil.rmtree(dest);raise

def add_uncopied_tracked(dest,source):
    """Fill only paths not managed by clean_copy; never restore its removed files."""
    for name,b in source.items():
        path=Path(name)
        require(not path.is_absolute() and ".." not in path.parts and bool(path.parts))
        if path.parts[0] in ("data","scripts","docs","management","tests") or name=="mkdocs.yml":
            continue
        p=dest/path
        require(dest.resolve() in p.resolve().parents and not p.is_symlink())
        if not p.exists():
            p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
