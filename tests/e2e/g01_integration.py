"""G-01 local cross-feature lifecycle. All candidate approval evidence is synthetic."""
import argparse,copy,hashlib,importlib.util,json,os,shutil,subprocess,sys,tempfile,threading
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tests/data'))
import test_publication as P
import test_ingestion as T
import test_article_drafts as A
import test_database_update_candidates as E
import test_update_impact as U
from isolated_fixture import clean_copy
def module(name,path):
    spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
B=module('backup',ROOT/'scripts/data/backup.py')
G=module('gate',ROOT/'scripts/data/ci-gate.py')
CHECKS=[]
def check(name,ok):
    if not ok:raise AssertionError(name)
    CHECKS.append(name);print('PASS G01 '+name,flush=True)
def cli(repo,args,payload=None,ok=True):
    p=subprocess.run(args,cwd=repo,input=None if payload is None else json.dumps(payload),text=True,capture_output=True,timeout=240,env={**os.environ,'WIKI_PYTHON':sys.executable})
    if (p.returncode==0)!=ok:raise AssertionError('CLI_STATUS '+str(args[0:2]))
    return json.loads(p.stdout)
def git(repo,*args):
    p=subprocess.run(['git','-c','user.name=Fixture','-c','user.email=fixture@example.invalid',*args],cwd=repo,timeout=60,capture_output=True)
    if p.returncode:raise AssertionError('LOCAL_GIT')
def datasets(repo):
    return [P.read(repo/'data/datasets'/f'{k}.json') for k in T.TYPES]
def write_ds(repo,ds):
    for d in ds:P.write(repo/'data/datasets'/f"{d['datasetType']}.json",d)
def get(ds,k):return next(d for d in ds if d['datasetType']==k)
def digest(b):return hashlib.sha256(b).hexdigest()
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
def browser(site,ids):
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(site)))
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    base=f'http://127.0.0.1:{server.server_port}/'
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(headless=True)
            for w,h in [(1440,900),(390,844)]:
                c=b.new_context(viewport=dict(width=w,height=h),has_touch=w==390,service_workers='block',locale='ja-JP')
                c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
                p=c.new_page();p.set_default_timeout(10000)
                assert p.goto(base,wait_until='load').status==200
                s=p.locator('[data-wiki-search]').first;expect(s.get_by_role('status')).to_have_text('41 / 41 件')
                q=s.get_by_label('名称・固有ID')
                for term in (ids['weapons'],'架空G01武器','G01SYNTH weapon zero'):
                    q.fill(term);expect(s.get_by_role('status')).to_have_text('1 / 41 件')
                q.fill('G01SYNTH weapon zero');link=s.locator('tbody a').first;link.click()
                expect(p.get_by_role('heading',level=1)).to_contain_text('G01SYNTH weapon zero')
                assert p.goto(base,wait_until='load').status==200
                comp=p.locator('[data-wiki-compare]').first;expect(comp.get_by_role('status')).to_contain_text('同一条件')
                comp.get_by_label('データ種別').select_option('weapons')
                expect(comp.get_by_role('checkbox')).to_have_count(2)
                comp.get_by_role('checkbox').nth(0).check();comp.get_by_role('checkbox').nth(1).check()
                expect(comp.get_by_role('status')).to_contain_text('選択 2/4')
                expect(comp.locator('table')).to_have_count(1)
                for category in ('guide','classes','leveling','quests','items','endgame','professions','exploration','guilds'):
                    assert p.goto(base+category+'/',wait_until='load').status==200
                    expect(p.get_by_role('heading',level=1)).to_be_visible()
                    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
                assert p.goto(base+'leveling/',wait_until='load').status==200
                calc=p.locator('[data-leveling-calculator]')
                for label,value in [('開始累積XP','0'),('目標累積XP','600'),('獲得XP（1人）','600'),('行動時間（分）','10'),('追加時間（分）','0')]:
                    calc.get_by_label('区間1 '+label,exact=True).fill(value)
                expect(calc.get_by_role('status')).to_contain_text('推定育成時間（分）： 10')
                calc.get_by_label('区間1 行動時間（分）',exact=True).fill('0')
                expect(calc.get_by_role('status')).to_contain_text('未算出')
                graph=p.locator('[data-leveling-reference-comparison]')
                graph.get_by_label('共通計測条件',exact=True).fill('G01SYNTH same conditions')
                graph.get_by_label('共通の残りXP',exact=True).fill('600')
                for name,xp in [('A','600'),('B','300')]:
                    graph.get_by_label(name+' 計測区分',exact=True).select_option('実測')
                    for label,value in [('獲得XP（1人）',xp),('行動時間（分）','10'),('追加時間（分）','0')]:
                        graph.get_by_label(name+' '+label,exact=True).fill(value)
                graph.get_by_label('同等条件を確認',exact=True).check()
                expect(graph.locator('svg.wiki-signed-bars')).to_have_count(2)
                graph.get_by_label('B 計測区分',exact=True).select_option('推定')
                expect(graph.locator('svg.wiki-signed-bars')).to_have_count(0)
                progress=p.locator('.quest-progress').first
                checkbox=progress.get_by_role('checkbox').first
                key=progress.evaluate("(r)=>WikiChecklist.key(location.pathname,r.dataset.quest,r.dataset.revision)")
                step=checkbox.evaluate("(e)=>e.closest('li').dataset.step")
                assert key and step
                expect(progress.get_by_role('status')).to_contain_text('0 /')
                checkbox.check()
                expect(progress.get_by_role('status')).to_contain_text('1 /')
                p.wait_for_function("([k,s])=>JSON.parse(localStorage.getItem(k)||'[]').includes(s)",arg=[key,step],timeout=10000)
                expect(progress.locator('.quest-progress-note').first).to_contain_text('このブラウザに保存されます')
                p.reload(wait_until='load')
                expect(checkbox).to_be_checked()
                expect(progress.get_by_role('status')).to_contain_text('1 /')
                assert p.evaluate("([k,s])=>JSON.parse(localStorage.getItem(k)||'[]').includes(s)",[key,step])
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
                c.close()
                check('browser_'+str(w)+'_nine_categories_search_compare_calculation_chart_storage',True)
            b.close()
    finally:server.shutdown();server.server_close();thread.join(timeout=5)
def main(clean_site):
    source,version,commit,_=B.collect(ROOT)
    with tempfile.TemporaryDirectory(prefix='wiki-g01-') as td:
        tmp=Path(td);repo=clean_copy(ROOT,tmp/'repo');vault=tmp/'vault';vault.mkdir()
        for n,b in source.items():
            p=repo/n
            if not p.exists():p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
        empty=datasets(repo)
        check('all_40_clean_baseline',len(empty)==40 and all(not d['records'] for d in empty))
        git(repo,'init');git(repo,'add','-A');git(repo,'commit','-m','fixture baseline')
        full=B.create(repo,vault);fullpath=vault/full['filename']
        check('independent_baseline_zip',B.read_archive(fullpath,full['archiveSha256'])[0]['wikiVersion']==version)
        raw=[T.record(k,i+1) for i,k in enumerate(T.TYPES)]
        ids={r['datasetType']:r['id'] for r in raw}
        weapon=next(r for r in raw if r['datasetType']=='weapons')
        weapon['english']='G01SYNTH weapon zero';weapon['fields']=[T.field('requiredLevel',0,'level'),T.field('tradeable',False),T.field('weaponType','Bow'),T.field('classes',[dict(datasetType='classes',id=ids['classes'])])]
        extra=T.record('weapons',99);extra['english']='G01SYNTH weapon ten';extra['fields']=[T.field('requiredLevel',10,'level'),T.field('weaponType','Bow'),T.field('classes',[dict(datasetType='classes',id=ids['classes'])])]
        raw.append(extra)
        batch=T.batch(*raw)
        r=cli(repo,[sys.executable,'scripts/data/ingest-candidates.py'],batch)
        check('E02_41_candidates_40_types_not_approved',r['ok'] and len(r['candidates'])==41 and not r['publicationAllowed'] and all(x['record']['approval']['status']=='unapproved' for x in r['candidates']))
        cand=copy.deepcopy(empty)
        for d in cand:
            d.update(purpose='test_fixture',datasetRevision=1,updatedAt='2026-12-04T09:00:00Z',records=[x['record'] for x in r['candidates'] if x['datasetType']==d['datasetType']])
        check('B04_real_schema_valid',cli(repo,[sys.executable,'scripts/data/validate-structure.py'],cand)['ok'])
        q=cli(repo,['node','scripts/data/quality-audit.mjs','--ingestion'],batch)
        check('F03_unapproved_candidate_hold',q['totals']['hold']>0 and not q['publicationAllowed'])
        draft=cli(repo,['node','scripts/data/article-drafts.mjs'],A.batch([weapon],[A.item(weapon,path='docs/items/g01-candidate.md')]))
        check('E04_draft_zero_false_unapproved',not draft['publicationAllowed'] and not draft['writeAllowed'] and '0 level' in draft['drafts'][0]['body'] and 'いいえ' in draft['drafts'][0]['body'])
        write_ds(repo,cand);sel=tmp/'selection.json';plan=tmp/'plan.json';approval=tmp/'approval.json'
        settings=dict(ids=[x['record']['id'] for x in r['candidates']],bindings={},date='2026-12-06',reason='G01SYNTH isolated approval test',maxFiles=500)
        P.write(sel,settings)
        P.run(repo,'plan',sel,good=False);check('B06_reject_unapproved_test_dataset',not (repo/'docs/assets/data/b06-records.json').exists())
        # Explicitly constructed approved test fixtures, not an approval mechanism.
        # No production approval or acquisition is performed. Same IDs and facts as
        # E02 output; separate fixture metadata makes the B06 stage exercisable.
        approved=copy.deepcopy(empty);fixture=P.read(repo/'tests/data/common.fixture.json')['records'][0]
        for d in approved:
            records=[]
            for x in r['candidates']:
                if x['datasetType']!=d['datasetType']:continue
                draft_record=x['record'];a=copy.deepcopy(fixture)
                a.update(id=draft_record['id'],origin='api',updatedAt='2026-12-06T00:00:00Z',gameVersion=dict(status='known',value='fixture-version'),verificationStatus='verified',lifecycle='current',approval=dict(status='approved',approvedOn='2026-12-06',evidence='G01SYNTH explicitly approved test fixture only'))
                a['names'].update(english=draft_record['names']['english'],japanese='架空G01武器' if a['id']==ids['weapons'] else '架空G01 '+a['id'],japaneseStatus='reference',reading=None,aliases=[])
                a['sources'][0].update(kind='official_site',title='G01SYNTH local fixture',url='https://example.invalid/g01',locator='G01SYNTH_PRIVATE_LOCATOR')
                a['facts']=copy.deepcopy(draft_record['facts'])
                for fact in a['facts'].values():
                    if fact['state']=='known':fact['sourceIds']=['fixture-source'];fact['verifiedOn']='2026-12-03'
                if a['id']==ids['weapons']:a['references']=[dict(datasetType='classes',id=ids['classes'],relation='related')];a['protectedFields']=['names','facts.requiredLevel']
                if d['datasetType']=='quests':a['facts'].update(spoiler=P.fact('boolean',True),steps=P.fact('list',[dict(stepId='1',description='G01SYNTH_SPOILER',spoiler=True)]))
                if d['datasetType']=='translations':a['names'].update(japanese=None,japaneseStatus='untranslated');a['protectedFields']=['names']
                records.append(a)
            d.update(datasetRevision=1,updatedAt='2026-12-06T00:00:00Z',records=records)
        write_ds(repo,approved)
        check('B05_approved_fixture_schema',cli(repo,[sys.executable,'scripts/data/validate-structure.py'],approved)['ok'])
        after=copy.deepcopy(approved);w=get(after,'weapons');protected=next(x for x in w['records'] if x['id']==ids['weapons']);protected['facts']['requiredLevel']['value']=12;protected['revision']=2;w['datasetRevision']=2
        code,update=E.run(approved,after,extra=dict(history=[],impactMeta=U.meta(),articleItems=None),root=repo)
        print('G01 E05 diagnostic '+json.dumps(dict(exitCode=code,counts=update.get('counts'),blockers=update.get('blockers'),impactCounts=(update.get('impact') or {}).get('counts')),ensure_ascii=False),flush=True)
        check('E05_E03_protected_update_hold',code==0 and update['counts']['changed']==1 and 'PROTECTED_CHANGE' in update['blockers'] and not update['writeAllowed'] and not update['publicationAllowed'] and update['reviewStatus']=='hold' and update['impact']['counts']['changed']==1)
        code,stale=E.run(approved,after,root=repo,baseDigest='0'*64)
        check('E05_stale_baseline_rejected',code!=0 and not stale['candidates'] and datasets(repo)==approved)
        p=P.run(repo,'plan',sel);P.write(plan,p);P.write(approval,dict(planDigest='bad',evidence='G01SYNTH only'))
        P.run(repo,'stage',plan,approval,tmp/'bad',good=False)
        check('B06_wrong_confirmation_no_partial_stage',not (tmp/'bad').exists())
        P.write(approval,dict(planDigest=p['planDigest'],evidence='G01SYNTH only'))
        target=repo/'docs/items/index.md';original=target.read_bytes();target.write_bytes(original+b'\nG01SYNTH concurrent edit\n')
        P.run(repo,'stage',plan,approval,tmp/'stale',good=False);target.write_bytes(original)
        check('B06_concurrent_edit_rejected',not (tmp/'stale').exists())
        staged=tmp/'staged';result=P.run(repo,'stage',plan,approval,staged);site=staged/'site'
        projection=P.read(site/'assets/data/b06-records.json');pub=projection['records'];w=next(x for x in pub if x['id']==ids['weapons'])
        check('B06_41_projection_and_related_id',result['strictBuild'] and len(pub)==41 and w['facts']['requiredLevel']['value']==0 and w['facts']['tradeable']['value'] is False and w['references'][0]['id']==ids['classes'])
        check('B06_private_spoiler_not_in_public_projection',all(x not in json.dumps(projection) for x in ('G01SYNTH_PRIVATE_LOCATOR','G01SYNTH_SPOILER')) and 'G01SYNTH_SPOILER' not in (site/'search/search_index.json').read_text())
        browser(site,ids)
        check('F05_clean_site_pass',G.scan(clean_site)>0)
        try:G.scan(site)
        except ValueError:check('F05_synthetic_site_rejected',True)
        else:raise AssertionError('synthetic site passed production gate')
        # Copy verified staged results only into the disposable local fixture.
        shutil.copytree(staged/'docs',repo/'docs',dirs_exist_ok=True);shutil.copy2(staged/'mkdocs.yml',repo/'mkdocs.yml');shutil.copy2(staged/'management/publication-manifest.json',repo/'management/publication-manifest.json')
        git(repo,'add','-A');git(repo,'commit','-m','fixture staged content')
        delta=B.create(repo,vault,base=fullpath,base_expected=full['archiveSha256']);dpath=vault/delta['filename'];current=B.collect(repo)[0]
        view,confirm,_=B.plan(dpath,delta['archiveSha256'],None,fullpath,full['archiveSha256'])
        restored=B.restore(repo,dpath,delta['archiveSha256'],None,confirm,vault,fullpath,full['archiveSha256'])
        out=vault/restored['directory']
        check('F07_delta_restore_verified_all_bytes',view['mode']=='full' and all((out/n).read_bytes()==b for n,b in current.items()) and B.collect(repo)[0]==current)
        check('F07_restored_schema_41_records',cli(out,[sys.executable,'scripts/data/validate-structure.py'],datasets(out))['ok'] and sum(len(d['records']) for d in datasets(out))==41)
        # Validate restored generated site and preserved search JSON, without deployment.
        build=subprocess.run([sys.executable,'-m','mkdocs','build','--strict','--site-dir',str(tmp/'restored-site')],cwd=out,timeout=180,capture_output=True)
        check('F07_restored_strict_build',build.returncode==0 and P.read(tmp/'restored-site/assets/data/b06-records.json')==projection)
        snap=cli(repo,['node','scripts/data/version-candidates.mjs','--snapshot'])
        check('E06_version_snapshot_no_approval',snap['version']==version and not snap['writeAllowed'] and not snap['publicationAllowed'])
        try:B.check_bytes('docs/test.md',('gh'+'p_'+'Z'*36).encode())
        except ValueError:check('F06_credential_pattern_rejected',True)
        else:raise AssertionError('credential accepted')
    check('original_checkout_unchanged',B.collect(ROOT)==(source,version,commit,0))
    print('G01 '+json.dumps(dict(passed=len(CHECKS),checks=CHECKS,datasetTypes=40,fixtureRecords=41,network='browser localhost only',sourceUnchanged=True,publicationApproval=False),ensure_ascii=False),flush=True)
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--site',type=Path,required=True);args=a.parse_args();main(args.site.resolve())
