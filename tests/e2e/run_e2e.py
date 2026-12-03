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
                        b=p.locator('.endgame-efficiency-calculator')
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
                        fixture(p);assert p.locator('.quest-coordinate-copy').count()==1
                        # Permission-granted real Chromium clipboard; no command execution.
                        if args.browser!='chromium':
                            # Other engines do not expose equivalent permissions. Test failure path.
                            p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})")
                            p.locator('.quest-coordinate-copy').click();expect(p.locator('.quest-copy-status')).to_contain_text('コピーできません')
                            return
                        c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
                        p.locator('.quest-coordinate-copy').click();expect(p.locator('.quest-copy-status')).to_contain_text('コピーしました');assert p.evaluate('navigator.clipboard.readText()')=='-12 64 0'
                        p.locator('.wynnbuilder-copy').click();expect(p.locator('.wynnbuilder-copy-status')).to_contain_text('コピーしました');assert p.evaluate('navigator.clipboard.readText()')=='https://example.invalid/builder#synthetic'
                        p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})")
                        p.locator('.quest-coordinate-copy').click();expect(p.locator('.quest-copy-status')).to_contain_text('コピーできません')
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
    return 0 if report['summary']=={'passed':14,'failed':0,'total':14} and report['sourceUnchanged'] and not report.get('setupError') else 1
if __name__=='__main__':sys.exit(main())
