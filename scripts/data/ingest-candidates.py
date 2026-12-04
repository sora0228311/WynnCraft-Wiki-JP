"""E-02 offline review candidates; never fetch, write, approve or publish."""
import copy
import json
import math
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[2]
MAX_BYTES = 1024 * 1024
MAX_RECORDS = 100
URI = 'https://wynncraft-wiki-jp.invalid/schemas/common.schema.json'
UNITS = {'requiredLevel':'level','recommendedLevel':'level','maxLevel':'level','level':'level','levelBand':'level','equipmentLevel':'level','abilityPoints':'point','manaCost':'mana','cooldown':'s','duration':'s','respawnSeconds':'s','durationMinutes':'min','xp':'XP','requiredXp':'XP','cumulativeXp':'XP','xpPerMob':'XP','xpPerHour':'XP/h','emeralds':'emerald','entryCost':'emerald','cost':'emerald','upgradeCost':'emerald','applicationCost':'emerald','removalCost':'emerald','repairCost':'emerald','goldPerHour':'emerald/h','priceRange':'emerald','medianPrice':'emerald','meanPrice':'emerald','dropRate':'%','playerCount':'person','memberLimit':'person'}
OFFICIAL = {'official_api','official_site','official_other'}
KINDS = OFFICIAL | {'community','in_game','user_provided','manual_other','test_fixture'}
SENSITIVE = re.compile(r'password|secret|token|authorization|cookie|credential|email|session|api[_-]?key|discord[_-]?id|player[_-]?uuid',re.I)
UID = re.compile(r'^[a-z-]+:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
CHECKER = FormatChecker()

class Reject(Exception):
    pass

def need(ok,code):
    if not ok: raise Reject(code)

def read(path):
    return json.loads(path.read_text(encoding='utf-8'))

def unique(pairs):
    d={}
    for k,v in pairs:
        need(k not in d,'DUPLICATE_JSON_KEY')
        d[k]=v
    return d

def strict_load(raw):
    def invalid(_): raise Reject('INVALID_NUMBER')
    return json.loads(raw,object_pairs_hook=unique,parse_constant=invalid)

def exact(obj,required,optional=()):
    return isinstance(obj,dict) and set(required)<=set(obj)<=set(required)|set(optional)

def text(v):
    return isinstance(v,str) and bool(v.strip()) and len(v)<=2048 and not any(ord(c)<32 for c in v)

def day(v):
    return isinstance(v,str) and CHECKER.conforms(v,'date')

def timestamp(v):
    return isinstance(v,str) and CHECKER.conforms(v,'date-time')

def norm(s):
    return ' '.join(unicodedata.normalize('NFKC',s).casefold().split()) if isinstance(s,str) else ''

def num(v):
    return type(v) in (int,float) and abs(v)<=9007199254740991 and math.isfinite(v)

def clean(v,depth=0):
    need(depth<=12,'TOO_DEEP')
    if isinstance(v,dict):
        need(len(v)<=200 and all(text(k) and not SENSITIVE.search(k) and k not in ('__proto__','constructor','prototype') for k in v),'UNSAFE_FIELD')
        return {k:clean(x,depth+1) for k,x in v.items()}
    if isinstance(v,list):
        need(len(v)<=200,'LIST_LIMIT')
        return [clean(x,depth+1) for x in v]
    if isinstance(v,str):
        need(text(v),'BAD_TEXT')
    elif type(v) in (int,float):
        need(num(v),'INVALID_NUMBER')
    else: need(v is None or type(v) is bool,'BAD_VALUE')
    return v

def source(raw,fixture):
    keys=('kind','title','url','retrievedAt','verifiedOn','permission','permissionEvidence','reliability','publishedOn','updatedOn','conditions')
    need(exact(raw,keys),'SOURCE_FIELDS')
    need(raw['kind'] in KINDS and (fixture==(raw['kind']=='test_fixture')),'SOURCE_KIND')
    need(text(raw['title']) and timestamp(raw['retrievedAt']) and day(raw['verifiedOn']),'SOURCE_METADATA')
    for k in ('publishedOn','updatedOn'):
        need(raw[k] is None or day(raw[k]),'SOURCE_DATE')
        need(raw[k] is None or raw[k]<=raw['verifiedOn'],'SOURCE_DATE_ORDER')
    need(raw['publishedOn'] is None or raw['updatedOn'] is None or raw['publishedOn']<=raw['updatedOn'],'SOURCE_DATE_ORDER')
    need(raw['verifiedOn']<=raw['retrievedAt'][:10],'SOURCE_DATE_ORDER')
    need(raw['reliability'] in ('official','primary','secondary','unconfirmed'),'RELIABILITY')
    need(raw['reliability']!='official' or raw['kind'] in OFFICIAL or fixture,'RELIABILITY')
    need(raw['permission'] in ('review_allowed','unknown','denied'),'PERMISSION')
    need(raw['conditions'] is None or text(raw['conditions']),'CONDITIONS')
    if raw['url'] is not None:
        need(text(raw['url']),'SOURCE_URL')
        try:
            u=urlsplit(raw['url'])
            need(u.scheme=='https' and bool(u.hostname) and not u.username and not u.password and not u.query and not u.fragment and u.port in (None,443),'SOURCE_URL')
        except ValueError: raise Reject('SOURCE_URL')
    need(raw['kind'] not in OFFICIAL or raw['url'] is not None,'SOURCE_URL')
    need(raw['permission']=='review_allowed' and text(raw['permissionEvidence']),'PERMISSION_HOLD')
    need(raw['reliability']!='unconfirmed','RELIABILITY_HOLD')
    return {'id':'e02-source','kind':raw['kind'],'title':raw['title'],'url':raw['url'],'locator':None,'retrievedAt':raw['retrievedAt']}

def schema_for(k,root=ROOT):
    return read(root/'data/schemas/categories'/f'{k}.schema.json')

def metadata(root=ROOT):
    types=[x['key'] for x in read(root/'data/dataset-types.json')['types']]
    common=read(root/'data/schemas/common.schema.json')
    need(len(types)==40 and len(set(types))==40 and types==common['$defs']['datasetType']['enum'],'REGISTRY')
    need(all(not CHECKER.conforms(v,k) for k,v in [('date','2026-02-30'),('date-time','2026-12-03'),('uri','not a URI')]),'FORMAT_CHECKER')
    return types,common

def empty_fact(kind,state='unregistered'):
    return dict(state=state,valueType=kind,value=None,unit=None,basis=None,sourceIds=[],verifiedOn=None)

def fact(raw,kind,key,s):
    need(exact(raw,('state',),('value','unit','basis')),'FACT_FIELDS')
    state=raw['state']
    need(state in ('known','unknown','unregistered','not_applicable'),'FACT_STATE')
    if state!='known':
        need(all(raw.get(k) is None for k in ('value','unit','basis')),'UNKNOWN_VALUE')
        return empty_fact(kind,state)
    need(exact(raw,('state','value','unit','basis')),'KNOWN_FIELDS')
    v=clean(raw['value']);unit=raw['unit'];basis=raw['basis']
    need(v is not None and (unit is None or text(unit)),'FACT_VALUE')
    need(basis in ('official','measured','estimated','derived','manual'),'FACT_BASIS')
    need(basis!='official' or s['kind'] in OFFICIAL or s['kind']=='test_fixture','OFFICIAL_BASIS')
    if kind in ('integer','number','range') and key in UNITS:
        need(unit==UNITS[key],'UNIT_MISMATCH')
    if kind=='integer':need(type(v) is int and num(v),'INTEGER')
    if kind=='number':need(num(v),'NUMBER')
    if kind=='text':need(text(v),'TEXT')
    if kind=='boolean':need(type(v) is bool,'BOOLEAN')
    if kind=='coordinate':need(exact(v,('x','y','z')) and all(num(x) for x in v.values()),'COORDINATE_XYZ')
    if kind=='range':
        need(exact(v,('min','max'),('base',)) and num(v['min']) and num(v['max']) and v['min']<=v['max'],'RANGE')
        need(v.get('base') is None or num(v['base']) and v['min']<=v['base']<=v['max'],'RANGE_BASE')
    if kind=='reference':need(exact(v,('datasetType','id')) and isinstance(v['id'],str) and UID.fullmatch(v['id']) and v['id'].split(':')[0]==v['datasetType'],'REFERENCE')
    if kind=='list':need(isinstance(v,list),'LIST')
    if kind=='object':
        need(isinstance(v,dict),'OBJECT')
        # Metric objects use the same explicit state/valueType form; no guessed fields.
        for k,x in list(v.items()):
            if isinstance(x,dict) and 'valueType' in x:
                sub=x['valueType']
                need(sub in ('integer','number','range'),'METRIC_TYPE')
                v[k]=fact({a:b for a,b in x.items() if a!='valueType'},sub,'',s)
    return dict(state='known',valueType=kind,value=v,unit=unit,basis=basis,sourceIds=['e02-source'],verifiedOn=s['verifiedOn'])

def convert(batch,existing,root=ROOT):
    """All-or-nothing candidate envelope. No record on any error; no raw values in errors."""
    types,common=metadata(root)
    need(exact(batch,('mode','records')),'BATCH_FIELDS')
    fixture=batch['mode']=='test_fixture'
    need(fixture or batch['mode']=='manual_review','MODE')
    need(isinstance(batch['records'],list) and 0<len(batch['records'])<=MAX_RECORDS,'BATCH_LIMIT')
    need(len(existing)==40 and {d['datasetType'] for d in existing}==set(types),'BASELINE_TYPES')
    baseline={r['id']:r for d in existing for r in d['records']}
    names={(d['datasetType'],norm(n)) for d in existing for r in d['records'] for n in [r['names']['english'],r['names']['japanese'],*r['names']['aliases']] if norm(n)}
    dictionary=[r for d in existing if d['datasetType']=='translations' for r in d['records'] if r['approval']['status']=='approved']
    seen=set();seen_names=set();out=[];errors=[]
    registry=Registry().with_resource(URI,Resource.from_contents(common))
    for i,raw in enumerate(batch['records']):
        try:
            need(exact(raw,('datasetType','id','english','source','gameVersion','fields'),('minecraftVersion','aliases','tags')),'RECORD_FIELDS')
            k=raw['datasetType'];rid=raw['id']
            need(k in types and isinstance(rid,str) and UID.fullmatch(rid) and rid.split(':')[0]==k,'ID')
            need(rid not in baseline and rid not in seen,'EXISTING_OR_DUPLICATE_ID')
            need(text(raw['english']),'ENGLISH_NAME')
            aliases=raw.get('aliases',[]);tags=raw.get('tags',[])
            for vals in (aliases,tags):
                need(isinstance(vals,list) and len(vals)<=100 and all(text(v) for v in vals) and len({norm(v) for v in vals})==len(vals),'DUPLICATE_OR_BAD_LABEL')
            keys={(k,norm(v)) for v in [raw['english'],*aliases]}
            need(len(keys)==1+len(aliases) and not keys & names and not keys & seen_names,'EXISTING_OR_DUPLICATE_NAME')
            s=source(raw['source'],fixture)
            gv=raw['gameVersion'];mv=raw.get('minecraftVersion')
            need(gv is None or text(gv),'GAME_VERSION');need(mv is None or text(mv),'MINECRAFT_VERSION')
            schema=schema_for(k,root);fdefs=schema['allOf'][1]['properties']['records']['items']['properties']['facts']
            fields=raw['fields'];need(isinstance(fields,list) and len(fields)<=200,'FIELDS')
            fs={key:empty_fact(fdefs['properties'][key]['properties']['valueType']['const']) for key in fdefs['required']}
            fieldseen=set()
            for pair in fields:
                need(exact(pair,('target','fact')) and isinstance(pair['target'],str),'FIELD_MAPPING')
                key=pair['target'];need(key in fdefs['properties'] and key not in fieldseen,'UNKNOWN_OR_DUPLICATE_FIELD');fieldseen.add(key)
                fs[key]=fact(pair['fact'],fdefs['properties'][key]['properties']['valueType']['const'],key,{'kind':s['kind'],'verifiedOn':raw['source']['verifiedOn']})
            # Identity/observation fields required to be known cannot be fabricated.
            for key,definition in fdefs['properties'].items():
                if definition.get('properties',{}).get('state',{}).get('const')=='known':
                    need(fs.get(key,{}).get('state')=='known','REQUIRED_KNOWN_FIELD')
            # No automatic translation application. A matching approved dictionary entry is a review flag only.
            match=any(r['facts'].get('category',{}).get('value')==k and norm(r['names']['english'])==norm(raw['english']) for r in dictionary)
            version=lambda v:dict(status='known' if v is not None else 'unknown',value=v)
            stamp=s['retrievedAt']
            record=dict(id=rid,revision=1,names=dict(english=raw['english'],englishStatus='known',japanese=None,japaneseStatus='untranslated',reading=None,aliases=aliases),gameVersion=version(gv),minecraftVersion=version(mv),createdAt=stamp,updatedAt=stamp,verifiedOn=raw['source']['verifiedOn'],verificationStatus='partial',lifecycle='unknown',origin='api' if s['kind']=='official_api' else 'manual',approval=dict(status='unapproved',approvedOn=None,evidence=None),sources=[s],facts=fs,references=[],protectedFields=[],tags=tags)
            # The existing game_data schema deliberately requires approval. Validate
            # only the candidate's structural shape with a temporary test_fixture wrapper.
            # This wrapper is never emitted, persisted, or passed to publication.
            # Keep the original source kind and unapproved status unchanged.
            ds=dict(schemaVersion='1.0.0',datasetType=k,datasetRevision=0,updatedAt=stamp,purpose='test_fixture',records=[record])
            validator=Draft202012Validator(schema,registry=registry,format_checker=CHECKER)
            need(validator.is_valid(ds),'SCHEMA_REJECTED')
            seen.add(rid);seen_names.update(keys)
            # Permission evidence remains private review metadata; never put it in public facts.
            out.append(dict(datasetType=k,record=record,review=dict(permission='review_allowed',permissionEvidence=raw['source']['permissionEvidence'],reliability=raw['source']['reliability'],publishedOn=raw['source']['publishedOn'],updatedOn=raw['source']['updatedOn'],conditions=raw['source']['conditions'],translationReviewRequired=match,missing=[key for key,f in fs.items() if f['state']!='known'])))
        except (Reject,TypeError,ValueError,KeyError,OverflowError) as e:
            errors.append({'index':i,'code':str(e) if isinstance(e,Reject) else 'INVALID_INPUT'})
    return dict(ok=not errors,publicationAllowed=False,mode=batch['mode'],candidates=[] if errors else out,errors=errors)

def main():
    try:
        raw=sys.stdin.buffer.read(MAX_BYTES+1);need(len(raw)<=MAX_BYTES,'INPUT_LIMIT')
        types,_=metadata()
        baseline=[read(ROOT/'data/datasets'/f'{k}.json') for k in types]
        report=convert(strict_load(raw),baseline)
        print(json.dumps(report,ensure_ascii=False,allow_nan=False))
        return 0 if report['ok'] else 1
    except (Reject,ValueError,TypeError,KeyError,OverflowError):
        print('{"ok":false,"publicationAllowed":false,"candidates":[],"errors":[{"code":"INPUT_REJECTED"}]}')
        return 1
if __name__=='__main__':
    sys.exit(main())
