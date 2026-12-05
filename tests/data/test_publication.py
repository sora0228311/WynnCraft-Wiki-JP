"""B-06 integration: real B-05 validator, 40 synthetic records, staged MkDocs only."""
import copy
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[2]
CASES=[]
def read(p):return json.loads(p.read_text(encoding='utf-8'))
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def check(name,ok):
    assert ok,name
    CASES.append(name);print('PASS',name,flush=True)
def run(root,*args,good=True):
    p=subprocess.run(['node',str(root/'scripts/data/wiki-publication.mjs'),*map(str,args)],cwd=root,env={**os.environ,'WIKI_PYTHON':sys.executable},capture_output=True,text=True,encoding='utf-8',timeout=240)
    assert (p.returncode==0)==good,(args,p.returncode,p.stdout[-2000:],p.stderr[-4000:])
    return json.loads(p.stdout) if good else p.stderr
def fact(kind,value=None,unit=None):
    return dict(state='known' if value is not None else 'unknown',valueType=kind,value=value,unit=unit,basis='official' if value is not None else None,sourceIds=['fixture-source'] if value is not None else [],verifiedOn='2026-12-03' if value is not None else None)
def main():
    with tempfile.TemporaryDirectory(prefix='wiki-b06-test-') as td:
        from isolated_fixture import clean_copy
        tmp=Path(td);repo=clean_copy(ROOT,tmp/'repo')
        config=read(repo/'data/publication-routes.json');catalog=read(repo/'data/dataset-types.json')['types']
        ids={t['key']:t['key']+':00000000-0000-4000-8000-'+str(i+1).zfill(12) for i,t in enumerate(catalog)}
        def ref(k):return dict(datasetType=k,id=ids[k])
        sel=tmp/'selection.json';plan=tmp/'plan.json';approval=tmp/'approval.json'
        settings=dict(ids=[],bindings={},date='2026-12-03',reason='synthetic test only',maxFiles=200)
        write(sel,settings)
        empty=run(repo,'plan',sel)
        check('empty 40 datasets: no pages and no modifications',empty['plan']['types']==40 and not empty['plan']['changes'])
        baseline={p.name:p.read_bytes() for p in (ROOT/'data/datasets').glob('*.json')}
        fixture=read(repo/'tests/data/common.fixture.json')['records'][0]
        for k in ids:
            schema=read(repo/f'data/schemas/categories/{k}.schema.json')['allOf'][1]['properties']['records']['items']['properties']['facts']
            r=copy.deepcopy(fixture)
            r.update(id=ids[k],origin='api',approval=dict(status='approved',approvedOn='2026-12-03',evidence='PRIVATE_APPROVAL_TOKEN'))
            r['names'].update(english='Synthetic '+k,japanese='架空'+k,japaneseStatus='reference',reading=None,aliases=['synthetic alias'])
            r['sources'][0].update(kind='official_site',title='Synthetic test only',url='https://example.invalid/b06',locator='PRIVATE_LOCATOR_TOKEN')
            r['facts']={field:fact(schema['properties'][field]['properties']['valueType']['const']) for field in schema['required']}
            if k=='weapons':
                r['facts'].update(requiredLevel=fact('integer',0,'level'),rarity=fact('text','Mythic'),tradeable=fact('boolean',False),damage=fact('object',{'neutral':fact('range',{'min':0,'max':2,'base':1},'damage')}),classes=fact('list',[ref('classes')]),lore=fact('text','<script>alert(1)</script> | [bad](javascript:alert(2))'))
                r['references']=[{**ref('other-items'),'relation':'related'}]
            if k=='mythic-items':r['facts']['item']=fact('reference',ref('weapons'))
            if k=='market-prices':r['facts'].update(item=fact('reference',ref('weapons')),observedAt=fact('text','2026-12-03T00:00:00Z'),priceType=fact('text','listing'))
            if k=='translations':
                r['names'].update(japanese=None,japaneseStatus='untranslated',aliases=[])
                r['facts'].update(category=fact('text','classes'),context=fact('text','synthetic context'))
                r['protectedFields']=['names']
            if k=='quests':r['facts'].update(steps=fact('list',[dict(stepId='1',description='SECRET_B06_SPOILER_TOKEN',coordinate=dict(x=1,y=2,z=3),spoiler=True)]),spoiler=fact('boolean',True))
            if k=='gathering-spots':r['facts']['location']=fact('coordinate',dict(x=0,y=1,z=-2))
            if k=='builds':r['facts']['wynnBuilderUrl']=fact('text','https://wynnbuilder.github.io/builder/#C09Synthetic_+-')
            p=repo/f'data/datasets/{k}.json';d=read(p);d.update(datasetRevision=1,updatedAt='2026-12-03T00:00:00Z',records=[r]);write(p,d)
        settings['ids']=[ids['weapons']];write(sel,settings)
        subset=run(repo,'plan',sel)['plan']
        asset=next(c for c in subset['changes'] if c['path'].endswith('b06-records.json'))
        public= json.loads(asset['content'])['records'][0]
        check('unselected reference withheld without invalid known-null',public['facts']['classes']['state']=='unregistered' and public['facts']['classes']['publicationStatus']=='related_unpublished' and not public['references'])
        check('unselected IDs not leaked into staged public data',ids['classes'] not in asset['content'] and ids['other-items'] not in asset['content'])
        settings['ids']=list(ids.values());settings['bindings']={ids['classes']:'docs/classes/archer/index.md'};write(sel,settings)
        orig=(repo/'docs/classes/archer/index.md').read_bytes();top=(repo/'docs/classes/index.md').read_bytes()
        # C-09: invalid destinations must be refused before generation.
        bp=repo/'data/datasets/builds.json';saved_build=read(bp)
        for bad in ('https://example.invalid/builder/#abc','https://wynnbuilder.github.io/builder/','https://wynnbuilder.github.io.evil.test/builder/#abc','https://wynnbuilder.github.io/builder/?redirect=evil#abc'):
            changed=copy.deepcopy(saved_build);changed['records'][0]['facts']['wynnBuilderUrl']['value']=bad;write(bp,changed)
            check('C-09 refuses '+bad,'Unsafe WynnBuilder URL' in run(repo,'plan',sel,good=False))
        write(bp,saved_build)
        allplan=run(repo,'plan',sel);write(plan,allplan);p=allplan['plan'];changes={c['path']:c for c in p['changes']}
        check('all 40 types produce list and detail paths',p['records']==40 and sum(x.endswith('/index.md') and '/records/' in x for x in changes)==40 and sum('/records/' in x and not x.endswith('/index.md') for x in changes)==39)
        check('existing article preserved byte-for-byte before managed block',changes['docs/classes/archer/index.md']['content'].encode().startswith(orig))
        check('five-class top not modified','docs/classes/index.md' not in changes)
        check('item and quest catalogue blocks added',all('B06 BEGIN catalogue' in changes[f'docs/{k}/index.md']['content'] for k in ['items','quests','professions','exploration','guilds']))
        check('category-specific columns for equipment, experience and prices',all(label in changes[path]['content'] for path,label in [('docs/items/records/weapons/index.md','攻撃速度'),('docs/leveling/records/experience/index.md','累積経験値'),('docs/items/records/market-prices/index.md','listing（出品）')]))
        check('navigation generated in existing categories','B06 BEGIN classes' in changes['mkdocs.yml']['content'] and 'B06 BEGIN quests' in changes['mkdocs.yml']['content'])
        wpath=next(k for k in changes if '/weapons/' in k and not k.endswith('/index.md'));w=changes[wpath]['content']
        check('zero false range and unknown distinct','0 level（' in w and 'いいえ' in w and '0 ～ 2' in w and '未確認' in w)
        check('bilingual reference translation and source displayed','参考訳' in w and 'Synthetic' in w and 'fixture-source' in w and '情報確認日' in w)
        check('HTML/Markdown payload escaped','<script>' not in w and '&#60;script&#62;' in w and '[bad](javascript:' not in w)
        check('related links resolve to selected article','archer/index.md' in w and 'other-items/' in w)
        public=json.loads(changes['docs/assets/data/b06-records.json']['content'])
        check('public data excludes internal approval/locator','PRIVATE_APPROVAL_TOKEN' not in json.dumps(public) and 'PRIVATE_LOCATOR_TOKEN' not in json.dumps(public))
        quest=next(r for r in public['records'] if r['datasetType']=='quests')
        check('spoiler details excluded from machine data',quest['spoilerExcluded'] and not quest['facts'] and 'SECRET_B06_SPOILER_TOKEN' not in json.dumps(public))
        gather=next(r for r in public['records'] if r['datasetType']=='gathering-spots')
        check('typed map coordinates exported',gather['facts']['location']['value']==dict(x=0,y=1,z=-2))
        check('diff includes before and after hashes and lines',all(c['afterHash'] and 'diff' in c and c['diff']['after'] for c in p['changes']))
        write(approval,dict(planDigest='bad',evidence='Synthetic only'))
        check('wrong approval rejected before writing','Approval does not match' in run(repo,'stage',plan,approval,tmp/'bad',good=False) and not (tmp/'bad').exists())
        write(approval,dict(planDigest=allplan['planDigest'],evidence='Synthetic only'))
        staged=tmp/'staged'
        page=repo/'docs/classes/archer/index.md';page.write_bytes(orig+b'\nmanual change\n')
        check('stale plan rejected','Stale or modified' in run(repo,'stage',plan,approval,tmp/'stale',good=False) and not (tmp/'stale').exists())
        page.write_bytes(orig)
        result=run(repo,'stage',plan,approval,staged)
        check('approved stage builds actual MkDocs strictly',result['ok'] and result['strictBuild'] and (staged/'site/index.html').is_file())
        if os.environ.get('C02_VERIFY_PROJECTION')=='1':
            subprocess.run(['node',str(ROOT/'tests/comparison/test_comparison.cjs'),'--projection',str(staged/'site/assets/data/b06-records.json')],check=True,timeout=60)
            check('C-02 actual B-06 projection contract verified',True)
        if os.environ.get('C01_VERIFY_PROJECTION')=='1':
            subprocess.run(['node',str(ROOT/'tests/search/test_search.cjs'),'--projection',str(staged/'site/assets/data/b06-records.json')],check=True,timeout=60)
            check('C-01 actual B-06 projection contract verified',True)
        check('source repository unchanged by stage',page.read_bytes()==orig and (repo/'docs/classes/index.md').read_bytes()==top and not (repo/'docs/assets/data/b06-records.json').exists())
        search=(staged/'site/search/search_index.json').read_text(encoding='utf-8')
        check('spoiler absent from actual MkDocs search index','SECRET_B06_SPOILER_TOKEN' not in search)
        check('published HTML escapes hostile markup',not any('<script>alert(1)</script>' in q.read_text(encoding='utf-8') for q in (staged/'site/items/records/weapons').rglob('*.html')))
        # Copy the approved candidate back to the disposable synthetic checkout only.
        shutil.rmtree(repo/'docs');shutil.copytree(staged/'docs',repo/'docs')
        shutil.copy2(staged/'mkdocs.yml',repo/'mkdocs.yml');shutil.copy2(staged/'management/publication-manifest.json',repo/'management/publication-manifest.json')
        # Exercise the future populated-manifest path on actual B-06 generated content.
        source_paths=[repo/'mkdocs.yml',*(repo/'docs').rglob('*'),*(repo/'data').rglob('*'),repo/'management/publication-manifest.json']
        source_hash={p:hashlib.sha256(p.read_bytes()).hexdigest() for p in source_paths if p.is_file()}
        clean=clean_copy(repo,tmp/'clean-populated')
        clean_selection=tmp/'clean-selection.json';write(clean_selection,dict(ids=[],bindings={},date='2026-12-03',reason='isolated reset test',maxFiles=200))
        check('populated fixture cleaned only in separate copy',not run(clean,'plan',clean_selection)['plan']['changes'] and not (clean/'docs/assets/data/b06-records.json').exists() and all(not d['records'] for d in [read(p) for p in (clean/'data/datasets').glob('*.json')]))
        check('populated source remains byte identical',all(hashlib.sha256(p.read_bytes()).hexdigest()==h for p,h in source_hash.items()))
        damaged=repo/wpath;original=damaged.read_bytes();damaged.write_bytes(original+b'\nmanual edit')
        try:
            try:clean_copy(repo,tmp/'bad-clean')
            except ValueError:check('damaged generated source refuses clean copy',not (tmp/'bad-clean').exists())
            else:raise AssertionError('damaged baseline accepted')
        finally:damaged.write_bytes(original)
        settings['date']='2026-12-04';write(sel,settings)
        check('unchanged rerun does not change pages or dates',not run(repo,'plan',sel)['plan']['changes'])
        page=repo/'docs/classes/archer/index.md';saved=page.read_bytes();page.write_bytes(b'<!-- manual note -->\n'+saved)
        check('manual edit outside generated block preserved',not run(repo,'plan',sel)['plan']['changes'])
        page.write_bytes(saved.replace(b'B06 BEGIN record',b'B06 BEGIN wrong'))
        check('modified managed block refused','Managed marker' in run(repo,'plan',sel,good=False))
        page.write_bytes(saved)
        wp=repo/wpath;original=wp.read_bytes();wp.write_bytes(original+b'\nmanual generated edit')
        check('manually edited generated file refused','Generated file edited' in run(repo,'plan',sel,good=False));wp.write_bytes(original)
        settings['ids'].remove(ids['weapons']);write(sel,settings)
        check('record deletion requires separate approval','Deletion or article move' in run(repo,'plan',sel,good=False))
        settings['ids'].append(ids['weapons']);settings['maxFiles']=1;write(sel,settings)
        wf=repo/'data/datasets/weapons.json';d=read(wf);d['records'][0]['facts']['requiredLevel']['value']=2;d['records'][0]['revision']=2;d['datasetRevision']=2;write(wf,d)
        check('large update limit enforced','Change count exceeds' in run(repo,'plan',sel,good=False))
        settings['maxFiles']=200;write(sel,settings)
        updated=run(repo,'plan',sel)['plan'];check('changed record updates generated detail only as needed',wpath in [c['path'] for c in updated['changes']] and 'docs/classes/archer/index.md' not in [c['path'] for c in updated['changes']])
        d['records'][0]['approval']=dict(status='unapproved',approvedOn=None,evidence=None);write(wf,d)
        check('unapproved record rejected by real B-05 gate','B-05 validation failed' in run(repo,'plan',sel,good=False))
        check('real repository datasets unchanged',baseline=={p.name:p.read_bytes() for p in (ROOT/'data/datasets').glob('*.json')})
    print(f'B-06 integration: {len(CASES)} cases passed',flush=True)
if __name__=='__main__':main()
