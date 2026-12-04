"""D-07 isolated approved records + browser calculator regression."""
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
    with tempfile.TemporaryDirectory(prefix='d07-types-') as td:
        site,projection=prepare(Path(td),professions=True)
        webroot=Path(td)/'http';webroot.mkdir();(webroot/'WynnCraft-Wiki-JP').symlink_to(site,target_is_directory=True)
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(webroot)))
        thread=Thread(target=server.serve_forever,daemon=True);thread.start()
        base=f'http://127.0.0.1:{server.server_port}/WynnCraft-Wiki-JP/'
        def fill(root,pairs):
            for label,value in pairs:
                root.get_by_label(label,exact=True).fill(value)
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch()
                for width,height in [(1440,900),(390,844),(768,1024),(844,390)]:
                    ctx=browser.new_context(viewport={'width':width,'height':height},has_touch=width<1000)
                    ctx.route('**/*',lambda r:r.continue_() if urlsplit(r.request.url).netloc==urlsplit(base).netloc else r.abort())
                    p=ctx.new_page();p.set_default_timeout(10000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
                    assert p.goto(base+'professions/',wait_until='domcontentloaded').status==200
                    s=p.locator('[data-wiki-search]');r=p.locator('[data-wiki-compare]')
                    expect(s.get_by_role('status')).to_have_text('8 / 8 件')
                    expect(r.get_by_role('status')).to_contain_text('同一条件')
                    for kind,n in [('professions',2),('gathering-spots',1),('materials-ingredients',2),('crafting-recipes',1),('gathering-tools',2)]:
                        s.get_by_label('データ種別',exact=True).select_option(kind)
                        expect(s.get_by_role('status')).to_have_text(f'{n} / 8 件')
                    s.get_by_role('button',name='検索条件をリセット').click()
                    gid='id:professions:00000000-0000-4000-8000-000000000031'
                    s.get_by_label('生活スキル',exact=True).select_option(gid)
                    expect(s.get_by_role('status')).to_have_text('5 / 8 件')
                    r.get_by_label('データ種別',exact=True).select_option('gathering-tools')
                    r.get_by_role('checkbox').nth(0).check();r.get_by_role('checkbox').nth(1).check()
                    expect(r.get_by_role('status')).to_contain_text('選択 2/4')
                    expect(r.locator('thead th')).to_have_count(3)
                    assert p.goto(base+'professions/materials/',wait_until='domcontentloaded').status==200
                    s=p.locator('[data-wiki-search]')
                    expect(s.get_by_role('status')).to_have_text('2 / 2 件')
                    s.get_by_label('生活スキル',exact=True).select_option(gid)
                    expect(s.get_by_role('status')).to_have_text('1 / 2 件')
                    assert p.goto(base+'professions/recipes/',wait_until='domcontentloaded').status==200
                    expect(p.locator('[data-wiki-search]').get_by_role('status')).to_have_text('1 / 1 件')
                    stock=p.locator('.profession-recipe-stock')
                    fill(stock,[('作成回数','2'),('1回の追加費用（E）','5'),('素材名・Tier','fixture T1'),('1回の必要個数','3'),('所持個数','4'),('単価（E）','10')])
                    expect(stock.get_by_role('status')).to_contain_text('全量購入相当費用 70 E ／ 不足分購入支出 30 E')
                    stock.get_by_role('button',name='材料を追加').click()
                    stock.get_by_label('素材名・Tier',exact=True).last.fill('ＦＩＸＴＵＲＥ   T1')
                    expect(stock.get_by_role('status')).to_contain_text('合算')
                    stock.get_by_role('button',name='削除',exact=True).last.click()
                    stock.get_by_label('所持個数',exact=True).fill('6')
                    stock.get_by_label('単価（E）',exact=True).fill('')
                    expect(stock.get_by_role('status')).to_contain_text('全量購入相当費用 未算出 E ／ 不足分購入支出 10 E')
                    assert p.goto(base+'professions/leveling/',wait_until='domcontentloaded').status==200
                    s=p.locator('[data-wiki-search]')
                    expect(s.get_by_role('status')).to_have_text('1 / 1 件')
                    expect(s.get_by_role('link',name='D07SYNTH Combat XP',exact=False)).to_have_count(0)
                    level=p.locator('.profession-level-calculator')
                    fill(level,[('現在の生活スキルレベル','1'),('目標レベル','2'),('現在レベル到達時の累計XP','0'),('次レベル到達時の累計XP','100'),('目標レベル到達時の累計XP','100'),('現在レベル内の獲得XP','20'),('1回の獲得XP','20'),('1回の所要時間（分）','2'),('1回の追加費用（E）','5')])
                    expect(level.get_by_role('row').filter(has_text='必要採集・製作回数').locator('td')).to_have_text('4')
                    expect(level.get_by_role('row').filter(has_text='推定時間（分）').locator('td')).to_have_text('8')
                    expect(level.get_by_role('row').filter(has_text='推定費用（E）').locator('td')).to_have_text('20')
                    assert p.goto(base+'professions/tools-boosts/',wait_until='domcontentloaded').status==200
                    expect(p.locator('[data-wiki-search]').get_by_role('status')).to_have_text('2 / 2 件')
                    assert p.goto(base+'professions/money/',wait_until='domcontentloaded').status==200
                    money=p.locator('.profession-money-calculator')
                    fill(money,[('売却個数','10'),('1個の売却単価（E）','20'),('売上比例手数料率（%）','10'),('その他費用合計（E）','50'),('全所要時間（分）','30')])
                    expect(money.get_by_role('row').filter(has_text='推定純利益（E）').locator('td')).to_have_text('130')
                    expect(money.get_by_role('row').filter(has_text='毎時純利益（E/h）').locator('td')).to_have_text('260')
                    assert p.goto(base+'professions/efficiency/',wait_until='domcontentloaded').status==200
                    comp=p.locator('.d07-profession-comparison')
                    expect(comp.get_by_role('status')).to_contain_text('比較未算出')
                    comp.get_by_label('共通測定条件').fill('fixture only')
                    comp.get_by_label('同一条件・収入区分を確認').check()
                    for key in ['A','B']:
                        comp.get_by_label(key+' 対象').select_option('gather')
                        comp.get_by_label(key+' 根拠').select_option('measured')
                        fill(comp,[(key+' '+label,value) for label,value in [('行動時間（分）','20'),('追加時間（分）','10'),('行動回数','20'),('獲得個数','40'),('生活スキルXP合計','100' if key=='A' else '150'),('収入合計（E）','200' if key=='A' else '250'),('費用合計（E）','50')]])
                    expect(comp.get_by_role('status')).to_contain_text('純利益差（E/時） 100')
                    comp.get_by_label('B 対象').select_option('craft')
                    expect(comp.get_by_role('status')).to_contain_text('比較未算出')
                    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                    assert not errors,errors
                    ctx.close()
                    print('PASS D07 professions',width,height,flush=True)
                browser.close()
        finally:
            server.shutdown();server.server_close();thread.join(timeout=5)
    assert baseline==digest_tree()
    print('PASS D07 source unchanged',flush=True)

if __name__=='__main__':main()
