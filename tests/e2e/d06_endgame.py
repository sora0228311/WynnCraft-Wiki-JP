"""D-06 isolated real B-06 stage + legacy curated entries, browser E2E."""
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
    with tempfile.TemporaryDirectory(prefix='d06-types-') as td:
        site,projection=prepare(Path(td),endgame=True)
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
                    assert p.goto(base+'endgame/',wait_until='domcontentloaded').status==200
                    s=p.locator('[data-wiki-search-type="dungeons,raids,guild-raids"]');rewards=p.locator('[data-wiki-search-type="rewards-drops"]')
                    expect(s.get_by_role('status')).to_have_text('3 / 3 件')
                    expect(rewards.get_by_role('status')).to_have_text('1 / 1 件')
                    s.get_by_label('データ種別',exact=True).select_option('guild-raids')
                    expect(s.get_by_role('status')).to_have_text('1 / 3 件')
                    s.get_by_label('必要／登録レベル下限').fill('0')
                    expect(s.get_by_role('status')).to_contain_text('0 / 3 件')
                    cat=p.locator('.endgame-catalogue')
                    expect(cat.get_by_role('status')).to_have_text('4 / 4 件')
                    cat.get_by_label('攻略予定人数',exact=True).fill('4')
                    expect(cat.get_by_role('status')).to_have_text('2 / 4 件')
                    cat.get_by_label('攻略予定人数',exact=True).fill('2')
                    expect(cat.get_by_role('status')).to_have_text('2 / 4 件')
                    cat.get_by_label('攻略予定人数',exact=True).fill('0')
                    expect(cat.get_by_role('status')).to_contain_text('確認')
                    cat.get_by_role('button',name='絞り込みを解除').click()
                    prep=p.locator('[data-quest="endgame-preparation"]')
                    prep.get_by_role('checkbox').first.check()
                    expect(prep.get_by_role('status')).to_contain_text('1 / 4')
                    comp=p.locator('.d06-run-comparison')
                    expect(comp.get_by_role('status')).to_contain_text('比較未算出')
                    comp.get_by_label('共通測定条件').fill('fixture version / same conditions')
                    comp.get_by_label('同条件・通常報酬のみと確認').check()
                    for key in ['A','B']:
                        comp.get_by_label(key+' 根拠').select_option('measured')
                        for label,value in [('試行数','4'),('成功数','3' if key=='A' else '4'),('全試行時間（分）','40'),('通常報酬の個人Combat XP','800'),('実収入（E）','400' if key=='A' else '500'),('入場費（E）','20'),('消耗品費（E）','30'),('その他費用（E）','10')]:
                            comp.get_by_label(key+' '+label,exact=True).fill(value)
                    expect(comp.get_by_role('status')).to_contain_text('純利益差（E/時） 150')
                    comp.get_by_label('B 根拠').select_option('estimated')
                    expect(comp.get_by_role('status')).to_contain_text('比較未算出')
                    for slug in ['dungeon','raid','guild-raid']:
                        assert p.goto(base+'endgame/d06-'+slug+'/',wait_until='domcontentloaded').status==200
                        progress=p.locator('[data-quest="d06-'+slug+'"]')
                        progress.get_by_role('link',name='段階1').click()
                        expect(p.locator('#stage')).to_have_attribute('open','')
                        expect(p.locator('#boss')).not_to_have_attribute('open','')
                        progress.get_by_role('checkbox').first.check()
                        expect(progress.get_by_role('status')).to_contain_text('1 / 2')
                        p.reload()
                        expect(progress.get_by_role('checkbox').first).to_be_checked()
                        p.once('dialog',lambda d:d.accept())
                        progress.get_by_role('button',name='攻略進捗をリセット').click()
                        expect(progress.get_by_role('status')).to_contain_text('0 / 2')
                    assert p.goto(base+'guilds/raids/',wait_until='domcontentloaded').status==200
                    expect(p.locator('[data-wiki-search-type="guild-raids"]').get_by_role('status')).to_have_text('1 / 1 件')
                    expect(p.locator('[data-quest="guild-raid-preparation"]').get_by_role('status')).to_contain_text('0 / 4')
                    assert p.goto(base+'endgame/',wait_until='domcontentloaded').status==200
                    expect(p.locator('[data-quest="endgame-preparation"]').get_by_role('checkbox').first).to_be_checked()
                    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                    assert not errors,errors
                    ctx.close()
                    print('PASS D06 endgame',width,height,flush=True)
                browser.close()
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
    assert baseline==digest_tree()
    print('PASS D06 source unchanged',flush=True)

if __name__=='__main__':main()
