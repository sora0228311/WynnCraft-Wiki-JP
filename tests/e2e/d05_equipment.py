"""D-05 all equipment types through real isolated B-06 publication and browser."""
import tempfile
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
from prepare_site import prepare, digest_tree

def main():
    baseline=digest_tree()
    with tempfile.TemporaryDirectory(prefix='d05-types-') as td:
        site,projection=prepare(Path(td),equipment=True)
        webroot=Path(td)/'http';webroot.mkdir();(webroot/'WynnCraft-Wiki-JP').symlink_to(site,target_is_directory=True)
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(webroot)))
        thread=Thread(target=server.serve_forever,daemon=True);thread.start()
        base=f'http://127.0.0.1:{server.server_port}/WynnCraft-Wiki-JP/'
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch()
                for width,height in [(1440,900),(390,844),(768,1024),(844,390)]:
                    ctx=browser.new_context(viewport={'width':width,'height':height},has_touch=width<1000)
                    ctx.route('**/*',lambda r:r.continue_() if urlsplit(r.request.url).netloc==urlsplit(base).netloc else r.abort())
                    p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
                    assert p.goto(base+'items/',wait_until='domcontentloaded').status==200
                    s=p.locator('[data-wiki-search]');r=p.locator('[data-wiki-compare]')
                    expect(r.get_by_role('status')).to_contain_text('同一条件')
                    p.set_default_timeout(10000)
                    expect(s.get_by_role('status')).to_have_text('16 / 16 件')
                    sf=s.get_by_label('データ種別',exact=True)
                    for kind,n in [('weapons',6),('armour',1),('accessories',1),('mythic-items',1),('item-sets',1),('powders',1),('tomes-aspects',2),('crafted-items',1),('other-items',1),('market-prices',1)]:
                        print('D05 case',width,height,kind,flush=True)
                        sf.select_option(kind)
                        expect(s.get_by_role('status')).to_have_text(f'{n} / 16 件')
                        r.get_by_label('データ種別',exact=True).select_option(kind)
                        cb=r.get_by_role('checkbox').first
                        cb.check()
                        expect(r.get_by_role('status')).to_contain_text('選択 1/4')
                        expect(r.locator('thead th')).to_have_count(2)
                        r.get_by_role('button',name='選択を解除').click()
                    sf.select_option('tomes-aspects')
                    s.get_by_label('アイテム種類',exact=True).select_option('v:aspect')
                    expect(s.get_by_role('status')).to_have_text('1 / 16 件')
                    s.get_by_role('button',name='検索条件をリセット').click()
                    s.get_by_label('職業',exact=True).select_option('id:classes:00000000-0000-4000-8000-000000000001')
                    expect(s.get_by_role('status')).to_have_text('10 / 16 件')
                    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                    assert not errors,errors
                    ctx.close()
                    print('PASS D05 all equipment types',width,height,flush=True)
                browser.close()
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
    assert baseline==digest_tree()
    print('PASS D05 source unchanged',flush=True)

if __name__=='__main__':main()
