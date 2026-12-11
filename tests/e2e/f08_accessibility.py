"""F-08 local engine/viewport checks. No physical-device or WCAG certification claims."""
import argparse,json,subprocess,sys,tempfile,threading,time
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from prepare_site import ROOT,prepare,digest_tree
PAGES=['','guide/','classes/','leveling/','quests/','items/','endgame/','professions/','exploration/','guilds/','changelog/']
SIZES=[('desktop',1440,900,False),('tablet',768,1024,True),('phone',390,844,True),('landscape',844,390,True),('narrow',320,700,True)]
ENGINES=['chromium','firefox','webkit']
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store');super().end_headers()
METRICS=r"""() => {
 const article=document.querySelector('article.md-content__inner');
 if(!article)return {missingArticle:true};
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility==='visible';
 const name=e=>Boolean(e.getAttribute('aria-label')?.trim()||e.getAttribute('aria-labelledby')?.trim()||e.labels?.length||e.textContent.trim()||e.getAttribute('title')?.trim());
 const controls=[...article.querySelectorAll('input:not([type=hidden]),select,textarea,button')].filter(visible);
 const rgb=s=>{const a=s.match(/[\d.]+/g)?.map(Number);return a&&a.length>=3?a:null};
 const mix=(f,b)=>f.slice(0,3).map((v,i)=>v*(f[3]??1)+b[i]*(1-(f[3]??1)));
 const lum=c=>c.map(v=>{v=v/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
 function ratio(e){
   let chain=[];for(let x=e;x;x=x.parentElement)chain.unshift(x);
   let bg=[255,255,255];for(const x of chain){const s=getComputedStyle(x);if(s.backgroundImage!=='none')return null;const b=rgb(s.backgroundColor);if(!b)return null;bg=mix(b,bg);}
   const c=rgb(getComputedStyle(e).color);if(!c)return null;const a=lum(mix(c,bg)),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 }
 const paragraphs=[...article.querySelectorAll('p')].filter(e=>visible(e)&&e.textContent.trim()).slice(0,12);
 const ratios=paragraphs.map(ratio).filter(v=>v!==null);
 return {h1:article.querySelectorAll('h1').length,lang:document.documentElement.lang,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),controls:controls.length,unnamedControls:controls.filter(e=>!name(e)).length,imagesWithoutAlt:[...article.querySelectorAll('img')].filter(e=>!e.hasAttribute('alt')).length,tables:article.querySelectorAll('table').length,unnamedGraphics:[...article.querySelectorAll('svg[role=img]')].filter(e=>!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')&&!e.querySelector('title')).length,contrastSamples:ratios.length,lowContrast:ratios.filter(v=>v<4.5).length,minContrast:ratios.length?Math.round(Math.min(...ratios)*100)/100:null,smallText:paragraphs.filter(e=>parseFloat(getComputedStyle(e).fontSize)<12).length,loadMs:Math.round(performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd||0)};
}"""
def classify(m):
    blocked=[];review=[]
    if m.get('missingArticle'):return ['ARTICLE_MISSING'],[]
    if m['h1']!=1:blocked.append('HEADING')
    if not m['lang'].lower().startswith('ja'):blocked.append('LANGUAGE')
    if m['overflow']>2:blocked.append('PAGE_OVERFLOW')
    for key,code in [('unnamedControls','CONTROL_NAME_REVIEW'),('imagesWithoutAlt','IMAGE_ALT_REVIEW'),('unnamedGraphics','GRAPHIC_NAME_REVIEW'),('lowContrast','CONTRAST_REVIEW'),('smallText','SMALL_TEXT_REVIEW')]:
        if m[key]:review.append(code)
    if not m['contrastSamples']:review.append('CONTRAST_NOT_SAMPLED')
    return blocked,review
def error_category(exc):
    # Emit only allowlisted diagnostic categories, never raw browser error text or URLs.
    if isinstance(exc,AssertionError):return 'ASSERTION'
    msg=str(exc).lower()
    if 'timeout' in msg or type(exc).__name__=='TimeoutError':return 'TIMEOUT'
    if 'target closed' in msg or 'has been closed' in msg or 'page crashed' in msg:return 'TARGET_CLOSED'
    if 'cancelled' in msg or 'canceled' in msg or 'interrupted' in msg or 'err_aborted' in msg:return 'NAVIGATION_INTERRUPTED'
    if 'connection reset' in msg or 'connection refused' in msg or 'broken pipe' in msg or 'err_connection' in msg:return 'CONNECTION'
    if 'nsurlerrordomain' in msg:return 'WEBKIT_NETWORK'
    return 'OTHER'
def selftest():
    assert error_category(AssertionError())=='ASSERTION'
    assert error_category(RuntimeError('Navigation interrupted'))=='NAVIGATION_INTERRUPTED'
    assert error_category(RuntimeError('Connection reset'))=='CONNECTION'
    assert error_category(RuntimeError('unknown private text'))=='OTHER'
    m=dict(h1=1,lang='ja',overflow=0,unnamedControls=0,imagesWithoutAlt=0,unnamedGraphics=0,lowContrast=0,smallText=0,contrastSamples=1)
    assert classify(m)==([],[])
    assert classify(dict(m,overflow=20))[0]==['PAGE_OVERFLOW']
    assert classify(dict(m,lang='en',h1=0))[0]==['HEADING','LANGUAGE']
    assert classify(dict(m,lowContrast=1,unnamedControls=1))[1]==['CONTROL_NAME_REVIEW','CONTRAST_REVIEW']
    assert classify({'missingArticle':True})==(['ARTICLE_MISSING'],[])
def switch_theme(p,scheme):
    if p.locator('body').get_attribute('data-md-color-scheme')!=scheme:
        p.locator('label[for^="__palette_"]:visible').first.click()
    expect(p.locator('body')).to_have_attribute('data-md-color-scheme',scheme)
def run(site,out):
    selftest();baseline=digest_tree();report=dict(schemaVersion=1,scope='Ubuntu browser engines, emulated viewports; no physical device or screen reader',commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),engines={},cases=[],interactions=[],externalNetwork='blocked',sourceUnchanged=False)
    with tempfile.TemporaryDirectory(prefix='wiki-f08-') as td:
        tmp=Path(td);fixture,_=prepare(tmp);webroot=tmp/'http';webroot.mkdir()
        (webroot/'WynnCraft-Wiki-JP').symlink_to(site,target_is_directory=True)
        (webroot/'fixture').symlink_to(fixture,target_is_directory=True)
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(webroot)))
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        origin=f'http://127.0.0.1:{server.server_port}';base=origin+'/WynnCraft-Wiki-JP/'
        try:
            with sync_playwright() as pw:
                for engine in ENGINES:
                    browser=getattr(pw,engine).launch(headless=True);report['engines'][engine]=browser.version
                    for device,w,h,touch in SIZES:
                        c=browser.new_context(viewport={'width':w,'height':h},has_touch=touch,locale='ja-JP',service_workers='block')
                        c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
                        for scheme in ('default','slate'):
                            for path in PAGES:
                                # Independent page per display case; keep viewport context and theme storage.
                                # Do not retry or discard a failed case.
                                case=dict(engine=engine,device=device,width=w,height=h,theme=scheme,page=path or '/',independentPage=True)
                                p=None
                                try:
                                    case['stage']='page_create'
                                    p=c.new_page();p.set_default_timeout(8000)
                                    case['stage']='navigation'
                                    res=p.goto(base+path,wait_until='load',timeout=15000)
                                    case['httpStatus']=res.status if res else None
                                    assert res and res.status==200
                                    case['stage']='theme'
                                    switch_theme(p,scheme)
                                    case['stage']='fonts'
                                    p.evaluate('document.fonts.ready')
                                    case['stage']='metrics'
                                    m=p.evaluate(METRICS);blocked,review=classify(m)
                                    case.update(metrics=m,blocked=blocked,review=review)
                                    if path=='' and device in ('desktop','phone'):
                                        case['stage']='screenshot'
                                        p.screenshot(path=str(out/f'{engine}-{device}-{scheme}.png'),timeout=10000)
                                    case['stage']='complete'
                                except Exception as exc:
                                    case.update(blocked=['PAGE_CHECK_FAILED'],review=[],errorType=type(exc).__name__,errorCategory=error_category(exc))
                                finally:
                                    if p is not None:
                                        try:p.close()
                                        except Exception as exc:
                                            case.setdefault('blocked',[]).append('PAGE_CLOSE_FAILED')
                                            case['closeErrorCategory']=error_category(exc)
                                report['cases'].append(case)
                        c.close()
                    # Real keyboard activation and browser accessibility snapshot on the synthetic site.
                    for scheme in ('default','slate'):
                        # Separate theme scenarios: spoiler and other localStorage state
                        # must not survive from the preceding scenario.
                        c=browser.new_context(viewport={'width':1440,'height':900},locale='ja-JP',service_workers='block')
                        c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
                        p=c.new_page();p.set_default_timeout(8000)
                        interaction=dict(engine=engine,theme=scheme,blocked=[],stage='open_search',independentContext=True)
                        try:
                            assert p.goto(origin+'/fixture/',wait_until='load').status==200;switch_theme(p,scheme)
                            root=p.locator('[data-wiki-search]').first
                            expect(root.get_by_role('status')).to_contain_text('8 / 8')
                            interaction['stage']='keyboard_search'
                            q=root.get_by_role('searchbox',name='名称・固有ID');q.focus();expect(q).to_be_focused()
                            q.fill('Synthetic weapon');expect(root.get_by_role('status')).to_contain_text('6 / 8')
                            reset=root.get_by_role('button',name='検索条件をリセット');reset.focus();p.keyboard.press('Enter');expect(q).to_have_value('')
                            interaction['stage']='invalid_range'
                            lo=root.get_by_label('必要／登録レベル下限');hi=root.get_by_label('必要／登録レベル上限');lo.fill('20');hi.fill('1')
                            expect(root.get_by_role('status')).to_contain_text('範囲')
                            reset.focus();p.keyboard.press('Enter');expect(root.get_by_role('status')).to_contain_text('8 / 8')
                            interaction['stage']='tab_focus_and_aria'
                            # Tab from the first field to the next accessible field.
                            q.focus();p.keyboard.press('Tab');expect(lo).to_be_focused()
                            assert lo.evaluate("(e)=>{const s=getComputedStyle(e);return (s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0)||s.boxShadow!=='none'}")
                            snapshot=root.aria_snapshot();assert '名称・固有ID' in snapshot and 'status' in snapshot
                            interaction['stage']='chart_and_table'
                            assert p.goto(origin+'/fixture/e2e-fixture/',wait_until='load').status==200;switch_theme(p,scheme)
                            chart=p.locator('.build-radar').first.locator('svg');expect(chart).to_have_count(1)
                            assert chart.evaluate("(e)=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0")
                            assert p.locator('.build-radar').first.locator('table').count()==1
                            interaction['stage']='spoiler_initial_and_keyboard'
                            block=p.locator('#c08-hint');hint=block.locator('summary')
                            expect(block).not_to_have_attribute('open','')
                            hint.focus();p.keyboard.press('Enter');expect(block).to_have_attribute('open','')
                            # Explicitly verify C-08 persistence and reverse keyboard action.
                            interaction['stage']='spoiler_persistence'
                            p.wait_for_function("JSON.parse(localStorage.getItem('wynnwiki:spoilers:'+location.pathname)||'{}')['c08-hint']===true")
                            p.reload(wait_until='load');expect(block).to_have_attribute('open','')
                            hint.focus();p.keyboard.press('Enter');expect(block).not_to_have_attribute('open','')
                            p.wait_for_function("JSON.parse(localStorage.getItem('wynnwiki:spoilers:'+location.pathname)||'{}')['c08-hint']===false")
                            interaction['stage']='text_scale'
                            # Emulated larger root text, not real browser zoom.
                            p.evaluate("document.documentElement.style.fontSize='150%'")
                            interaction['textScale150Overflow']=p.evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)')
                            if interaction['textScale150Overflow']>2:interaction['review']=['TEXT_SCALE_OVERFLOW_REVIEW']
                            interaction['stage']='complete'
                        except Exception as exc:
                            interaction['blocked']=['INTERACTION_FAILED']
                            interaction['errorType']=type(exc).__name__
                        finally:
                            c.close()
                        report['interactions'].append(interaction)
                    browser.close()
        finally:server.shutdown();server.server_close();thread.join(timeout=5)
    report['sourceUnchanged']=baseline==digest_tree()
    report['summary']=dict(cases=len(report['cases']),interactions=len(report['interactions']),blocked=sum(bool(x['blocked']) for x in report['cases']+report['interactions']),reviewCases=sum(bool(x.get('review')) for x in report['cases']+report['interactions']))
    (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    metrics=[c['metrics'] for c in report['cases'] if 'metrics' in c]
    report['metricTotals']={k:sum(m.get(k,0) for m in metrics) for k in ('controls','unnamedControls','imagesWithoutAlt','tables','unnamedGraphics','contrastSamples','lowContrast','smallText')}
    report['metricTotals']['maxOverflow']=max((m.get('overflow',0) for m in metrics),default=None)
    report['metricTotals']['minContrast']=min((m['minContrast'] for m in metrics if m.get('minContrast') is not None),default=None)
    # Store only fixed scenario codes and numeric measurements, not page contents.
    (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('F08 '+json.dumps(dict(summary=report['summary'],metricTotals=report['metricTotals'],engines=report['engines'],sourceUnchanged=report['sourceUnchanged'],blockedCases=[{k:v for k,v in x.items() if k in ('engine','device','theme','page','blocked','stage','errorType','errorCategory','closeErrorCategory','httpStatus','independentPage')} for x in report['cases']+report['interactions'] if x['blocked']]),ensure_ascii=False),flush=True)
    return 0 if report['summary']['cases']==330 and report['summary']['interactions']==6 and not report['summary']['blocked'] and report['sourceUnchanged'] else 1
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--site',type=Path,required=True);a.add_argument('--output',type=Path,required=True);args=a.parse_args()
    out=args.output.resolve();assert ROOT not in out.parents and out!=ROOT;out.mkdir(mode=0o700,exist_ok=False)
    sys.exit(run(args.site.resolve(),out))
