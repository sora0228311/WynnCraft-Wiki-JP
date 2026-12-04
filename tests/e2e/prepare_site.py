"""Build an isolated production-like site using real B-06 stage; no published data writes."""
import copy
import hashlib
import json
from pathlib import Path
import shutil
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tests/data'))
from test_publication import read, write, fact, run

def digest_tree():
    # Hash checked-in site/data/config trees. Do not include the external test output.
    paths=[ROOT/'mkdocs.yml',*(ROOT/'docs').rglob('*'),*(ROOT/'data').rglob('*'),*(ROOT/'management').rglob('*')]
    return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in paths if p.is_file()}

def prepare(tmp, equipment=False):
    repo=tmp/'repo';repo.mkdir()
    for d in ['data','scripts','docs','management','tests']:
        shutil.copytree(ROOT/d,repo/d,ignore=shutil.ignore_patterns('__pycache__','node_modules','.pytest_cache'))
    shutil.copy2(ROOT/'mkdocs.yml',repo/'mkdocs.yml')
    # Never mix synthetic data with an existing published manifest. Fail safely and
    # adapt the fixture builder to a clean test snapshot once real data is registered.
    manifest=read(repo/'management/publication-manifest.json')
    if any(manifest[k] for k in ('records','files','blocks','recordMeta')):
        raise RuntimeError('F-02 fixture requires an empty publication manifest; use a clean test baseline')
    for p in (repo/'data/datasets').glob('*.json'):
        d=read(p);d['records']=[];write(p,d)
    fixture=read(repo/'tests/data/common.fixture.json')['records'][0]
    ids=[]
    def record(k,i,english,japanese,fields,**extra):
        p=repo/f'data/datasets/{k}.json';d=read(p)
        schema=read(repo/f'data/schemas/categories/{k}.schema.json')['allOf'][1]['properties']['records']['items']['properties']['facts']
        r=copy.deepcopy(fixture)
        rid=k+':00000000-0000-4000-8000-'+str(i).zfill(12)
        r.update(id=rid,origin='api',approval=dict(status='approved',approvedOn='2026-12-03',evidence='E2E synthetic only'),gameVersion=dict(status='known',value='fixture-version'),verificationStatus='verified',lifecycle='current')
        r['names'].update(english=english,japanese=japanese,japaneseStatus='reference',reading='かくう'+str(i),aliases=['alias-'+str(i)])
        r['sources'][0].update(kind='official_site',title='E2E synthetic evidence',url='https://example.invalid/e2e',locator='E2E_PRIVATE_TOKEN')
        r['facts']={field:fact(schema['properties'][field]['properties']['valueType']['const']) for field in schema['required']}
        r['facts'].update(fields);r.update(extra)
        d.update(datasetRevision=1,updatedAt='2026-12-03T00:00:00Z',records=[*d['records'],r]);write(p,d)
        ids.append(rid);return rid
    c=record('classes',1,'Synthetic class','架空職業',{'weaponType':fact('text','Bow')})
    for i,value in enumerate([0,10,10,20,30,40],2):
        record('weapons',i,f'Synthetic weapon {i}',f'架空武器{i}',{'weaponType':fact('text','Bow'),'classes':fact('list',[dict(datasetType='classes',id=c)]),'requiredLevel':fact('integer',value,'level'),'rarity':fact('text','Mythic'),'powderSlots':fact('integer',0,'個')})
    record('quests',8,'Synthetic quest','架空クエスト',{'spoiler':fact('boolean',True),'steps':fact('list',[dict(stepId='1',description='E2E_SECRET_SPOILER_TOKEN',coordinate=dict(x=1,y=2,z=3),spoiler=True)])})
    if equipment:
        cref=dict(datasetType='classes',id=c)
        wref=dict(datasetType='weapons',id=ids[1])
        for i,kind in enumerate(('armour','accessories'),9):
            record(kind,i,'D05SYNTH '+kind,'架空D05 '+kind,dict(slot=fact('text','Helmet' if kind=='armour' else 'Ring'),classes=fact('list',[cref]),requiredLevel=fact('integer',20,'level'),health=fact('integer',0,'HP')))
        record('mythic-items',11,'D05SYNTH Mythic','架空D05 Mythic',dict(item=fact('reference',wref)))
        record('item-sets',12,'D05SYNTH Set','架空D05 セット',dict())
        record('powders',13,'D05SYNTH Powder','架空D05 Powder',dict(element=fact('text','Earth'),tier=fact('integer',2,'無単位')))
        for i,kind in enumerate(('Tome','Aspect'),14):
            record('tomes-aspects',i,'D05SYNTH '+kind,'架空D05 '+kind,dict(itemType=fact('text',kind),classes=fact('list',[cref]),requiredLevel=fact('integer',30,'level')))
        record('crafted-items',16,'D05SYNTH Crafted','架空D05 Crafted',dict(itemType=fact('text','Bow'),requiredLevel=fact('integer',25,'level')))
        record('other-items',17,'D05SYNTH Other','架空D05 その他',dict(itemType=fact('text','fixture')))
        record('market-prices',18,'D05SYNTH Market','架空D05 相場',dict(item=fact('reference',wref),observedAt=fact('text','2026-12-03T00:00:00Z'),priceType=fact('text','listing'),medianPrice=fact('number',15,'emerald')))
    # Test-only article and picture exist solely in the disposable copy.
    doc=repo/'docs/e2e-fixture.md';shutil.copy2(ROOT/'tests/e2e/fixture.md',doc)
    (repo/'docs/assets/e2e-test.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#447766"/><text x="15" y="90" fill="white">E2E FIXTURE ONLY</text></svg>',encoding='utf-8')
    # D-04: populate the legacy catalogue and a complete guide ONLY in the disposable copy.
    shutil.copy2(ROOT/'tests/e2e/d04-quest.md',repo/'docs/quests/d04-test.md')
    qindex=repo/'docs/quests/index.md'
    qtext=qindex.read_text(encoding='utf-8')
    marker='      <tbody>\n      </tbody>'
    assert qtext.count(marker)==1
    rows='<tr><td>20</td><td><a href="d04-test/">Synthetic D04 Quest</a></td><td data-yomi="あ">架空D04</td><td>架空地域A</td><td>架空シリーズ</td><td>架空種類</td><td>重要装備を入手できるクエスト</td><td>経験値、金銭</td><td>架空難易度</td><td>短時間</td><td>複数人必須</td><td>前提あり</td><td>★★★★☆</td></tr>\n<tr><td>5</td><td>Synthetic D04 Control</td><td data-yomi="い">架空対照</td><td>架空地域B</td><td>なし</td><td>架空種類</td><td>未確認</td><td>未確認</td><td>未確認</td><td>未確認</td><td>ソロ可</td><td>未確認</td><td>未評価</td></tr>'
    qindex.write_text(qtext.replace(marker,'      <tbody>\n'+rows+'\n      </tbody>'),encoding='utf-8')
    cfg=repo/'mkdocs.yml';s=cfg.read_text(encoding='utf-8');s=s.replace('  - ホーム: index.md\n','  - ホーム: index.md\n  - E2E TEST ONLY: e2e-fixture.md\n  - D04 TEST ONLY: quests/d04-test.md\n',1);cfg.write_text(s,encoding='utf-8')
    selection=tmp/'selection.json';plan=tmp/'plan.json';approval=tmp/'approval.json'
    write(selection,dict(ids=ids,bindings={},date='2026-12-03',reason='F-02 isolated synthetic test',maxFiles=200))
    p=run(repo,'plan',selection);write(plan,p);write(approval,dict(planDigest=p['planDigest'],evidence='E2E synthetic only'))
    staged=tmp/'staged';result=run(repo,'stage',plan,approval,staged)
    assert result['ok'] and result['strictBuild'] and result['records']==(18 if equipment else 8),result
    site=staged/'site'
    projection=read(site/'assets/data/b06-records.json')
    assert len(projection['records'])==(18 if equipment else 8)
    assert 'E2E_PRIVATE_TOKEN' not in json.dumps(projection) and 'E2E_SECRET_SPOILER_TOKEN' not in json.dumps(projection)
    assert 'E2E_SECRET_SPOILER_TOKEN' not in (site/'search/search_index.json').read_text(encoding='utf-8')
    html=(site/'e2e-fixture/index.html').read_text(encoding='utf-8')
    index=(site/'search/search_index.json').read_text(encoding='utf-8')
    for token in ('C08SECRETANSWERXYZ','C08SECRETHINTXYZ','C08SECRETSECONDXYZ','C10SECRETMARKERXYZ','C10SECRETREGIONXYZ','C10SECRETTYPEXYZ'):
        assert token in html and token.lower() not in index.lower(), token
    assert 'c08publiccontrolxyz' in index.lower(), 'safe text must remain searchable'
    d04=(site/'quests/d04-test/index.html').read_text(encoding='utf-8')
    for token in ('D04SECRETSTEPXYZ','D04SECRETROUTEXYZ','D04SECRETHINTXYZ','D04SECRETANSWERXYZ','D04SECRETBOSSXYZ','D04SECRETREWARDXYZ'):
        assert token in d04 and token.lower() not in index.lower(),token
    assert 'd04publiccontrolxyz' in index.lower()
    return site,projection
