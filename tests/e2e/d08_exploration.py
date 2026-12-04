"""D-08 isolated B-06 data and actual exploration pages."""
import tempfile
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
from prepare_site import prepare,digest_tree

def main():
    baseline=digest_tree()
    with tempfile.TemporaryDirectory(prefix='d08-types-') as td:
        site,projection=prepare(Path(td),exploration=True)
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
                    p=ctx.new_page();p.set_default_timeout(10000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
                    assert p.goto(base+'exploration/',wait_until='domcontentloaded').status==200
                    s=p.locator('[data-wiki-search]')
                    expect(s.get_by_role('status')).to_have_text('7 / 7 件')
                    for kind,n in [('regions-towns',2),('transportation',1),('discoveries',1),('loot-chests',1),('lootruns',1),('world-events',1)]:
                        s.get_by_label('データ種別',exact=True).select_option(kind)
                        expect(s.get_by_role('status')).to_have_text(f'{n} / 7 件')
                    expect(s.get_by_role('link',name='D08SYNTH Secret Name',exact=False)).to_have_count(0)
                    for slug,n in [('regions',2),('towns',2),('travel',1),('discoveries',1),('loot-chests',1),('lootruns',1),('events',1)]:
                        assert p.goto(base+'exploration/'+slug+'/',wait_until='domcontentloaded').status==200
                        expect(p.locator('[data-wiki-search]').get_by_role('status')).to_have_text(f'{n} / {n} 件')
                    assert p.goto(base+'exploration/secret-discoveries/',wait_until='domcontentloaded').status==200
                    d=p.locator('#d08-secret-search');expect(d).not_to_have_attribute('open','')
                    d.locator('summary').click()
                    expect(d.get_by_role('status')).to_have_text('1 / 1 件')
                    d.locator('summary').click()
                    expect(d).not_to_have_attribute('open','')
                    assert p.goto(base+'exploration/travel/',wait_until='domcontentloaded').status==200
                    t=p.locator('[data-kind="travel"]')
                    t.get_by_label('出発地（日英）').fill('Alpha');t.get_by_label('目的地（日英）').fill('Beta')
                    expect(t.get_by_role('status')).to_have_text('1 / 1 件')
                    t.get_by_label('出発地（日英）').fill('Beta');t.get_by_label('目的地（日英）').fill('Alpha')
                    expect(t.get_by_role('status')).to_have_text('0 / 1 件')
                    assert p.goto(base+'exploration/map/',wait_until='domcontentloaded').status==200
                    h=p.locator('.exploration-hub')
                    expect(h.locator('.exploration-search-status')).to_contain_text('8 件')
                    assert 'D08SECRET' not in h.inner_text()
                    h.get_by_role('checkbox',name='ネタバレ地点を表示').check()
                    expect(h.locator('.exploration-search-status')).to_contain_text('9 件')
                    expect(h.locator('svg [data-route-segment]')).to_have_count(2)
                    h.get_by_role('checkbox',name='ネタバレ地点を表示').uncheck()
                    expect(h.locator('svg [data-route-segment]')).to_have_count(0)
                    h.get_by_role('button',name='架空始点',exact=True).click()
                    ctx.grant_permissions(['clipboard-read','clipboard-write'],origin=base.rstrip('/').rsplit('/WynnCraft-Wiki-JP',1)[0])
                    h.get_by_role('button',name='X Y Z をコピー').click()
                    assert p.evaluate('navigator.clipboard.readText()')=='-100 0 -100'
                    h.get_by_role('button',name='架空未確認座標',exact=True).click()
                    expect(h.get_by_role('button',name='X Y Z をコピー')).to_have_count(0)
                    h.get_by_role('checkbox',name='架空終点 を達成済みにする').check()
                    expect(h.locator('.exploration-summary')).to_contain_text('1 / 3')
                    assert p.goto(base+'exploration/discoveries/',wait_until='domcontentloaded').status==200
                    cat=p.locator('[data-kind="discovery"]')
                    expect(cat.get_by_role('checkbox')).to_be_checked()
                    p.once('dialog',lambda d:d.accept())
                    cat.get_by_role('button',name='発見済みチェックをリセット').click()
                    expect(cat.get_by_role('checkbox')).not_to_be_checked()
                    assert p.goto(base+'exploration/map/',wait_until='domcontentloaded').status==200
                    expect(p.locator('.exploration-hub').get_by_role('checkbox',name='架空終点 を達成済みにする')).not_to_be_checked()
                    assert p.goto(base+'exploration/routes/',wait_until='domcontentloaded').status==200
                    cat=p.locator('[data-kind="route"]')
                    expect(cat.get_by_role('status')).to_have_text('2 / 2 件')
                    cat.get_by_label('推定所要時間上限（分）').fill('10')
                    expect(cat.get_by_role('status')).to_have_text('1 / 2 件')
                    comp=p.locator('.d08-route-comparison')
                    comp.get_by_label('共通測定条件').fill('fixture only')
                    comp.get_by_label('同一条件・収入区分を確認').check()
                    for key in ['A','B']:
                        comp.get_by_label(key+' 報酬区分').select_option('repeat')
                        comp.get_by_label(key+' 根拠').select_option('measured')
                        for label,value in [('全測定時間（分）','30'),('達成した同一目標数','3'),('同一対象アイテム獲得数','20'),('同一種別XP合計','100'),('収入合計（E）','200' if key=='A' else '250'),('費用合計（E）','50')]:
                            comp.get_by_label(key+' '+label,exact=True).fill(value)
                    expect(comp.get_by_role('status')).to_contain_text('純利益差（E/時） 100')
                    comp.get_by_label('B 報酬区分').select_option('first')
                    expect(comp.get_by_role('status')).to_contain_text('比較未算出')
                    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                    assert not errors,errors
                    ctx.close()
                    print('PASS D08 exploration',width,height,flush=True)
                browser.close()
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
    assert baseline==digest_tree()
    print('PASS D08 source unchanged',flush=True)

if __name__=='__main__':main()
