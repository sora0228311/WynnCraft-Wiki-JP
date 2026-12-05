"""F-04 offline rendered-site reference verification; never fetch or repair."""
import json, sys, re, posixpath
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
from datetime import date
from collections import Counter
class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.ids=[];self.refs=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'):self.ids.append(a['id'])
        if tag=='a' and a.get('name') and a['name']!=a.get('id'):self.ids.append(a['name'])
        for key in ({'a':['href'],'img':['src'],'script':['src'],'link':['href'],'source':['src'],'video':['src','poster'],'audio':['src'],'iframe':['src']}.get(tag,[])):
            if a.get(key):self.refs.append((tag,a[key],a.get('class','')))
    handle_startendtag=handle_starttag
def resolve(page,raw,files,prefix='/WynnCraft-Wiki-JP/'):
    if not isinstance(raw,str) or not raw or re.search(r'[\x00-\x1f\x7f\\]',raw):return ('unsafe',None,None)
    try:
        u=urlsplit(raw)
        if u.scheme or u.netloc:
            if u.scheme not in ('http','https','mailto') or u.username or u.password or (u.scheme in ('http','https') and not u.hostname):return ('unsafe',None,None)
            return ('external',None,None)
        if raw.startswith('//'):return ('unsafe',None,None)
        p=unquote(u.path,errors='strict');fragment=unquote(u.fragment,errors='strict')
        if re.search(r'[\x00-\x1f\x7f\\]',p+fragment):return ('unsafe',None,None)
        if not p:target=page
        elif p.startswith('/'):
            if not p.startswith(prefix):return ('outside',None,None)
            target=posixpath.normpath(p[len(prefix):])
        else:target=posixpath.normpath(posixpath.join(posixpath.dirname(page),p))
        if target=='..' or target.startswith('../') or target.startswith('/'):return ('outside',None,None)
        candidates=[target] if target in files else [posixpath.normpath(posixpath.join(target,'index.html'))]
        for c in candidates:
            if c in files:return ('internal',c,fragment)
        folded={x.casefold() for x in files}
        return ('case_mismatch' if any(c.casefold() in folded for c in [target,*candidates]) else 'missing',None,None)
    except (ValueError,UnicodeError):return ('unsafe',None,None)
def valid_date(s):
    try:return bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}',s)) and date.fromisoformat(s).isoformat()==s
    except ValueError:return False
def metadata(body):
    # Only explicit top-level metadata; placeholders remain F-03 human review.
    fields={}
    for line in body.splitlines():
        m=re.match(r'^\s*(?:\*\*)?(最終更新日|情報確認日|対応Wynncraftゲームバージョン|情報源)[：:](?:\*\*)?\s*(.*?)\s*$',line)
        if m:fields.setdefault(m[1],[]).append(m[2])
    issues=[]
    for label,values in fields.items():
        if len(values)>1:issues.append(('review','METADATA_DUPLICATE'))
        if label in ('最終更新日','情報確認日'):
            for v in values:
                if re.match(r'^\d{4}-',v) and not valid_date(v):issues.append(('review','DATE_FORMAT_REVIEW'))
    return issues
def audit_site(root):
    files=set();pages={};issues=[];counts=Counter()
    for p in root.rglob('*'):
        if p.is_symlink():raise ValueError('symlink')
        if p.is_file():
            files.add(p.relative_to(root).as_posix())
            if len(files)>20000:raise ValueError('file limit')
    for p in sorted(files):
        if not p.endswith('.html'):continue
        path=root/p
        if path.stat().st_size>8*1024*1024:raise ValueError('size')
        q=Page();q.feed(path.read_text(encoding='utf-8'));pages[p]=q
    def add(severity,code,path):issues.append(dict(severity=severity,code=code,path=path))
    for p,q in pages.items():
        if len(q.ids)!=len(set(q.ids)):add('review','DUPLICATE_HTML_ID',p)
        for tag,raw,classes in q.refs:
            counts['references']+=1
            kind,target,fragment=resolve(p,raw,files)
            counts[kind]+=1
            if kind=='external':continue
            if kind in ('unsafe','outside','case_mismatch','missing'):
                # Theme resources and generated links are reported without automatic edits.
                add('review',kind.upper()+'_REVIEW',p);continue
            if fragment and target in pages and fragment not in pages[target].ids:add('review','ANCHOR_NOT_FOUND',p)
    return dict(pages=len(pages),counts=dict(counts),issues=[dict(t) for t in sorted({tuple(x.items()) for x in issues})])
def main():
    if len(sys.argv)!=2:raise ValueError('args')
    root=Path(sys.argv[1]).resolve(strict=True);repo=Path(__file__).resolve().parents[2]
    if not root.is_dir() or root==repo or repo in root.parents:raise ValueError('outside repository required')
    report=audit_site(root)
    for p in sorted((repo/'docs').rglob('*.md')):
        if p.is_symlink() or p.stat().st_size>2*1024*1024:raise ValueError('source')
        for severity,code in metadata(p.read_text(encoding='utf-8')):report['issues'].append(dict(severity=severity,code=code,path=p.relative_to(repo/'docs').as_posix()))
    report.update(schemaVersion=1,publicationAllowed=False,writeAllowed=False,externalFetched=False,reviewStatus='hold')
    print(json.dumps(report,ensure_ascii=False))
if __name__=='__main__':
    try:main()
    except Exception:
        print(json.dumps(dict(publicationAllowed=False,writeAllowed=False,reviewStatus='hold',error='REFERENCE_SCAN_FAILED')));sys.exit(1)
