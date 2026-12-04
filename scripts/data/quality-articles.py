"""Offline Markdown structural audit. No rendering/network/write side effects."""
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit, unquote
from html.parser import HTMLParser
import markdown

class Scan(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.h1=0
        self.refs=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='h1':self.h1+=1
        if tag=='a' and 'href' in a:self.refs.append(('link',a['href']))
        if tag=='img' and 'src' in a:self.refs.append(('image',a['src']))
        if tag=='img' and not a.get('alt','').strip():self.refs.append(('alt',''))
    handle_startendtag=handle_starttag

def article(path,body,files):
    issues=[]
    def add(severity,code):issues.append(dict(severity=severity,code=code,path=path))
    # Render for structural inspection only, do not execute HTML or fetch references.
    parser=Scan()
    parser.feed(markdown.markdown(body,extensions=['fenced_code','tables','attr_list','md_in_html','admonition']))
    if parser.h1!=1:add('error','ARTICLE_H1_COUNT')
    if path not in ('index.md','changelog.md'):
        plain=body.replace('**','')
        for code,label in [('ARTICLE_DATE_MISSING','最終更新日'),('ARTICLE_GAME_VERSION_MISSING','対応Wynncraftゲームバージョン'),('ARTICLE_SOURCE_MISSING','情報源'),('ARTICLE_VERIFIED_DATE_MISSING','情報確認日')]:
            if not re.search(r'(?m)^\s*'+label+r'[：:]\s*\S',plain):add('unconfirmed',code)
        if re.search(r'準備中|掲載予定|未確認|未調査|未登録',plain):add('unconfirmed','ARTICLE_REVIEW_REQUIRED')
    external=False;anchors=False
    for kind,value in parser.refs:
        if kind=='alt':add('warning','IMAGE_ALT_MISSING');continue
        try:u=urlsplit(value)
        except ValueError:add('error','INVALID_LINK');continue
        if u.scheme or u.netloc:
            if u.scheme not in ('http','https','mailto') or u.username or u.password or (kind=='image' and u.scheme not in ('http','https')):add('error','UNSAFE_LINK')
            else:external=True
            continue
        if u.fragment:anchors=True
        if not u.path:continue
        try:
            from posixpath import normpath,dirname
            raw=unquote(u.path)
            if raw.startswith('/') or '\\' in raw or '\x00' in raw:
                add('unconfirmed','NONRELATIVE_REFERENCE');continue
            target=normpath(dirname(path)+'/'+raw) if dirname(path) else normpath(raw)
            if target=='..' or target.startswith('../'):add('error','REFERENCE_OUTSIDE_DOCS')
            elif target not in files and target.rstrip('/')+'/index.md' not in files:
                add('error','IMAGE_REFERENCE_MISSING' if kind=='image' else 'INTERNAL_LINK_MISSING')
        except ValueError:add('error','INVALID_LINK')
    if external:add('unconfirmed','EXTERNAL_LINK_OR_LICENSE_REVIEW')
    if anchors:add('unconfirmed','ANCHOR_REVIEW')
    return [dict(t) for t in sorted({tuple(x.items()) for x in issues})]

def main():
    root=Path(__file__).resolve().parents[2]/'docs'
    files=set();issues=[];pages=0
    for p in root.rglob('*'):
        if p.is_symlink():raise ValueError('symlink')
        if p.is_file():files.add(p.relative_to(root).as_posix())
    for path in sorted(files):
        if not path.endswith('.md'):continue
        pages+=1;p=root/path
        if p.stat().st_size>2*1024*1024:raise ValueError('size')
        issues.extend(article(path,p.read_text(encoding='utf-8'),files))
    print(json.dumps(dict(pages=pages,issues=issues),ensure_ascii=False))
if __name__=='__main__':
    try:main()
    except Exception:
        print('{"pages":0,"issues":[{"severity":"error","code":"ARTICLE_SCAN_FAILED","path":null}]}')
        sys.exit(1)
