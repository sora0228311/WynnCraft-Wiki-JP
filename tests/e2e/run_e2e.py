"""F-02 real-browser smoke/regression tests, isolated localhost only."""
import argparse
from datetime import datetime, timezone
from functools import partial
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import platform
import re
import subprocess
import sys
import tempfile
import threading
import time
import traceback
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
from prepare_site import ROOT, prepare, digest_tree

def now():return datetime.now(timezone.utc).isoformat()
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,fmt,*args):pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--output',type=Path,required=True);ap.add_argument('--browser',choices=['chromium','firefox','webkit'],default='chromium');args=ap.parse_args()
    out=args.output.expanduser().resolve()
    if out==ROOT or ROOT in out.parents:raise SystemExit('Output must be outside repository')
    out.mkdir(mode=0o700,parents=False,exist_ok=False)
    report=dict(schemaVersion=1,startedAt=now(),scope='synthetic E2E, real browser engine, not physical device or live Pages',commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),platform=platform.platform(),python=platform.python_version(),browser=args.browser,cases=[],sourceUnchanged=False,stage=None)
    baseline=digest_tree()
    try:
        with tempfile.TemporaryDirectory(prefix='wynn-e2e-') as td:
            tmp=Path(td);site,projection=prepare(tmp);report['stage']={'records':8,'strictBuild':True,'actualB06':True}
            # Serve under the production-style subpath; outside-network traffic is blocked.
            webroot=tmp/'http';webroot.mkdir();(webroot/'WynnCraft-Wiki-JP').symlink_to(site,target_is_directory=True)
            server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(webroot)))
            worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
            origin=f'http://127.0.0.1:{server.server_port}';base=origin+'/WynnCraft-Wiki-JP/'
            report['origin']=origin;report['externalNetwork']='blocked in browser contexts'
            try:
                with sync_playwright() as pw:
                    browser=getattr(pw,args.browser).launch(headless=True)
                    report['browserVersion']=browser.version
                    def run_case(name,fn,mobile=False):
                        start=time.monotonic();errors=[];blocked=[];shots=[];context=browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1440,'height':900},device_scale_factor=1,is_mobile=mobile and args.browser!='firefox',has_touch=mobile,locale='ja-JP',timezone_id='Asia/Tokyo',service_workers='block')
                        def gate(route):
                            if urlsplit(route.request.url).netloc==urlsplit(origin).netloc:route.continue_()
                            else:blocked.append(urlsplit(route.request.url).netloc);route.abort()
                        context.route('**/*',gate)
                        page=context.new_page();page.set_default_timeout(10000)
                        page.on('pageerror',lambda error:errors.append(str(error)))
                        def shot(label,full=False):
                            file=f'{len(report["cases"])+1:02d}-{name}-{label}.png'
                            page.screenshot(path=out/file,full_page=full,timeout=10000);shots.append(file)
                        result={'name':name,'viewport':'390x844 mobile emulation' if mobile else '1440x900 desktop','status':'fail'}
                        try:
                            fn(page,context,shot)
                            assert not errors,errors
                            shot('pass');result['status']='pass'
                        except Exception:
                            result['error']=traceback.format_exc()
                            try:shot('failure')
                            except Exception:pass
                        finally:
                            result.update(seconds=round(time.monotonic()-start,3),pageErrors=errors,blockedHosts=sorted(set(blocked)),screenshots=shots)
                            context.close();report['cases'].append(result)
                            print(result['status'].upper(),name,flush=True)
                            if result['status']=='fail':print(result.get('error',''),flush=True)
                    def home(p):
                        response=p.goto(base,wait_until='domcontentloaded');assert response.status==200
                        expect(p.locator('[data-wiki-search] [role=status]')).to_contain_text('8 / 8 件')
                        expect(p.locator('[data-wiki-compare] [role=status]')).to_contain_text('同一条件')
                    def fixture(p):
                        assert p.goto(base+'e2e-fixture/',wait_until='domcontentloaded').status==200
                        expect(p.locator('.quest-progress[data-quest=e2e-a] [role=status]')).to_contain_text('0 / 2')
                    def site_navigation(p,c,shot):
                        home(p);expect(p.locator('h1')).to_contain_text('Wynncraft')
                        assert p.locator('.wiki-category-grid a').count()==9
                        p.locator('.wiki-category-grid').get_by_text('職業・ビルド').click()
                        expect(p.locator('h1')).to_contain_text('職業・ビルド')
                        assert p.locator('.md-content__inner a').filter(has_text=re.compile('Archer')).count()>=1
                        p.go_back();expect(p.locator('[data-wiki-search] [role=status]')).to_contain_text('8 / 8')
                    def search(p,c,shot):
                        home(p);s=p.locator('[data-wiki-search]')
                        q=s.get_by_label('名称・固有ID');q.fill('alias-3');expect(s.get_by_role('status')).to_have_text('1 / 8 件')
                        q.fill('かくう3');expect(s.get_by_role('status')).to_have_text('1 / 8 件')
                        q.fill('架空武器3');expect(s.get_by_role('status')).to_have_text('1 / 8 件')
                        q.fill(projection['records'][0]['id']);expect(s.get_by_role('status')).to_have_text('1 / 8 件')
                        s.get_by_role('button',name='検索条件をリセット').click()
                        s.locator('label').filter(has_text=re.compile('^データ種別')).locator('select').select_option('weapons')
                        expect(s.get_by_role('status')).to_have_text('6 / 8 件')
                        s.get_by_label('必要／登録レベル下限').fill('10');s.get_by_label('必要／登録レベル上限').fill('20')
                        expect(s.get_by_role('status')).to_have_text('3 / 8 件')
                        s.get_by_label('必要／登録レベル下限').fill('30');expect(s.get_by_role('status')).to_contain_text('範囲')
                        s.get_by_role('button',name='検索条件をリセット').click()
                        q.fill('Synthetic weapon 3');expect(s.get_by_role('status')).to_have_text('1 / 8 件')
                        shot('search');link=s.locator('tbody a');expected=link.get_attribute('href');assert expected.startswith(base+'items/records/weapons/'),expected
                        link.click();expect(p).to_have_url(expected);expect(p.locator('h1')).to_contain_text('Synthetic weapon 3')
                    def comparison(p,c,shot):
                        home(p);r=p.locator('[data-wiki-compare]');r.get_by_label('データ種別').select_option('weapons')
                        r.get_by_label('ランキング指標').select_option('requiredLevel')
                        expect(r.locator('input[type=checkbox]')).to_have_count(6)
                        for i in range(4):r.locator('input[type=checkbox]').nth(i).check()
                        expect(r.locator('input[type=checkbox]:checked')).to_have_count(4)
                        expect(r.locator('input[type=checkbox]:disabled')).to_have_count(2)
                        expect(r.locator('thead th')).to_have_count(5)
                        assert r.locator('ol').count()==1
                        ranks=r.locator('ol').first.locator('li').evaluate_all('(xs)=>xs.map(x=>x.value)')
                        assert ranks==[1,2,3,4,4,6],ranks
                        r.get_by_label('順位の方向').select_option('asc')
                        assert r.locator('ol').first.locator('li').evaluate_all('(xs)=>xs.map(x=>x.value)')==[1,2,2,4,5,6]
                        shot('comparison');r.locator('input[type=checkbox]').first.uncheck();expect(r.locator('thead th')).to_have_count(4)
                        r.get_by_role('button',name='選択を解除').click();expect(r.locator('table')).to_have_count(0)
                    def legacy(p,c,shot):
                        fixture(p);r=p.locator('.equipment-comparison')
                        r.get_by_label('評価・効率順').select_option('r:総合おすすめ度')
                        assert r.locator('.equipment-ranking li').evaluate_all('(xs)=>xs.map(x=>x.value)')==[1,1,3]
                        for i in range(4):r.locator('input[type=checkbox]').nth(i).check()
                        expect(r).to_contain_text('★☆☆☆☆');expect(r).to_contain_text('未評価')
                        expect(r).to_contain_text('単位未確認・不一致')
                        r.get_by_label('評価・効率順').select_option('n-:HP（HP）');expect(r.locator('.equipment-ranking li')).to_have_count(0)
                        r.get_by_label('棒グラフの指標').select_option('利益（E）')
                        expect(r.locator('svg')).to_have_count(2)
                        expect(p.locator('.build-radar').first.locator('svg')).to_have_count(1)
                        expect(p.locator('.leveling-comparison').first.locator('.leveling-chart')).to_have_count(2)
                        shot('charts')
                    def calculations(p,c,shot):
                        fixture(p);r=p.locator('.id-roll-calculator')
                        for name,v in [('最低品質の値','-20'),('最高品質の値','40'),('実際の鑑定値','10')]:r.get_by_label(name).fill(v)
                        expect(r.get_by_role('status')).to_contain_text('50.0%')
                        r.get_by_label('実際の鑑定値').fill('41');expect(r).to_contain_text('範囲外')
                        r.get_by_label('実際の鑑定値').fill('');expect(r).to_contain_text('未入力')
                        r.get_by_label('実際の鑑定値').fill('10')
                        b=p.locator('.endgame-efficiency-calculator').first
                        for name,v in [('全試行数','4'),('成功数','3'),('全試行の合計時間（分）','40'),('通常報酬のCombat XP合計','800')]:b.get_by_label(name,exact=True).fill(v)
                        expect(b.get_by_role('row').filter(has_text='成功率（%）')).to_contain_text('75')
                        expect(b.get_by_role('row').filter(has_text='1時間あたりXP')).to_contain_text('1,200')
                        b.get_by_label('成功数',exact=True).fill('0');expect(b.get_by_role('row').filter(has_text='成功率（%）')).to_contain_text('0')
                        b.get_by_label('全試行の合計時間（分）',exact=True).fill('0');expect(b.get_by_role('status')).to_contain_text('確認してください')
                    def storage(p,c,shot):
                        fixture(p);a=p.locator('[data-quest=e2e-a]');b=p.locator('[data-quest=e2e-b]')
                        a.locator('input').first.check();expect(a.get_by_role('status')).to_contain_text('1 / 2');expect(b.get_by_role('status')).to_contain_text('0 / 1')
                        p.reload();expect(a.locator('input').first).to_be_checked();a.locator('input').nth(1).check();expect(a.get_by_role('status')).to_contain_text('100.0%')
                        b.locator('input').first.check()
                        p.once('dialog',lambda d:d.dismiss());a.get_by_role('button',name='攻略進捗をリセット').click();expect(a.get_by_role('status')).to_contain_text('2 / 2')
                        p.once('dialog',lambda d:d.accept());a.get_by_role('button',name='攻略進捗をリセット').click();expect(a.get_by_role('status')).to_contain_text('0 / 2');expect(b.get_by_role('status')).to_contain_text('1 / 1')
                        p.goto(base);p.goto(base+'e2e-fixture/');expect(b.locator('input').first).to_be_checked()
                        keys=p.evaluate('Object.keys(localStorage).filter(k=>k.startsWith("wynnwiki:quest:"))');assert len(keys)==2
                    def storage_blocked(p,c,shot):
                        c.add_init_script("const g=Storage.prototype.getItem,s=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){if(k.startsWith('wynnwiki:'))throw new Error('synthetic blocked storage');return s.call(this,k,v)}; Storage.prototype.getItem=function(k){if(k.startsWith('wynnwiki:'))throw new Error('synthetic blocked storage');return g.call(this,k)};")
                        fixture(p);a=p.locator('[data-quest=e2e-a]');a.locator('input').first.check();expect(a.get_by_role('status')).to_contain_text('1 / 2');expect(a).to_contain_text('保存できない')
                        p.reload();expect(a.get_by_role('status')).to_contain_text('0 / 2')
                    def corrupt_storage(p,c,shot):
                        fixture(p);p.evaluate("""()=>{for(const k of ['e2e-a','e2e-b'])localStorage.setItem('wynnwiki:quest:'+location.pathname+':'+k+':1',k==='e2e-a'?'{bad':'["unknown","1","1"]')}""")
                        p.reload();expect(p.locator('[data-quest=e2e-a] [role=status]')).to_contain_text('0 / 2');expect(p.locator('[data-quest=e2e-b] [role=status]')).to_contain_text('1 / 1')
                    def spoiler_image(p,c,shot):
                        fixture(p);d=p.locator('#test-spoiler');expect(d).not_to_have_attribute('open','')
                        p.get_by_role('button',name='ネタバレをすべて表示').click();expect(d).to_have_attribute('open','')
                        p.reload();expect(d).to_have_attribute('open','')
                        p.get_by_role('button',name='ネタバレをすべて隠す').click();expect(d).not_to_have_attribute('open','')
                        p.get_by_text('隠れた手順へ移動').click();expect(d).to_have_attribute('open','')
                        p.get_by_role('link',name='架空攻略画像を拡大表示').click();dialog=p.get_by_role('dialog',name='攻略画像の拡大表示');expect(dialog).to_be_visible();expect(dialog.locator('img')).to_be_visible();assert dialog.locator('img').evaluate('(e)=>e.complete && e.naturalWidth>0')
                        shot('image');p.keyboard.press('Escape');expect(dialog).to_have_count(0)
                    def clipboard(p,c,shot):
                        fixture(p);assert p.locator('.quest-coordinate-copy').count()==3
                        # Permission-granted real Chromium clipboard; no command execution.
                        if args.browser!='chromium':
                            # Other engines do not expose equivalent permissions. Test failure path.
                            p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})")
                            p.locator('.quest-coordinate-copy').first.click();expect(p.locator('.quest-copy-status').first).to_contain_text('コピーできません')
                            return
                        c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
                        p.locator('.quest-coordinate-copy').first.click();expect(p.locator('.quest-copy-status').first).to_contain_text('コピーしました');assert p.evaluate('navigator.clipboard.readText()')=='-12 64 0'
                        p.locator('.wynnbuilder-copy').click();expect(p.locator('.wynnbuilder-copy-status').first).to_contain_text('コピーしました');assert p.evaluate('navigator.clipboard.readText()')=='https://wynnbuilder.github.io/builder/#C09Synthetic_+-'
                        p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})")
                        p.locator('.quest-coordinate-copy').first.click();expect(p.locator('.quest-copy-status').first).to_contain_text('コピーできません')
                    def errors(p,c,shot):
                        path='**/assets/data/b06-records.json'
                        for mode,body,search_text,compare_text in [(404,'','未生成','未生成'),(200,'{"schemaVersion":1,"records":[]}','0 / 0 件','0 件'),(200,'{"schemaVersion":9,"records":[]}','失敗','失敗')]:
                            p.route(path,lambda r:r.fulfill(status=mode,content_type='application/json',body=body))
                            p.goto(base);expect(p.locator('[data-wiki-search] [role=status]')).to_contain_text(search_text);expect(p.locator('[data-wiki-compare] [role=status]')).to_contain_text(compare_text);p.unroute(path)
                        p.route(path,lambda r:r.abort());p.goto(base)
                        expect(p.locator('[data-wiki-search] [role=status]')).to_contain_text('失敗')
                        expect(p.locator('[data-wiki-compare] [role=status]')).to_contain_text('失敗')
                        p.unroute(path)
                        for selector in ['[data-wiki-search]','[data-wiki-compare]']:p.locator(selector).get_by_role('button',name='再読み込み').click()
                        expect(p.locator('[data-wiki-search] [role=status]')).to_contain_text('8 / 8');expect(p.locator('[data-wiki-compare] [role=status]')).to_contain_text('同一条件')
                    def mobile(p,c,shot):
                        home(p);expect(p.locator('.md-header')).to_be_visible()
                        r=p.locator('[data-wiki-search]');r.get_by_label('名称・固有ID').fill('Synthetic weapon');expect(r.get_by_role('status')).to_have_text('6 / 8 件')
                        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+2'),p.evaluate('[document.documentElement.scrollWidth,innerWidth]')
                        shot('mobile-search');fixture(p);p.locator('[data-quest=e2e-a] input').first.check();expect(p.locator('[data-quest=e2e-a] [role=status]')).to_contain_text('1 / 2')
                        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
                    for name,fn in [('navigation',site_navigation),('public-search',search),('public-comparison',comparison),('legacy-comparison-charts',legacy),('calculations',calculations),('storage-persistence',storage),('storage-blocked',storage_blocked),('storage-corrupt',corrupt_storage),('spoiler-image',spoiler_image),('clipboard',clipboard),('public-json-errors',errors)]:run_case(name,fn)
                    def chart_boundaries(p,c,shot):
                        fixture(p);r=p.locator('.equipment-comparison')
                        r.get_by_label('評価・効率順').select_option('r:総合おすすめ度')
                        for i in range(4):r.locator('input[type=checkbox]').nth(i).check()
                        r.get_by_label('棒グラフの指標').select_option('利益（E）')
                        radar=r.locator('.wiki-radar-chart');bars=r.locator('.wiki-signed-bars')
                        expect(radar.locator('.wiki-chart-grid')).to_have_count(5)
                        expect(radar.locator('.wiki-chart-axis')).to_have_count(6)
                        expect(radar.locator('.wiki-chart-tick')).to_have_count(5)
                        expect(radar.locator('.wiki-chart-series')).to_have_count(1)
                        expect(r).to_contain_text('高いほど難しい')
                        expect(r).to_contain_text('未描画（6軸')
                        expect(bars.locator('.wiki-bar-value')).to_have_count(2)
                        expect(bars.locator('.wiki-bar-zero')).to_have_count(1)
                        expect(bars.locator('.wiki-bar-missing')).to_have_count(1)
                        assert bars.locator('.wiki-bar-value').evaluate_all("(xs)=>xs.every(x=>Number.isFinite(+x.getAttribute('x'))&&Number.isFinite(+x.getAttribute('width'))&&+x.getAttribute('width')>0)")
                        expect(r.locator('.wiki-chart-ticks')).to_contain_text('-10 E ／ 0 E ／ 10 E')
                        expect(p.locator('#chart-missing svg')).to_have_count(0)
                        expect(p.locator('#chart-missing')).to_contain_text('描画しません')
                        expect(p.locator('#chart-levels .leveling-chart')).to_have_count(2)
                        expect(p.locator('#chart-levels .leveling-chart').first.locator('.leveling-chart-bar')).to_have_count(2)
                        expect(p.locator('#chart-levels')).to_contain_text('架空推定：0 XP/h（推定）')
                        expect(p.locator('#chart-levels')).to_contain_text('架空未確認、架空不正')
                        expect(p.locator('#chart-mixed .leveling-chart')).to_have_count(0)
                        expect(p.locator('#chart-mixed')).to_contain_text('比較条件が混在')
                        r.get_by_label('棒グラフの指標').select_option('HP（HP）')
                        expect(r.locator('.wiki-signed-bars')).to_have_count(0)
                        expect(r).to_contain_text('比較可能な同一単位の数値なし')
                        r.get_by_label('棒グラフの指標').select_option('利益（E）')
                        # Extreme geometry uses the real shared renderer, not a copied formula.
                        p.evaluate("""()=>{const box=document.createElement('div');box.id='chart-extreme';box.append(WikiCharts.bars('架空境界','E',[{name:'最小',value:-Number.MAX_VALUE},{name:'ゼロ',value:0},{name:'最大',value:Number.MAX_VALUE}]));document.querySelector('.md-content__inner').append(box)}""")
                        assert p.locator('#chart-extreme rect').evaluate_all("(xs)=>xs.length===2&&xs.every(x=>Number.isFinite(+x.getAttribute('width'))&&+x.getAttribute('width')>0)")
                        p.locator('#chart-extreme').scroll_into_view_if_needed();shot('extreme')
                    def chart_themes(p,c,shot):
                        fixture(p);r=p.locator('.equipment-comparison')
                        for i in range(4):r.locator('input[type=checkbox]').nth(i).check()
                        r.get_by_label('棒グラフの指標').select_option('利益（E）')
                        for width,height,label in [(1440,900,'desktop'),(768,1024,'tablet'),(390,844,'phone'),(844,390,'landscape')]:
                            p.set_viewport_size({'width':width,'height':height})
                            for scheme in ['default','slate']:
                                # Use actual theme toggle when current scheme differs.
                                if p.locator('body').get_attribute('data-md-color-scheme')!=scheme:
                                    p.locator('label[for^="__palette_"]:visible').first.click()
                                expect(p.locator('body')).to_have_attribute('data-md-color-scheme',scheme)
                                r.locator('.wiki-radar-chart').scroll_into_view_if_needed()
                                assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
                                for chart in r.locator('svg').all():
                                    assert chart.evaluate('(e)=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&b.left>=-2&&b.right<=innerWidth+2}')
                                stroke=r.locator('.wiki-chart-series').first.evaluate('(e)=>getComputedStyle(e).stroke')
                                assert stroke==('rgb(22, 108, 73)' if scheme=='default' else 'rgb(112, 217, 163)'),stroke
                                shot(label+'-'+scheme)
                    run_case('mobile-smoke',mobile,True)
                    run_case('chart-boundaries',chart_boundaries)
                    run_case('chart-themes',chart_themes)
                    def calculator_inputs(p,c,shot):
                        fixture(p)
                        def fill(r,values):
                            for name,v in values:r.get_by_label(name,exact=True).fill(str(v))
                        def status(r,text):expect(r.get_by_role('status')).to_contain_text(text)
                        def value(r,label,text):expect(r.get_by_role('rowheader',name=label,exact=True).locator('..').locator('td')).to_have_text(text)
                        r=p.locator('.powder-upgrade-calculator')
                        fill(r,[('目標個数',2),('1個の合成に必要な個数',3),('1回の合成費（Emerald）',5)])
                        status(r,'6個 ／ 合成費用：10 Emerald')
                        fill(r,[('目標個数',1.5)]);status(r,'確認してください')
                        fill(r,[('目標個数',2),('1個の合成に必要な個数',0)]);status(r,'入力してください')
                        r=p.locator('.crafted-cost-calculator')
                        fill(r,[('作成回数',3),('1回の追加費用（Emerald）',2),('1回の必要個数',2),('単価（Emerald）',4)])
                        status(r,'合計費用：30 Emerald')
                        fill(r,[('単価（Emerald）',0)]);status(r,'合計費用：6 Emerald')
                        fill(r,[('単価（Emerald）','')]);status(r,'未入力')
                        fill(r,[('作成回数',9007199254740992)]);status(r,'作成回数を確認')
                        r=p.locator('.emerald-converter');fill(r,[('数量',4161)]);status(r,'4,161 E ＝ 1 LE 1 EB 1 E')
                        r.get_by_label('通貨').select_option('4096');fill(r,[('数量',0)]);status(r,'0 E ＝ 0 LE 0 EB 0 E')
                        fill(r,[('数量',9007199254740991)]);status(r,'有効な整数')
                        r=p.locator('.endgame-reward-calculator')
                        fill(r,[('交換回数',2),('交換1回の必要数',5),('所持数',1),('成功1周の獲得数',3),('成功1周の所要時間（分）',2.5)])
                        status(r,'3周 ／ 推定時間：7.5分')
                        fill(r,[('成功1周の獲得数',0)]);status(r,'計算不可')
                        r=p.locator('.profession-level-calculator')
                        fill(r,[('現在の生活スキルレベル',2),('目標レベル',4),('現在レベル到達時の累計XP',100),('次レベル到達時の累計XP',200),('目標レベル到達時の累計XP',350),('現在レベル内の獲得XP',20),('1回の獲得XP',50),('1回の所要時間（分）',2),('1回の追加費用（E）',3)])
                        value(r,'必要採集・製作回数','5');value(r,'推定時間（分）','10')
                        fill(r,[('1回の獲得XP',0)]);value(r,'必要採集・製作回数','未算出')
                        r=p.locator('.profession-recipe-stock')
                        fill(r,[('作成回数',3),('1回の追加費用（E）',2),('1回の必要個数',2),('所持個数',3),('単価（E）',5)])
                        status(r,'全量購入相当費用 36 E ／ 不足分購入支出 21 E')
                        fill(r,[('所持個数',6)]);status(r,'不足分購入支出 6 E')
                        r=p.locator('.profession-recipe-layout')
                        fill(r,[('行数（任意の書式）',2),('列数（任意の書式）',3)]);r.get_by_role('button',name='配置案を作成').click();expect(r.locator('table input')).to_have_count(12)
                        fill(r,[('行数（任意の書式）',9)]);r.get_by_role('button',name='配置案を作成').click();expect(r.locator('table')).to_have_count(0)
                        r=p.locator('.profession-boost-calculator')
                        fill(r,[('基礎XP（補正前）',100),('補正率（%・符号付き）',-20)])
                        r.get_by_label('確認済みの計算方式を選択').select_option('add');status(r,'適用後XP 80')
                        fill(r,[('補正率（%・符号付き）',-101)]);status(r,'確認してください')
                        r=p.locator('.profession-money-calculator')
                        fill(r,[('売却個数',10),('1個の売却単価（E）',20),('売上比例手数料率（%）',5),('その他費用合計（E）',100),('全所要時間（分）',30)])
                        value(r,'推定純利益（E）','90');value(r,'毎時純利益（E/h）','180')
                        fill(r,[('全所要時間（分）',0)]);value(r,'毎時純利益（E/h）','未算出')
                        fill(r,[('売上比例手数料率（%）',100)]);value(r,'推定純利益（E）','未算出')
                        r=p.locator('.profession-efficiency-calculator')
                        fill(r,[('行動時間（分）',20),('重複しない追加時間（分）',10),('行動回数',12),('素材・完成品の獲得個数',24),('生活スキルXP合計',300),('費用合計（E）',0)])
                        value(r,'採集XP/時','600');value(r,'XP/E','費用なし（比率は対象外）')
                        fill(r,[('素材・完成品の獲得個数',1.5)]);value(r,'素材個数/時','未算出')
                        r=p.locator('.exploration-travel-calculator')
                        r.get_by_label('所要時間の計算方式').select_option('distance')
                        fill(r,[('利用回数',3),('実経路距離（ブロック）',300),('実測平均速度（ブロック/秒）',5),('1回の追加時間（秒）',10),('初期費用（E）',20),('1回の利用費用（E）',2)])
                        value(r,'1回の所要時間（秒）','70');value(r,'合計費用（E）','26')
                        fill(r,[('実測平均速度（ブロック/秒）',0)]);value(r,'1回の所要時間（秒）','未算出')
                        r=p.locator('#c04-guild')
                        fill(r,[('全試行数',4),('成功数',3),('全試行の合計時間（分）',40),('ギルドXP合計',800)])
                        value(r,'1時間あたりギルドXP','1,200')
                        fill(r,[('ギルドXP合計','1e308')]);value(r,'1時間あたりギルドXP','未算出')
                        r.scroll_into_view_if_needed();shot('guild')
                    run_case('calculator-inputs',calculator_inputs)
                    def checklist_bulk(p,c,shot):
                        fixture(p)
                        for kind in ['preparation','exploration','equipment','guild']:
                            r=p.locator('#c05-'+kind)
                            expect(r.get_by_role('status')).to_contain_text('0 / 3（0.0%）')
                            r.locator('input').first.check();expect(r.get_by_role('status')).to_contain_text('1 / 3（33.3%）')
                            r.get_by_role('button',name='すべて選択').click();expect(r.get_by_role('status')).to_contain_text('3 / 3（100.0%）')
                            expect(r.locator('input:checked')).to_have_count(3)
                        p.reload()
                        for kind in ['preparation','exploration','equipment','guild']:expect(p.locator('#c05-'+kind+' input:checked')).to_have_count(3)
                        r=p.locator('#c05-preparation')
                        p.once('dialog',lambda d:d.dismiss());r.get_by_role('button',name='すべて解除').click();expect(r.locator('input:checked')).to_have_count(3)
                        p.once('dialog',lambda d:d.accept());r.get_by_role('button',name='すべて解除').click();expect(r.get_by_role('status')).to_contain_text('0 / 3')
                        expect(p.locator('#c05-equipment input:checked')).to_have_count(3)
                        r=p.locator('#c05-guild');r.locator('input').first.uncheck();expect(r.get_by_role('status')).to_contain_text('2 / 3')
                        p.goto(base);p.goto(base+'e2e-fixture/');expect(p.locator('#c05-guild input:checked')).to_have_count(2)
                        r.scroll_into_view_if_needed();shot('bulk')
                    def checklist_compatibility(p,c,shot):
                        fixture(p)
                        p.evaluate("""()=>{const k=s=>'wynnwiki:quest:'+location.pathname+':'+s;localStorage.setItem(k('c05-revision:1'),'["same","old-hidden"]');localStorage.setItem(k('c05-duplicate:1'),'["a"]');localStorage.setItem(k('c05-partial:1'),'["a","old-hidden","a"]');localStorage.setItem(k('c05-equipment:1'),'{bad');localStorage.setItem('unrelated-test-key','keep');}""")
                        p.reload()
                        expect(p.locator('#c05-old input')).to_be_checked();expect(p.locator('#c05-new input')).not_to_be_checked()
                        p.locator('#c05-new input').check();expect(p.locator('#c05-old input')).to_be_checked()
                        for id in ['c05-duplicate1','c05-duplicate2','c05-missing','c05-empty']:
                            expect(p.locator('#'+id+' input')).to_have_count(0)
                        expect(p.locator('#c05-duplicate1 [role=status]')).to_contain_text('重複')
                        expect(p.locator('#c05-missing [role=status]')).to_contain_text('固有ID')
                        expect(p.locator('#c05-empty [role=status]')).to_contain_text('対象なし')
                        r=p.locator('#c05-partial');expect(r.locator('input')).to_have_count(2);expect(r).to_contain_text('重複 1 件・欠落または不正 1 件')
                        expect(r.get_by_role('status')).to_contain_text('1 / 2')
                        r.get_by_role('button',name='すべて選択').click();expect(r.get_by_role('status')).to_contain_text('2 / 2')
                        p.once('dialog',lambda d:d.accept());r.get_by_role('button',name='攻略進捗をリセット').click();expect(r.get_by_role('status')).to_contain_text('0 / 2')
                        assert p.evaluate("JSON.parse(localStorage.getItem('wynnwiki:quest:'+location.pathname+':c05-partial:1'))")==['old-hidden']
                        r=p.locator('#c05-equipment');r.locator('input').first.check();expect(r.get_by_role('status')).to_contain_text('1 / 3')
                        expect(r).to_contain_text('元の保存データを保護')
                        assert p.evaluate("localStorage.getItem('wynnwiki:quest:'+location.pathname+':c05-equipment:1')")=='{bad'
                        assert p.evaluate("localStorage.getItem('wynnwiki:quest:'+location.pathname+':c05-duplicate:1')")=='["a"]'
                        assert p.evaluate("localStorage.getItem('unrelated-test-key')")=='keep'
                        assert p.evaluate("JSON.parse(localStorage.getItem('wynnwiki:quest:'+location.pathname+':c05-revision:1'))")==['same','old-hidden']
                        # Real storage event in a second tab and scoped merge.
                        other=c.new_page();other.goto(base+'e2e-fixture/');other.locator('#c05-exploration input').first.check()
                        expect(p.locator('#c05-exploration input').first).to_be_checked()
                        p.locator('#c05-exploration input').nth(1).check()
                        expect(other.locator('#c05-exploration input:checked')).to_have_count(2);other.close()
                        r.scroll_into_view_if_needed();shot('compatibility')
                    run_case('checklist-bulk',checklist_bulk)
                    run_case('checklist-compatibility',checklist_compatibility)
                    def backup_restore(p,c,shot):
                        fixture(p);r=p.locator('#c06-hub')
                        a='wynnwiki:exploration:manual:v1';b='wynnwiki:discovery:found:v1';q='wynnwiki:quest:/WynnCraft-Wiki-JP/e2e-fixture/:e2e-a:1'
                        p.evaluate("(ks)=>{localStorage.setItem(ks[0],'[\"old\"]');localStorage.setItem(ks[1],'[\"other\"]');localStorage.setItem('unrelated-c06','keep')}",[a,b]);p.reload()
                        def upload(entries,version=1):
                            r.get_by_label('進捗バックアップJSON').set_input_files({'name':'test.json','mimeType':'application/json','buffer':json.dumps({'format':'wynnwiki-progress','version':version,'entries':entries}).encode()})
                        def restore(accept=True):
                            p.once('dialog',lambda d:d.accept() if accept else d.dismiss());r.get_by_role('button',name='JSONを取り込む（既存と統合）').click()
                        upload({a:['c06-manual'],b:['c06-found'],q:['1','2']});restore(False)
                        expect(r).to_contain_text('復元をキャンセルしました。')
                        expect(r.get_by_role('checkbox',name='架空訪問 を達成済みにする')).not_to_be_checked()
                        restore();expect(r).to_contain_text('進捗を統合しました。')
                        expect(r.get_by_role('checkbox',name='架空訪問 を達成済みにする')).to_be_checked()
                        expect(p.locator('[data-quest=e2e-a] input:checked')).to_have_count(2)
                        expect(p.locator('#c06-discovery-table input[type=checkbox]')).to_be_checked()
                        assert p.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",a)==['old','c06-manual']
                        assert p.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",b)==['other','c06-found']
                        with p.expect_download() as d:r.get_by_role('button',name='JSONエクスポート').click()
                        data=json.loads(d.value.path().read_text(encoding='utf-8'))
                        assert data['version']==1 and data['entries'][q]==['1','2'] and 'unrelated-c06' not in data['entries']
                        upload({a:['bad']},2);r.get_by_role('button',name='JSONを取り込む（既存と統合）').click();expect(r).to_contain_text('バージョン')
                        upload({'unrelated-c06':['bad']});r.get_by_role('button',name='JSONを取り込む（既存と統合）').click();expect(r).to_contain_text('保存キー')
                        r.get_by_label('進捗バックアップJSON').set_input_files({'name':'large.json','mimeType':'application/json','buffer':b'x'*2000001})
                        r.get_by_role('button',name='JSONを取り込む（既存と統合）').click();expect(r).to_contain_text('容量')
                        p.once('dialog',lambda d:d.accept());r.get_by_role('button',name='統合台帳の手動進捗を一括リセット').click()
                        expect(r).to_contain_text('対象の手動進捗をリセットしました。')
                        assert p.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",a)==['old']
                        assert p.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",b)==['other']
                        assert p.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",q)==['1','2']
                        assert p.evaluate("localStorage.getItem('unrelated-c06')")=='keep'
                        r.scroll_into_view_if_needed();shot('restore')
                    def restore_failure(p,c,shot):
                        fixture(p);r=p.locator('#c06-hub');a='wynnwiki:exploration:manual:v1';b='wynnwiki:discovery:found:v1'
                        p.evaluate("(k)=>localStorage.setItem(k,'[\"old\", \"old\"]')",a)
                        p.evaluate("""(k)=>{const old=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw new DOMException('test quota','QuotaExceededError');return old.call(this,key,value)}}""",b)
                        r.get_by_label('進捗バックアップJSON').set_input_files({'name':'quota.json','mimeType':'application/json','buffer':json.dumps({'format':'wynnwiki-progress','version':1,'entries':{a:['new'],b:['new']}}).encode()})
                        p.once('dialog',lambda d:d.accept());r.get_by_role('button',name='JSONを取り込む（既存と統合）').click();expect(r).to_contain_text('巻き戻しました')
                        assert p.evaluate("(k)=>localStorage.getItem(k)",a)=='["old", "old"]'
                        assert p.evaluate("(k)=>localStorage.getItem(k)",b) is None
                        p.reload();p.evaluate("(k)=>localStorage.setItem(k,'{bad')",b)
                        p.once('dialog',lambda d:d.accept());r.get_by_label('進捗バックアップJSON').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps({'format':'wynnwiki-progress','version':1,'entries':{a:['new'],b:['new']}}).encode()})
                        r.get_by_role('button',name='JSONを取り込む（既存と統合）').click();expect(r).to_contain_text('元の保存データを変更していません')
                        assert p.evaluate("(k)=>localStorage.getItem(k)",a)=='["old", "old"]'
                        assert p.evaluate("(k)=>localStorage.getItem(k)",b)=='{bad'
                        r.scroll_into_view_if_needed();shot('rollback')
                    def storage_tabs(p,c,shot):
                        fixture(p);other=c.new_page();other.goto(base+'e2e-fixture/')
                        q='wynnwiki:quest:/WynnCraft-Wiki-JP/e2e-fixture/:e2e-a:1'
                        assert p.evaluate("!!navigator.locks")
                        # Real cooperative writer requests across two tabs; both mutations must survive.
                        p.evaluate("(k)=>{window.c06pending=WikiStorage.transact(localStorage,[[k,old=>[...old,'1']]])}",q)
                        other.evaluate("(k)=>WikiStorage.transact(localStorage,[[k,old=>[...old,'2']]])",q)
                        p.evaluate("window.c06pending")
                        expect(p.locator('[data-quest=e2e-a] input:checked')).to_have_count(2)
                        expect(other.locator('[data-quest=e2e-a] input:checked')).to_have_count(2)
                        other.close()
                        p.reload();expect(p.locator('[data-quest=e2e-a] input:checked')).to_have_count(2)
                    run_case('backup-restore',backup_restore)
                    run_case('restore-failure',restore_failure)
                    run_case('storage-tabs',storage_tabs)
                    def discovery_and_restart(p,c,shot):
                        fixture(p);key='wynnwiki:discovery:found:v1'
                        p.evaluate("(k)=>localStorage.setItem(k,'[\"hidden\"]')",key);p.reload()
                        r=p.locator('#c06-discovery-table');r.locator('input[type=checkbox]').check()
                        expect(r).to_contain_text('1 / 1')
                        expect(p.locator('#c06-hub').get_by_role('checkbox',name='架空発見 を達成済みにする')).to_be_checked()
                        p.once('dialog',lambda d:d.accept());r.get_by_role('button',name='発見済みチェックをリセット').click()
                        expect(r).to_contain_text('0 / 1')
                        assert p.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",key)==['hidden']
                        p.evaluate("(k)=>localStorage.setItem(k,'{bad')",key);p.reload()
                        r.locator('input[type=checkbox]').check();expect(r).to_contain_text('保存不可')
                        assert p.evaluate("(k)=>localStorage.getItem(k)",key)=='{bad'
                        # Close and reopen a real persistent browser profile, not a saved-state simulation.
                        with tempfile.TemporaryDirectory(prefix='wynn-restart-') as profile:
                            for i in range(2):
                                pc=getattr(pw,args.browser).launch_persistent_context(profile,headless=True,service_workers='block')
                                try:
                                    pc.route('**/*',lambda route:route.continue_() if urlsplit(route.request.url).netloc==urlsplit(origin).netloc else route.abort())
                                    pp=pc.pages[0] if pc.pages else pc.new_page();assert pp.goto(base+'e2e-fixture/',wait_until='domcontentloaded').status==200
                                    item=pp.locator('[data-quest=e2e-a] input').first
                                    if i==0:
                                        item.check();expect(pp.locator('[data-quest=e2e-a] [role=status]')).to_contain_text('1 / 2')
                                    else:
                                        expect(item).to_be_checked();expect(pp.locator('[data-quest=e2e-a] [role=status]')).to_contain_text('1 / 2')
                                finally:pc.close()
                        r.scroll_into_view_if_needed();shot('discovery')
                    run_case('discovery-and-restart',discovery_and_restart)
                    def copy_verified(p,c,shot):
                        fixture(p);r=p.locator('#c07-coords');cmd=p.locator('#c07-commands');m=p.locator('#c07-map')
                        expect(r.locator('button')).to_have_count(2)
                        expect(cmd.locator('td:first-child code.guild-command + button')).to_have_count(1)
                        if args.browser!='chromium':
                            p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:null})")
                            r.locator('button').first.click();expect(r).to_contain_text('コピーできません');return
                        c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
                        def check(btn,scope,expected):
                            btn.click();expect(btn.locator('xpath=following-sibling::span[1]')).to_contain_text('コピーしました')
                            assert p.evaluate('navigator.clipboard.readText()')==expected
                        check(r.get_by_role('button',name='座標 0 0 0 をコピー'),r,'0 0 0')
                        check(r.get_by_role('button',name='座標 -30000000 0 30000000 をコピー'),r,'-30000000 0 30000000')
                        check(cmd.locator('#c07-command button'),cmd,'/fixture  <arg> 日本語')
                        m.get_by_role('button',name='架空座標地点',exact=True).click()
                        check(m.get_by_role('button',name='X Y Z をコピー'),m,'-15 0 27')
                        for name in ['架空Y欠落地点','架空未確認地点']:
                            m.get_by_role('button',name=name,exact=True).click();expect(m.get_by_role('button',name='X Y Z をコピー')).to_have_count(0)
                        # Revalidate live text before copying; stale invalid text must not write.
                        p.locator('#c07-zero').evaluate("(e)=>e.textContent='未確認'")
                        r.get_by_role('button',name='座標 0 0 0 をコピー').click();expect(r).to_contain_text('コピーしていません')
                        assert p.evaluate('navigator.clipboard.readText()')=='-15 0 27'
                        p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new DOMException('denied','NotAllowedError')}}})")
                        cmd.locator('#c07-command button').click();expect(cmd).to_contain_text('コピーできません')
                        m.get_by_role('button',name='架空座標地点',exact=True).click();m.get_by_role('button',name='X Y Z をコピー').click();expect(m).to_contain_text('コピーできません')
                        p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:null})")
                        r.locator('button').last.click();expect(r).to_contain_text('コピーできません')
                        cmd.scroll_into_view_if_needed();shot('permission')
                    def copy_mobile(p,c,shot):
                        fixture(p);r=p.locator('#c07-coords');cmd=p.locator('#c07-commands')
                        c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin) if args.browser=='chromium' else None
                        # Touch interaction uses actual clipboard on Chromium; other engines check denial.
                        if args.browser!='chromium':p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:null})")
                        btn=r.get_by_role('button',name='座標 0 0 0 をコピー')
                        btn.tap();expect(r).to_contain_text('コピーしました' if args.browser=='chromium' else 'コピーできません')
                        if args.browser=='chromium':assert p.evaluate('navigator.clipboard.readText()')=='0 0 0'
                        assert btn.evaluate('(e)=>e.getBoundingClientRect().height>=44')
                        cmd.locator('#c07-command button').tap();expect(cmd).to_contain_text('コピーしました' if args.browser=='chromium' else 'コピーできません')
                        if args.browser=='chromium':assert p.evaluate('navigator.clipboard.readText()')=='/fixture  <arg> 日本語'
                        cmd.scroll_into_view_if_needed();shot('touch')
                    run_case('copy-verified',copy_verified)
                    run_case('copy-mobile',copy_mobile,True)
                    def media_desktop(p,c,shot):
                        fixture(p)
                        hint=p.locator('#c08-hint');answer=p.locator('#c08-answer')
                        expect(hint).not_to_have_attribute('open','');expect(answer).not_to_have_attribute('open','')
                        hint.locator('summary').focus();p.keyboard.press('Enter')
                        expect(hint).to_have_attribute('open','');expect(answer).not_to_have_attribute('open','')
                        p.wait_for_function("JSON.parse(localStorage.getItem('wynnwiki:spoilers:'+location.pathname)||'{}')['c08-hint']===true")
                        p.reload();expect(hint).to_have_attribute('open','');expect(answer).not_to_have_attribute('open','')
                        p.get_by_role('button',name='ネタバレをすべて表示').click();expect(answer).to_have_attribute('open','')
                        p.get_by_role('button',name='ネタバレをすべて隠す').click();expect(hint).not_to_have_attribute('open','');expect(answer).not_to_have_attribute('open','')
                        link=p.get_by_role('link',name='架空攻略画像を拡大表示');link.focus();p.keyboard.press('Enter')
                        d=p.get_by_role('dialog',name='攻略画像の拡大表示');expect(d).to_be_visible()
                        plus=d.get_by_role('button',name='拡大',exact=True);expect(plus).to_be_enabled()
                        plus.click();expect(d.locator('.quest-image-scale')).to_have_text('150%')
                        p.keyboard.press('+');expect(d.locator('.quest-image-scale')).to_have_text('200%')
                        d.get_by_role('button',name='縮小',exact=True).click();expect(d.locator('.quest-image-scale')).to_have_text('150%')
                        d.get_by_role('button',name='倍率リセット').click();expect(d.locator('.quest-image-scale')).to_have_text('100%')
                        shot('zoom');p.keyboard.press('Escape');expect(d).to_have_count(0);expect(link).to_be_focused()
                        p.locator('#c08-broken a').click();expect(d).to_contain_text('元画像を読み込めません');expect(d.get_by_role('button',name='拡大',exact=True)).to_be_disabled()
                        d.get_by_role('button',name='閉じる').click();expect(d).to_have_count(0)
                        expect(p.locator('#c08-missing-alt .quest-image-note')).to_contain_text('代替テキスト未設定')
                        p.evaluate("localStorage.setItem('wynnwiki:spoilers:'+location.pathname,'{bad')")
                        p.reload();expect(hint).not_to_have_attribute('open','')
                        p.get_by_role('button',name='ネタバレをすべて表示').click();expect(answer).to_have_attribute('open','')
                        expect(p.locator('.quest-spoiler-controls [role=status]')).to_contain_text('保存できません')
                        assert p.evaluate("localStorage.getItem('wynnwiki:spoilers:'+location.pathname)")=='{bad'
                    def media_mobile(p,c,shot):
                        fixture(p)
                        link=p.get_by_role('link',name='架空攻略画像を拡大表示');link.tap()
                        d=p.get_by_role('dialog',name='攻略画像の拡大表示');expect(d).to_be_visible()
                        plus=d.get_by_role('button',name='拡大',exact=True);expect(plus).to_be_enabled()
                        assert plus.evaluate('(e)=>e.getBoundingClientRect().height>=44')
                        for _ in range(6):plus.tap()
                        expect(d.locator('.quest-image-scale')).to_have_text('400%');expect(plus).to_be_disabled()
                        assert d.evaluate('(e)=>e.getBoundingClientRect().width<=innerWidth')
                        assert d.locator('.quest-image-viewport').evaluate('(e)=>e.scrollWidth>e.clientWidth')
                        shot('mobile-zoom');d.get_by_role('button',name='閉じる').tap();expect(d).to_have_count(0)
                        p.locator('#c08-hint summary').tap();expect(p.locator('#c08-hint')).to_have_attribute('open','')
                        expect(p.locator('#c08-answer')).not_to_have_attribute('open','')
                    run_case('media-desktop',media_desktop)
                    run_case('media-mobile',media_mobile,True)
                    def builder_desktop(p,c,shot):
                        fixture(p)
                        link=p.get_by_text('架空ビルド',exact=True);btn=p.locator('.wynnbuilder-copy');note=p.locator('.wynnbuilder-copy-status').first
                        expect(btn).to_have_count(1)
                        for a in p.locator('#c09-links a').all():
                            expect(a).to_have_attribute('aria-disabled','true')
                            assert a.get_attribute('href') is None
                        expect(p.locator('#c09-links .wynnbuilder-copy')).to_have_count(0)
                        if args.browser=='chromium':
                            c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
                            btn.focus();p.keyboard.press('Enter');expect(note).to_contain_text('コピーしました')
                            assert p.evaluate('navigator.clipboard.readText()')=='https://wynnbuilder.github.io/builder/#C09Synthetic_+-'
                        link.evaluate("(a)=>a.setAttribute('href','https://hppeng-wynn.github.io/builder?v=8#C09Legacy_+-')")
                        if args.browser=='chromium':
                            btn.click();expect(note).to_contain_text('コピーしました')
                            assert p.evaluate('navigator.clipboard.readText()')=='https://hppeng-wynn.github.io/builder?v=8#C09Legacy_+-'
                        p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})")
                        btn.click();expect(note).to_contain_text('コピーできませんでした');expect(btn).to_be_enabled()
                        p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:null})")
                        btn.click();expect(note).to_contain_text('コピーできませんでした')
                        link.evaluate("(a)=>a.setAttribute('href','https://evil.test/builder/#C09')")
                        btn.click();expect(note).to_contain_text('無効');expect(btn).to_be_disabled()
                        assert link.get_attribute('href') is None
                        shot('invalid')
                        p.reload();link=p.get_by_text('架空ビルド',exact=True)
                        link.evaluate("(a)=>a.setAttribute('href','https://evil.test/builder/#C09')")
                        before=p.url;link.click();assert p.url==before
                        expect(link).to_have_attribute('aria-disabled','true')
                    def builder_touch(p,c,shot):
                        fixture(p);btn=p.locator('.wynnbuilder-copy');note=p.locator('.wynnbuilder-copy-status').first
                        if args.browser=='chromium':
                            c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
                        else:p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:null})")
                        for size in [{'width':390,'height':844},{'width':768,'height':1024},{'width':844,'height':390}]:
                            p.set_viewport_size(size);btn.tap()
                            expect(note).to_contain_text('コピーしました' if args.browser=='chromium' else 'コピーできませんでした')
                            assert btn.evaluate('(e)=>e.getBoundingClientRect().height>=44')
                            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                            shot('touch-'+str(size['width']))
                        assert p.locator('#c09-links a[href]').count()==0
                        if args.browser=='chromium':assert p.evaluate('navigator.clipboard.readText()')=='https://wynnbuilder.github.io/builder/#C09Synthetic_+-'
                    run_case('builder-desktop',builder_desktop)
                    run_case('builder-touch',builder_touch,True)
                    def exploration_desktop(p,c,shot):
                        fixture(p);r=p.locator('#c10-hub');svg=r.locator('svg');status=r.locator('.exploration-search-status');summary=r.locator('.exploration-summary')
                        expect(status).to_contain_text('8 件')
                        expect(r.locator('svg g[role=button]')).to_have_count(3)
                        expect(svg.locator('[data-route-segment]')).to_have_count(0)
                        assert 'C10SECRET' not in r.inner_text()
                        assert 'C10SECRET' not in svg.inner_html()
                        assert not r.locator('select option').filter(has_text='C10SECRET').count()
                        expect(summary).to_contain_text('0 / 3')
                        expect(p.locator('#c10-invalid')).to_contain_text('形式・件数')
                        expect(p.locator('#c10-empty')).to_contain_text('登録準備中')
                        q=r.get_by_label('名称・施設・NPC');q.fill('synthetic 別名始点');expect(status).to_contain_text('1 件')
                        expect(svg.locator('g[role=button]')).to_have_count(1)
                        q.fill('');region=r.get_by_label('地域',exact=True);region.select_option('架空南');expect(status).to_contain_text('1 件')
                        region.select_option('');r.get_by_label('種類',exact=True).select_option('架空発見');expect(status).to_contain_text('1 件')
                        r.get_by_label('種類',exact=True).select_option('')
                        lv=r.get_by_label('必要レベル上限');lv.fill('0');expect(status).to_contain_text('1 件')
                        lv.fill('1.5');expect(status).to_contain_text('数値条件')
                        lv.fill('');r.get_by_role('checkbox',name='ネタバレ地点を表示').check()
                        expect(status).to_contain_text('9 件');expect(svg.locator('[data-route-segment]')).to_have_count(2)
                        expect(r.get_by_role('button',name='C10SECRETMARKERXYZ',exact=True)).to_be_visible()
                        r.get_by_role('button',name='C10SECRETMARKERXYZ',exact=True).click()
                        expect(r.locator('.exploration-detail')).to_contain_text('C10SECRETMARKERXYZ')
                        r.get_by_role('checkbox',name='ネタバレ地点を表示').uncheck()
                        assert 'C10SECRET' not in r.inner_text()
                        expect(svg.locator('[data-route-segment]')).to_have_count(0)
                        marker=svg.locator('[data-location-id="c10-a"]');marker.focus();p.keyboard.press('Enter')
                        expect(marker).to_have_attribute('aria-pressed','true');expect(marker).to_be_focused()
                        expect(r.locator('.exploration-detail')).to_contain_text('Y: 0')
                        if args.browser=='chromium':
                            c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
                            r.get_by_role('button',name='X Y Z をコピー').click()
                            assert p.evaluate('navigator.clipboard.readText()')=='-100 0 -100'
                        r.get_by_role('button',name='架空未確認座標',exact=True).click()
                        expect(r.locator('.exploration-detail')).to_contain_text('座標未確認')
                        expect(r.get_by_role('button',name='X Y Z をコピー')).to_have_count(0)
                        r.get_by_role('button',name='架空高さ未確認',exact=True).click()
                        expect(r.locator('.exploration-detail')).to_contain_text('Y: 未確認')
                        expect(r.get_by_role('button',name='X Y Z をコピー')).to_have_count(0)
                        r.get_by_role('button',name='拡大',exact=True).click()
                        expect(r.locator('.exploration-map-state')).to_contain_text('140%')
                        r.get_by_role('button',name='右へ移動').click()
                        r.get_by_role('button',name='表示位置リセット').click()
                        expect(r.locator('.exploration-map-state')).to_contain_text('100%')
                        r.get_by_label('表示',exact=True).select_option('list');expect(svg).not_to_be_visible()
                        r.get_by_label('表示',exact=True).select_option('both');expect(svg).to_be_visible()
                        r.get_by_role('checkbox',name='架空始点 を達成済みにする').check()
                        expect(summary).to_contain_text('1 / 3')
                        p.evaluate("WikiStorage.transact(localStorage,[[WikiStorage.discoveryKey,old=>[...old,'c10-found']]])")
                        expect(r.get_by_role('checkbox',name='架空終点 を達成済みにする')).to_be_checked()
                        expect(summary).to_contain_text('2 / 3')
                        r.get_by_label('探索進捗').select_option('done');expect(status).to_contain_text('2 件')
                        expect(summary).to_contain_text('2 / 3')
                        r.get_by_label('探索進捗').select_option('')
                        expect(r.get_by_role('checkbox',name='重複進捗A を達成済みにする')).to_have_count(0)
                        expect(r.get_by_role('checkbox',name='架空手順参照 を達成済みにする')).to_have_count(0)
                        p.reload();expect(r.get_by_role('checkbox',name='架空始点 を達成済みにする')).to_be_checked()
                        expect(r.get_by_role('checkbox',name='架空終点 を達成済みにする')).to_be_checked()
                        p.evaluate("localStorage.setItem(WikiStorage.manualKey,'{bad')");p.reload()
                        expect(summary).to_contain_text('一部の保存データを読み取れません')
                        assert p.evaluate('localStorage.getItem(WikiStorage.manualKey)')=='{bad'
                        shot('map')
                    def exploration_touch(p,c,shot):
                        fixture(p);r=p.locator('#c10-hub');svg=r.locator('svg')
                        for size in [{'width':390,'height':844},{'width':768,'height':1024},{'width':844,'height':390}]:
                            p.set_viewport_size(size)
                            b=r.get_by_role('button',name='拡大',exact=True);b.tap()
                            assert b.evaluate('(e)=>e.getBoundingClientRect().height>=44')
                            expect(r.locator('.exploration-map-state')).to_contain_text('140%')
                            r.get_by_role('button',name='縮小',exact=True).tap()
                            r.get_by_role('button',name='左へ移動').tap()
                            r.get_by_role('button',name='表示位置リセット').tap()
                            r.get_by_role('button',name='架空始点',exact=True).tap()
                            expect(r.locator('.exploration-detail')).to_contain_text('Y: 0')
                            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                            shot('touch-'+str(size['width']))
                        assert 'C10SECRET' not in r.inner_text()
                    run_case('exploration-desktop',exploration_desktop)
                    run_case('exploration-touch',exploration_touch,True)
                    history_source=(ROOT/'docs/changelog.md').read_text(encoding='utf-8')
                    history_headers=re.findall(r'^## (\d{4}年\d{1,2}月\d{1,2}日) — (ver\.\d+\.\d+\.\d+)$',history_source,re.M)
                    history_total=len(history_headers)
                    history_current=history_headers[0][1]
                    history_today=sum(d=='2026年12月4日' for d,v in history_headers)
                    def changelog_desktop(p,c,shot):
                        assert p.goto(base+'changelog/',wait_until='domcontentloaded').status==200
                        r=p.locator('[data-wiki-changelog]');status=r.get_by_role('status');entries=r.locator('.changelog-entry')
                        expect(status).to_have_text(f'{history_total} / {history_total} 件');expect(entries).to_have_count(history_total)
                        assert entries.first.get_attribute('data-version')==history_current
                        expect(p.get_by_role('heading',name='バージョンの付け方')).to_be_visible()
                        v=r.get_by_label('Wikiバージョン');v.fill('0.10');expect(status).to_have_text(f'1 / {history_total} 件')
                        expect(r.locator('.changelog-entry:not([hidden])')).to_have_count(1)
                        v.fill('0.01');expect(status).to_contain_text('形式')
                        v.fill('');r.get_by_label('制作工程ID').select_option('C-10');expect(status).to_have_text(f'1 / {history_total} 件')
                        q=r.get_by_label('更新内容・キーワード');q.fill('探索 座標');expect(status).to_have_text(f'1 / {history_total} 件')
                        q.fill('not-a-real-history-token');expect(status).to_contain_text('該当なし')
                        reset=r.get_by_role('button',name='検索条件リセット');reset.focus();p.keyboard.press('Enter')
                        expect(status).to_have_text(f'{history_total} / {history_total} 件')
                        r.get_by_label('更新日（開始）').fill('2026-12-04');r.get_by_label('更新日（終了）').fill('2026-12-04')
                        expect(status).to_have_text(f'{history_today} / {history_total} 件')
                        r.get_by_label('更新日（開始）').fill('2026-12-05');expect(status).to_contain_text('日付範囲')
                        reset.click();r.get_by_label('並べ替え').select_option('version-asc')
                        assert entries.first.get_attribute('data-version')=='ver.0.1.0'
                        reset.click();r.get_by_role('button',name='表示中の詳細をすべて閉じる').click()
                        expect(entries.first.locator('details')).not_to_have_attribute('open','')
                        entries.first.locator('summary').focus();p.keyboard.press('Enter');expect(entries.first.locator('details')).to_have_attribute('open','')
                        target=entries.last.locator('h2').get_attribute('id');v.fill(history_current)
                        p.evaluate("(id)=>location.hash=id",target)
                        expect(status).to_have_text(f'{history_total} / {history_total} 件')
                        shot('actual-history')
                        fixture(p);r=p.locator('[data-wiki-changelog]');status=r.get_by_role('status')
                        expect(status).to_have_text('4 / 4 件')
                        expect(r.locator('.changelog-warning')).to_contain_text('3 件')
                        expect(p.get_by_text('架空重複A。',exact=True)).to_be_visible()
                        expect(p.get_by_text('架空異常日付。',exact=True)).to_be_visible()
                        r.get_by_label('更新分類').select_option('機能改善');r.get_by_label('カテゴリー').select_option('共通機能')
                        r.get_by_label('制作工程ID').select_option('C-09')
                        expect(status).to_have_text('1 / 4 件')
                        expect(r.get_by_role('link',name='内部リンク')).to_be_visible()
                        r.get_by_role('button',name='検索条件リセット').click()
                        r.get_by_label('更新分類').select_option('unknown');expect(status).to_have_text('1 / 4 件')
                        r.get_by_role('button',name='検索条件リセット').click()
                        r.get_by_label('公開区分').select_option('release');expect(status).to_have_text('1 / 4 件')
                        r.get_by_role('button',name='検索条件リセット').click()
                        r.get_by_label('バージョン更新区分').select_option('patch');expect(status).to_have_text('1 / 4 件')
                        shot('synthetic')
                    def changelog_touch(p,c,shot):
                        assert p.goto(base+'changelog/',wait_until='domcontentloaded').status==200
                        r=p.locator('[data-wiki-changelog]');status=r.get_by_role('status')
                        for size in [{'width':390,'height':844},{'width':768,'height':1024},{'width':844,'height':390}]:
                            p.set_viewport_size(size)
                            r.get_by_label('Wikiバージョン').fill(history_current);expect(status).to_have_text(f'1 / {history_total} 件')
                            b=r.get_by_role('button',name='表示中の詳細をすべて閉じる');b.tap()
                            assert b.evaluate('(e)=>e.getBoundingClientRect().height>=44')
                            r.locator('.changelog-entry:not([hidden]) summary').tap()
                            expect(r.locator('.changelog-entry:not([hidden]) details')).to_have_attribute('open','')
                            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                            r.get_by_role('button',name='検索条件リセット').tap();expect(status).to_have_text(f'{history_total} / {history_total} 件')
                            shot('touch-'+str(size['width']))
                    run_case('changelog-desktop',changelog_desktop)
                    run_case('changelog-touch',changelog_touch,True)
                    def guide_desktop(p,c,shot):
                        for slug,total in [('basic-systems',16),('early-game',13),('settings',17),('money-making',20),('returning-players',22)]:
                            assert p.goto(base+'guide/'+slug+'/',wait_until='domcontentloaded').status==200
                            r=p.locator('[data-guide-topics]');expect(r.get_by_role('status')).to_have_text(f'{total} / {total} 項目（掲載予定）')
                            q=r.get_by_role('searchbox');q.fill('not-a-real-topic');expect(r.get_by_role('status')).to_contain_text('該当なし')
                            r.get_by_role('button',name='項目検索をリセット').focus();p.keyboard.press('Enter')
                            expect(r.get_by_role('status')).to_have_text(f'{total} / {total} 項目（掲載予定）')
                            if slug=='basic-systems':
                                q.fill('skill points');expect(r.get_by_role('status')).to_have_text('1 / 16 項目（掲載予定）')
                                expect(p.locator('[data-wiki-search-type="translations"]').get_by_role('status')).to_have_text('0 / 0 件（公開済みデータは未登録）')
                            checks=p.locator('.quest-progress');expect(checks.get_by_role('checkbox')).to_have_count(4)
                            expect(checks.get_by_role('status')).to_contain_text('0 / 4')
                            checks.get_by_role('checkbox').first.check()
                            expect(checks.get_by_role('status')).to_contain_text('1 / 4')
                            p.reload();expect(checks.get_by_role('checkbox').first).to_be_checked()
                            if slug=='money-making':
                                expect(p.locator('.profession-money-calculator input')).to_have_count(8)
                        shot('guide')
                    def guide_touch(p,c,shot):
                        assert p.goto(base+'guide/early-game/',wait_until='domcontentloaded').status==200
                        r=p.locator('[data-guide-topics]')
                        for size in [{'width':390,'height':844},{'width':768,'height':1024},{'width':844,'height':390}]:
                            p.set_viewport_size(size);r.get_by_role('searchbox').fill('SP')
                            expect(r.get_by_role('status')).to_have_text('1 / 13 項目（掲載予定）')
                            b=r.get_by_role('button',name='項目検索をリセット');b.tap()
                            expect(r.get_by_role('status')).to_have_text('13 / 13 項目（掲載予定）')
                            assert b.evaluate('(e)=>e.getBoundingClientRect().height>=44')
                            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                            shot('touch-'+str(size['width']))
                    run_case('guide-desktop',guide_desktop)
                    run_case('guide-touch',guide_touch,True)
                    def class_build_desktop(p,c,shot):
                        assert p.goto(base+'classes/',wait_until='domcontentloaded').status==200
                        r=p.locator('[data-class-catalogue="builds"]')
                        expect(r.get_by_role('status')).to_have_text('0 / 0 件（公開済みデータは未登録）')
                        expect(r.get_by_label('育成区分').locator('option')).to_have_count(7)
                        expect(r.get_by_label('用途').locator('option')).to_have_count(19)
                        r.get_by_label('職業',exact=True).select_option('Archer')
                        expect(r.get_by_label('アーキタイプ',exact=True).locator('option')).to_have_count(4)
                        r.get_by_role('button',name='検索条件をリセット').click()
                        expect(r.get_by_label('職業',exact=True)).to_have_value('')
                        expect(p.locator('[data-wiki-compare-type="builds"]').get_by_role('status')).to_have_text('0 件（公開済みデータは未登録）')
                        assert p.goto(base+'classes/archer/boltslinger/',wait_until='domcontentloaded').status==200
                        for kind in ['builds','abilities']:
                            q=p.locator('[data-class-catalogue="'+kind+'"]')
                            expect(q.get_by_role('status')).to_have_text('0 / 0 件（公開済みデータは未登録）')
                            expect(q.get_by_label('職業',exact=True)).to_have_value('Archer')
                            expect(q.get_by_label('アーキタイプ',exact=True)).to_have_value('Boltslinger')
                            expect(q.get_by_label('職業',exact=True)).to_be_disabled()
                        shot('class-page')
                    def class_build_touch(p,c,shot):
                        assert p.goto(base+'classes/warrior/fallen/',wait_until='domcontentloaded').status==200
                        r=p.locator('[data-class-catalogue="builds"]')
                        for size in [{'width':390,'height':844},{'width':768,'height':1024},{'width':844,'height':390}]:
                            p.set_viewport_size(size)
                            r.get_by_label('育成区分').select_option('Lv.1～30')
                            b=r.get_by_role('button',name='検索条件をリセット');b.tap()
                            expect(r.get_by_label('育成区分')).to_have_value('')
                            expect(r.get_by_label('職業',exact=True)).to_have_value('Warrior')
                            assert b.evaluate('(e)=>e.getBoundingClientRect().height>=44')
                            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                            shot('touch-'+str(size['width']))
                    run_case('class-build-desktop',class_build_desktop)
                    run_case('class-build-touch',class_build_touch,True)
                    def leveling_desktop(p,c,shot):
                        assert p.goto(base+'leveling/',wait_until='domcontentloaded').status==200
                        spot=p.locator('[data-leveling-spots]');expect(spot.get_by_role('status')).to_have_text('0 / 0 件（公開済みデータは未登録）')
                        calc=p.locator('[data-leveling-calculator]')
                        for label,value in [('開始累積XP','0'),('目標累積XP','600'),('獲得XP（1人）','600'),('行動時間（分）','10'),('追加時間（分）','0')]:
                            calc.get_by_label('区間1 '+label,exact=True).fill(value)
                        expect(calc.get_by_role('status')).to_contain_text('推定育成時間（分）： 10')
                        calc.get_by_role('button',name='区間を追加').click()
                        for label,value in [('開始累積XP','600'),('目標累積XP','1200'),('獲得XP（1人）','300'),('行動時間（分）','10'),('追加時間（分）','0')]:
                            calc.get_by_label('区間2 '+label,exact=True).fill(value)
                        expect(calc.get_by_role('status')).to_contain_text('推定育成時間（分）： 30')
                        comp=p.locator('[data-leveling-reference-comparison]')
                        comp.get_by_label('共通計測条件',exact=True).fill('synthetic same conditions')
                        comp.get_by_label('共通の残りXP',exact=True).fill('600')
                        for name,xp in [('A','600'),('B','300')]:
                            comp.get_by_label(name+' 計測区分',exact=True).select_option('実測')
                            for label,value in [('獲得XP（1人）',xp),('行動時間（分）','10'),('追加時間（分）','0')]:
                                comp.get_by_label(name+' '+label,exact=True).fill(value)
                        expect(comp.get_by_role('status')).to_contain_text('順位対象外')
                        comp.get_by_label('同等条件を確認',exact=True).check()
                        expect(comp.get_by_role('status')).to_contain_text('参考順位')
                        expect(comp.locator('svg.wiki-signed-bars')).to_have_count(2)
                        comp.get_by_label('B 計測区分',exact=True).select_option('推定')
                        expect(comp.locator('svg.wiki-signed-bars')).to_have_count(0)
                        checks=p.locator('.quest-progress');checks.get_by_role('checkbox').first.check()
                        expect(checks.get_by_role('status')).to_contain_text('1 / 4')
                        p.reload();expect(checks.get_by_role('checkbox').first).to_be_checked()
                        shot('leveling')
                    def leveling_touch(p,c,shot):
                        assert p.goto(base+'leveling/',wait_until='domcontentloaded').status==200
                        calc=p.locator('[data-leveling-calculator]')
                        for size in [{'width':390,'height':844},{'width':768,'height':1024},{'width':844,'height':390}]:
                            p.set_viewport_size(size)
                            b=calc.get_by_role('button',name='計算をリセット');b.tap()
                            expect(calc.get_by_role('status')).to_contain_text('未算出')
                            assert b.evaluate('(e)=>e.getBoundingClientRect().height>=44')
                            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                            shot('touch-'+str(size['width']))
                    run_case('leveling-desktop',leveling_desktop)
                    run_case('leveling-touch',leveling_touch,True)
                    def quest_integrated(p,c,shot):
                        assert p.goto(base+'quests/',wait_until='domcontentloaded').status==200
                        cat=p.locator('.quest-catalogue')
                        expect(cat.get_by_role('status')).to_have_text('2 / 2 件')
                        expect(cat.locator('tbody tr:visible').first.locator('td').first).to_have_text('5')
                        cat.get_by_label('クエスト名',exact=True).fill('架空D04')
                        expect(cat.get_by_role('status')).to_have_text('1 / 2 件')
                        cat.get_by_label('報酬',exact=True).select_option('経験値')
                        expect(cat.get_by_role('status')).to_have_text('1 / 2 件')
                        cat.get_by_label('必要レベル（下限）',exact=True).fill('21')
                        expect(cat.get_by_role('status')).to_have_text('0 / 2 件')
                        cat.get_by_role('button',name='絞り込みを解除').click()
                        cat.get_by_label('並べ替え',exact=True).select_option('priority')
                        expect(cat.locator('tbody tr:visible').first.locator('td').first).to_have_text('20')
                        expect(cat.locator('.quest-important')).to_have_count(1)
                        cat.get_by_role('link',name='Synthetic D04 Quest').click()
                        expect(p.get_by_role('heading',level=1)).to_contain_text('Synthetic D04 Quest')
                        main=p.locator('#d04-main');a=p.locator('#d04-branch-a');b=p.locator('#d04-branch-b')
                        expect(p.locator('#d04-step-start')).not_to_have_attribute('open','')
                        expect(p.locator('.quest-coordinate-copy')).to_have_count(2)
                        main.get_by_role('link',name='Step 1 共通準備').click()
                        expect(p.locator('#d04-step-start')).to_have_attribute('open','')
                        if args.browser=='chromium':
                            c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
                            p.locator('#d04-step-start .quest-coordinate-copy').click()
                            expect(p.locator('#d04-step-start .quest-copy-status')).to_contain_text('コピーしました')
                            assert p.evaluate('navigator.clipboard.readText()')=='-21 0 31'
                        p.locator('#d04-step-start a.quest-image').click()
                        dialog=p.get_by_role('dialog',name='攻略画像の拡大表示',exact=True);expect(dialog).to_be_visible()
                        dialog.get_by_role('button',name='拡大',exact=True).click()
                        expect(dialog.locator('.quest-image-scale')).to_have_text('150%')
                        dialog.get_by_role('button',name='閉じる').click()
                        main.get_by_role('checkbox').first.check();a.get_by_role('checkbox').check()
                        expect(main.get_by_role('status')).to_contain_text('1 / 2')
                        expect(a.get_by_role('status')).to_contain_text('1 / 1')
                        expect(b.get_by_role('status')).to_contain_text('0 / 1')
                        p.locator('#d04-hint summary').click()
                        expect(p.locator('#d04-hint')).to_have_attribute('open','')
                        expect(p.locator('#d04-answer')).not_to_have_attribute('open','')
                        p.wait_for_function("JSON.parse(localStorage.getItem('wynnwiki:spoilers:'+location.pathname)||'{}')['d04-hint']===true")
                        p.reload()
                        expect(main.get_by_role('checkbox').first).to_be_checked()
                        expect(a.get_by_role('checkbox')).to_be_checked()
                        expect(b.get_by_role('checkbox')).not_to_be_checked()
                        expect(p.locator('#d04-hint')).to_have_attribute('open','')
                        p.once('dialog',lambda d:d.accept())
                        a.get_by_role('button',name='攻略進捗をリセット').click()
                        expect(a.get_by_role('status')).to_contain_text('0 / 1')
                        expect(main.get_by_role('status')).to_contain_text('1 / 2')
                        p.get_by_role('button',name='ネタバレをすべて隠す').click()
                        expect(p.locator('details.quest-spoiler[open]')).to_have_count(0)
                        shot('quest-integrated')
                    def quest_integrated_touch(p,c,shot):
                        assert p.goto(base+'quests/d04-test/',wait_until='domcontentloaded').status==200
                        for size in [{'width':390,'height':844},{'width':768,'height':1024},{'width':844,'height':390}]:
                            p.set_viewport_size(size)
                            p.locator('#d04-main').get_by_role('link',name='Step 1 共通準備').tap()
                            expect(p.locator('#d04-step-start')).to_have_attribute('open','')
                            p.locator('#d04-step-start a.quest-image').tap()
                            expect(p.get_by_role('dialog',name='攻略画像の拡大表示',exact=True)).to_be_visible()
                            p.get_by_role('dialog',name='攻略画像の拡大表示',exact=True).get_by_role('button',name='閉じる').tap()
                            p.get_by_role('button',name='ネタバレをすべて隠す').tap()
                            expect(p.locator('details.quest-spoiler[open]')).to_have_count(0)
                            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                            shot('touch-'+str(size['width']))
                    run_case('quest-integrated-desktop',quest_integrated)
                    run_case('quest-integrated-touch',quest_integrated_touch,True)
                    def d05_items(p,c,shot):
                        assert p.goto(base+'items/',wait_until='domcontentloaded').status==200
                        s=p.locator('[data-wiki-search]')
                        expect(s.get_by_role('status')).to_contain_text('6 / 6 件')
                        s.get_by_label('名称・固有ID').fill('Synthetic weapon')
                        expect(s.get_by_role('status')).to_contain_text('6 / 6 件')
                        s.get_by_label('必要／登録レベル下限').fill('20')
                        expect(s.get_by_role('status')).to_contain_text('3 / 6 件')
                        r=p.locator('[data-wiki-compare]')
                        expect(r.get_by_role('status')).to_contain_text('同一条件')
                        r.get_by_role('checkbox').first.check()
                        expect(r.get_by_role('status')).to_contain_text('選択 1/4')
                        a=p.locator('.d05-reroll-calculator')
                        expect(a.get_by_role('status')).to_contain_text('未算出')
                        a.get_by_label('第1回の再鑑定費用（E）').fill('0')
                        a.get_by_role('button',name='再鑑定回を追加').click()
                        expect(a.get_by_role('status')).to_contain_text('未算出')
                        a.get_by_label('第2回の再鑑定費用（E）').fill('15')
                        expect(a.get_by_role('status')).to_contain_text('15 E')
                        a.get_by_role('button',name='最後の回を削除').click()
                        expect(a.get_by_role('status')).to_contain_text('0 E')
                        t=p.locator('.d05-trade-calculator')
                        for field,value in zip(['売却個数','購入単価（E）','売却単価（E）','手数料合計（E）','追加費用合計（E）'],['2','10','20','3','2']):
                            t.get_by_label(field,exact=True).fill(value)
                        expect(t.get_by_role('status')).to_contain_text('参考純利益：15 E')
                        t.get_by_label('売却単価（E）').fill('0')
                        expect(t.get_by_role('status')).to_contain_text('参考純利益：-25 E')
                        t.get_by_label('手数料合計（E）').fill('')
                        expect(t.get_by_role('status')).to_contain_text('未算出')
                        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                        shot('d05-items')
                    run_case('d05-items-desktop',d05_items)
                    run_case('d05-items-mobile',d05_items,True)
                    browser.close()
            finally:
                server.shutdown();server.server_close();worker.join(timeout=5)
    except Exception:
        report['setupError']=traceback.format_exc();print(report['setupError'],flush=True)
    finally:
        report['sourceUnchanged']=baseline==digest_tree();report['finishedAt']=now()
        report['summary']={'passed':sum(c['status']=='pass' for c in report['cases']),'failed':sum(c['status']=='fail' for c in report['cases']),'total':len(report['cases'])}
        (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print(json.dumps(report['summary']),flush=True)
        print('browser:',report.get('browserVersion'),'source unchanged:',report['sourceUnchanged'],'screenshots:',sum(len(c['screenshots']) for c in report['cases']),flush=True)
    return 0 if report['summary']=={'passed':41,'failed':0,'total':41} and report['sourceUnchanged'] and not report.get('setupError') else 1
if __name__=='__main__':sys.exit(main())
