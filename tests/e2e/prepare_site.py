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

def prepare(tmp, equipment=False, endgame=False, professions=False, exploration=False, guilds=False):
    assert sum((equipment,endgame,professions,exploration,guilds))<=1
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
    if endgame:
        d06ids=[]
        for i,kind in enumerate(('dungeons','raids','guild-raids'),21):
            d06ids.append(record(kind,i,'D06SYNTH '+kind,'架空D06 '+kind,dict(requiredLevel=fact('integer',20,'level'),playerCount=fact('range',dict(min=2,max=4,base=None),'person'),steps=fact('list',[dict(stepId='1',description='D06SECRETXYZ',spoiler=True)]))))
        record('rewards-drops',24,'D06SYNTH Reward','架空D06 報酬',dict(rewardType=fact('text','fixture'),sources=fact('list',[dict(datasetType=k,id=rid) for k,rid in zip(('dungeons','raids','guild-raids'),d06ids)]),xp=fact('integer',0,'XP'),emeralds=fact('integer',0,'emerald'),random=fact('boolean',False)))
        # Legacy curated catalogue remains separate from the spoiler-filtered B-06 projection.
        ei=repo/'docs/endgame/index.md';et=ei.read_text(encoding='utf-8')
        marker='<tbody></tbody>'
        rows=[]
        for kind,level,minimum,maximum in [('Dungeon',10,1,2),('Raid',20,2,4),('Guild Raid',30,4,4),('Unknown',40,None,None)]:
            attr='' if minimum is None else f' data-min-players="{minimum}" data-max-players="{maximum}"'
            slug=kind.lower().replace(' ','-')
            rows.append(f'<tr><td>{level}</td><td><a href="d06-{slug}/">D06SYNTH {kind}</a></td><td>架空{kind}</td><td>{kind}</td><td>未確認</td><td>架空地域</td><td data-difficulty="2">★★☆☆☆</td><td{attr}>架空条件</td><td data-minutes="10">10分</td><td>架空解放</td><td>未確認</td><td>架空報酬</td><td>架空目的</td></tr>')
            article=(ROOT/'tests/e2e/d06-guide.md').read_text(encoding='utf-8').replace('D06_KIND',kind).replace('D06_ID','d06-'+slug)
            (repo/f'docs/endgame/d06-{slug}.md').write_text(article,encoding='utf-8')
        ei.write_text(et.replace(marker,'<tbody>'+''.join(rows)+'</tbody>',1),encoding='utf-8')
    if professions:
        g=record('professions',31,'D07SYNTH Gather','架空D07 採集',dict(professionType=fact('text','gathering'),maxLevel=fact('integer',40,'level')))
        cr=record('professions',32,'D07SYNTH Craft','架空D07 製作',dict(professionType=fact('text','crafting'),maxLevel=fact('integer',40,'level')))
        gref=dict(datasetType='professions',id=g);cref=dict(datasetType='professions',id=cr)
        record('gathering-spots',33,'D07SYNTH Spot','架空D07 採集場所',dict(profession=fact('reference',gref),requiredLevel=fact('integer',10,'level')))
        record('materials-ingredients',34,'D07SYNTH Material','架空D07 素材',dict(materialType=fact('text','material'),requiredLevel=fact('integer',10,'level'),tier=fact('integer',1,'無単位'),professions=fact('list',[gref,cref])))
        record('materials-ingredients',35,'D07SYNTH Ingredient','架空D07 Ingredient',dict(materialType=fact('text','ingredient'),requiredLevel=fact('integer',20,'level'),tier=fact('integer',2,'無単位'),professions=fact('list',[cref])))
        record('crafting-recipes',36,'D07SYNTH Recipe','架空D07 レシピ',dict(profession=fact('reference',cref),requiredLevel=fact('integer',20,'level'),outputType=fact('text','fixture')))
        for i,lv in [(37,10),(38,20)]:
            record('gathering-tools',i,'D07SYNTH Tool '+str(i),'架空D07 道具'+str(i),dict(profession=fact('reference',gref),toolType=fact('text','fixture'),requiredLevel=fact('integer',lv,'level'),tier=fact('integer',1,'無単位')))
        record('experience',39,'D07SYNTH Profession XP','架空D07 生活XP',dict(experienceType=fact('text','profession'),profession=fact('reference',gref),level=fact('integer',10,'level'),requiredXp=fact('integer',50,'XP'),cumulativeXp=fact('integer',100,'XP')))
        record('experience',40,'D07SYNTH Combat XP','架空D07 戦闘XP',dict(experienceType=fact('text','combat'),level=fact('integer',10,'level'),requiredXp=fact('integer',50,'XP'),cumulativeXp=fact('integer',100,'XP')))
    if exploration:
        rid=record('regions-towns',41,'D08SYNTH Region','架空D08 地域',dict(placeType=fact('text','region'),province=fact('text','D08SYNTH Province'),requiredLevel=fact('integer',10,'level')))
        rr=dict(datasetType='regions-towns',id=rid)
        record('regions-towns',42,'D08SYNTH Town','架空D08 街',dict(placeType=fact('text','town'),province=fact('text','D08SYNTH Province'),parentRegion=fact('reference',rr),requiredLevel=fact('integer',20,'level')))
        record('transportation',43,'D08SYNTH Transport','架空D08 移動',dict(transportType=fact('text','fixture'),requiredLevel=fact('integer',0,'level'),regions=fact('list',[rr]),cost=fact('integer',0,'emerald')))
        record('discoveries',44,'D08SYNTH Discovery','架空D08 発見',dict(discoveryType=fact('text','fixture'),region=fact('reference',rr),requiredLevel=fact('integer',10,'level'),story=fact('text','D08SECRETXYZ')))
        record('secret-discoveries',45,'D08SYNTH Secret Name','架空D08 秘密名',dict(region=fact('reference',rr),spoiler=fact('boolean',True),steps=fact('list',[dict(stepId='1',description='D08SECRETXYZ',spoiler=True)])))
        record('loot-chests',46,'D08SYNTH Chest','架空D08 宝箱',dict(chestType=fact('text','fixture'),tier=fact('integer',1,'無単位'),region=fact('reference',rr)))
        record('lootruns',47,'D08SYNTH Lootrun','架空D08 Lootrun',dict(region=fact('reference',rr),requiredLevel=fact('integer',20,'level')))
        record('world-events',48,'D08SYNTH Event','架空D08 イベント',dict(eventType=fact('text','fixture'),region=fact('reference',rr),requiredLevel=fact('integer',20,'level')))
        # Existing C-10 layout and stable progress keys on the real exploration map page, isolated copy only.
        m=repo/'docs/exploration/map.md';mt=m.read_text(encoding='utf-8')
        fixture=(ROOT/'tests/e2e/fixture.md').read_text(encoding='utf-8')
        raw=fixture.split('<div id="c10-hub" class="exploration-hub" data-search-exclude><script type="application/json">',1)[1].split('</script>',1)[0]
        raw=raw.replace('c10-','d08-').replace('C10SECRET','D08SECRET')
        m.write_text(mt.replace('<script type="application/json">[]</script>','<script type="application/json">'+raw+'</script>'),encoding='utf-8')
        d=repo/'docs/exploration/discoveries.md';dt=d.read_text(encoding='utf-8')
        row='<tr data-discovery-id="d08-found" data-discovery-region="架空南"><td>20</td><td>D08SYNTH Discovery ledger</td><td>通常</td><td>架空南</td><td>未確認</td><td>探索</td><td>未評価</td><td>未確認</td><td>fixture only</td><td>経験値</td><td data-xp="0">0</td><td>未評価</td><td>未評価</td><td></td></tr>'
        d.write_text(dt.replace('<tbody></tbody>','<tbody>'+row+'</tbody>',1),encoding='utf-8')
        t=repo/'docs/exploration/travel.md';tt=t.read_text(encoding='utf-8')
        row='<tr><td>0</td><td>D08SYNTH Direction</td><td>架空移動</td><td>架空地域</td><td>未確認</td><td>移動</td><td>未評価</td><td>架空条件</td><td>fixture only</td><td>Alpha</td><td>Beta</td><td>0</td><td>一方向のみ</td></tr>'
        pos=tt.index('data-kind="travel"');tt=tt[:pos]+tt[pos:].replace('<tbody></tbody>','<tbody>'+row+'</tbody>',1)
        t.write_text(tt,encoding='utf-8')
        r=repo/'docs/exploration/routes.md';rt=r.read_text(encoding='utf-8')
        rows='<tr><td>0</td><td>D08SYNTH Route</td><td>架空</td><td>架空地域</td><td>未確認</td><td>探索</td><td>未評価</td><td>未確認</td><td>fixture only</td><td>経験値</td><td data-minutes="10">10</td><td>未評価</td></tr><tr><td>0</td><td>D08SYNTH Unknown time</td><td>架空</td><td>架空地域</td><td>未確認</td><td>探索</td><td>未評価</td><td>未確認</td><td>fixture only</td><td>経験値</td><td>未確認</td><td>未評価</td></tr>'
        r.write_text(rt.replace('<tbody></tbody>','<tbody>'+rows+'</tbody>',1),encoding='utf-8')
    if guilds:
        gid=record('guilds',51,'D09SYNTH Guild','架空D09 ギルド',dict(guildTag=fact('text','D09TAGFIX'),requiredLevel=fact('integer',0,'level'),guildLevel=fact('integer',10,'level'),memberLimit=fact('integer',20,'person')))
        gr=dict(datasetType='guilds',id=gid)
        wid=record('guild-wars',52,'D09SYNTH War','架空D09 戦争',dict(requiredLevel=fact('integer',20,'level'),playerCount=fact('range',dict(min=2,max=4,base=None),'person'),steps=fact('list',[dict(stepId='1',description='D09SECRETXYZ',spoiler=True)])))
        rid=record('guild-raids',53,'D09SYNTH Raid','架空D09 レイド',dict(requiredLevel=fact('integer',20,'level'),playerCount=fact('range',dict(min=2,max=4,base=None),'person')))
        record('rewards-drops',54,'D09SYNTH Guild Reward','架空D09 ギルド報酬',dict(rewardType=fact('text','fixture'),sources=fact('list',[gr,dict(datasetType='guild-wars',id=wid),dict(datasetType='guild-raids',id=rid)]),xp=fact('integer',0,'XP'),emeralds=fact('integer',0,'emerald'),random=fact('boolean',False)))
        record('rewards-drops',55,'D09SYNTH Non Guild Reward','架空D09 非ギルド報酬',dict(rewardType=fact('text','fixture'),sources=fact('list',[dict(datasetType='quests',id=ids[7])]),random=fact('boolean',False)))
        w=repo/'docs/guilds/war-basics.md';wt=w.read_text(encoding='utf-8')
        row='<tr><td>D09SYNTH Territory</td><td>架空北</td><td>架空領土</td><td>未確認</td><td>架空条件</td><td>確認時点のみ</td><td>fixture only</td></tr>'
        w.write_text(wt.replace('<tbody></tbody>','<tbody>'+row+'</tbody>',1),encoding='utf-8')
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
    if endgame:
        cfg.write_text(s.replace('  - ホーム: index.md\n','  - ホーム: index.md\n'+''.join(f'  - D06 TEST {k}: endgame/d06-{k}.md\n' for k in ('dungeon','raid','guild-raid','unknown')),1),encoding='utf-8')
    selection=tmp/'selection.json';plan=tmp/'plan.json';approval=tmp/'approval.json'
    write(selection,dict(ids=ids,bindings={},date='2026-12-03',reason='F-02 isolated synthetic test',maxFiles=200))
    p=run(repo,'plan',selection);write(plan,p);write(approval,dict(planDigest=p['planDigest'],evidence='E2E synthetic only'))
    staged=tmp/'staged';result=run(repo,'stage',plan,approval,staged)
    assert result['ok'] and result['strictBuild'] and result['records']==(18 if equipment or professions else 16 if exploration else 13 if guilds else 12 if endgame else 8),result
    site=staged/'site'
    projection=read(site/'assets/data/b06-records.json')
    assert len(projection['records'])==(18 if equipment or professions else 16 if exploration else 13 if guilds else 12 if endgame else 8)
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
    if endgame:
        assert 'D06SECRETXYZ' not in json.dumps(projection)
        assert 'd06secretxyz' not in index.lower()
        assert 'd06publiccontrolxyz' in index.lower()
        assert 'D06SECRETXYZ' in (site/'endgame/d06-raid/index.html').read_text(encoding='utf-8')
    if exploration:
        assert 'D08SECRETXYZ' not in json.dumps(projection)
        assert 'd08secretmarkerxyz' not in index.lower()
        assert 'd08secretxyz' not in index.lower()
        assert 'D08SECRETMARKERXYZ' in (site/'exploration/map/index.html').read_text(encoding='utf-8')
    if guilds:
        assert 'D09SECRETXYZ' not in json.dumps(projection)
        assert 'd09secretxyz' not in index.lower()
    return site,projection
