"""D-09 guild scoped data, growth estimates, and distinct saved checklists."""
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
    with tempfile.TemporaryDirectory(prefix='d09-types-') as td:
        site,projection=prepare(Path(td),guilds=True)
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
                    assert p.goto(base+'guilds/',wait_until='domcontentloaded').status==200
                    s=p.locator('[data-wiki-search]')
                    expect(s.get_by_role('status')).to_have_text('3 / 3 件')
                    for kind in ['guilds','guild-wars','guild-raids']:
                        s.get_by_label('データ種別',exact=True).select_option(kind)
                        expect(s.get_by_role('status')).to_have_text('1 / 3 件')
                    s.get_by_role('button',name='検索条件をリセット').click()
                    s.locator('input[type=search]').fill('d09tagfix')
                    expect(s.get_by_role('status')).to_have_text('1 / 3 件')
                    assert p.goto(base+'guilds/basics/',wait_until='domcontentloaded').status==200
                    expect(p.locator('[data-wiki-search]').get_by_role('status')).to_have_text('1 / 1 件')
                    assert p.goto(base+'guilds/war-basics/',wait_until='domcontentloaded').status==200
                    expect(p.locator('[data-wiki-search]').get_by_role('status')).to_have_text('1 / 1 件')
                    t=p.locator('[data-kind="territory"]')
                    expect(t.get_by_role('status')).to_have_text('1 / 1 件')
                    t.get_by_label('領土・接続先の検索').fill('D09SYNTH Territory')
                    expect(t.get_by_role('status')).to_have_text('1 / 1 件')
                    t.get_by_label('領土・接続先の検索').fill('not found')
                    expect(t.get_by_role('status')).to_have_text('0 / 1 件')
                    war=p.locator('[data-quest="guild-war-preparation"]')
                    war.get_by_role('checkbox').first.check()
                    expect(war.get_by_role('progressbar')).to_have_attribute('value','1')
                    p.reload()
                    expect(p.locator('[data-quest="guild-war-preparation"]').get_by_role('checkbox').first).to_be_checked()
                    assert p.goto(base+'guilds/raids/',wait_until='domcontentloaded').status==200
                    expect(p.locator('[data-wiki-search]').get_by_role('status')).to_have_text('1 / 1 件')
                    raid=p.locator('[data-quest="guild-raid-preparation"]')
                    expect(raid.get_by_role('checkbox').first).not_to_be_checked()
                    calc=p.locator('.endgame-efficiency-calculator')
                    for label,value in [('全試行数','2'),('成功数','1'),('全試行の合計時間（分）','30'),('個人の通常報酬Combat XP合計','50'),('ギルドXP合計','100'),('個人の実収入合計（E）','200'),('入場費合計（E）','20'),('消耗品費合計（E）','10'),('その他費用合計（E）','20'),('未売却品の推定売却額合計（E）','100')]:
                        calc.get_by_label(label,exact=True).fill(value)
                    expect(calc.get_by_role('row').filter(has_text='1時間あたりギルドXP').locator('td')).to_have_text('200')
                    expect(calc.get_by_role('row').filter(has_text='1時間あたり純利益（E）').locator('td')).to_have_text('300')
                    assert p.goto(base+'guilds/rewards/',wait_until='domcontentloaded').status==200
                    s=p.locator('[data-wiki-search]')
                    expect(s.get_by_role('status')).to_have_text('1 / 1 件')
                    expect(s.get_by_role('link',name='D09SYNTH Non Guild Reward',exact=False)).to_have_count(0)
                    plan=p.locator('.d09-guild-plan')
                    for label,value in [('配分前の個人XP','1000'),('仮定の寄付率（%）','25'),('現在の累計ギルドXP','100'),('目標の累計ギルドXP','300'),('入力したギルドXP/時','100')]:
                        plan.get_by_label(label,exact=True).fill(value)
                    expect(plan.get_by_role('status')).to_contain_text('寄付相当XP 250／個人残存相当XP 750／残り必要ギルドXP 200／目標までの時間（h） 2')
                    plan.get_by_label('仮定の寄付率（%）').fill('101')
                    expect(plan.get_by_role('status')).to_contain_text('寄付相当XP 未算出')
                    growth=p.locator('[data-quest="guild-growth-preparation"]')
                    expect(growth.get_by_role('checkbox').first).not_to_be_checked()
                    growth.get_by_role('checkbox').first.check()
                    comp=p.locator('.d09-guild-comparison')
                    comp.get_by_label('共通測定条件').fill('fixture only')
                    comp.get_by_label('共通資源名・単位').fill('fixture units')
                    comp.get_by_label('同一条件・受取先を確認').check()
                    for key in ['A','B']:
                        comp.get_by_label(key+' 根拠').select_option('measured')
                        for label,value in [('全測定時間（分）','30'),('ギルドXP合計','100' if key=='A' else '150'),('個人Combat XP合計','50'),('共通資源獲得数','20'),('個人実収入（E）','200' if key=='A' else '250'),('個人費用合計（E）','50')]:
                            comp.get_by_label(key+' '+label,exact=True).fill(value)
                    expect(comp.get_by_role('status')).to_contain_text('ギルドXP差（XP/時） 100')
                    expect(comp.get_by_role('status')).to_contain_text('個人純利益差（E/時） 100')
                    comp.get_by_label('B 根拠').select_option('estimated')
                    expect(comp.get_by_role('status')).to_contain_text('比較未算出')
                    p.reload()
                    expect(p.locator('[data-quest="guild-growth-preparation"]').get_by_role('checkbox').first).to_be_checked()
                    expect(p.locator('.d09-guild-plan').get_by_label('配分前の個人XP')).to_have_value('')
                    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                    assert not errors,errors
                    ctx.close()
                    print('PASS D09 guild',width,height,flush=True)
                browser.close()
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
    assert baseline==digest_tree()
    print('PASS D09 source unchanged',flush=True)

if __name__=='__main__':main()
