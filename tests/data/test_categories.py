"""Offline B-04 schema tests. All nonempty records are synthetic, never game data."""
import copy
import json
from pathlib import Path
from collections import Counter
from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[2]
URI = 'https://wynncraft-wiki-jp.invalid/schemas/common.schema.json'
COMMON = json.loads((ROOT / 'data/schemas/common.schema.json').read_text(encoding='utf-8'))
REGISTRY = Registry().with_resource(URI, Resource.from_contents(COMMON))
KEYS = COMMON['$defs']['datasetType']['enum']
UID = '00000000-0000-4000-8000-000000000001'
DATE = '2026-12-03'
TIME = DATE + 'T00:00:00+09:00'
COUNTS = Counter()


def read(path):
    return json.loads((ROOT / path).read_text(encoding='utf-8'))


def fact(kind, value):
    return dict(state='known', valueType=kind, value=value, unit=None,
                basis='manual', sourceIds=['fixture'], verifiedOn=DATE)


def sample(s):
    if '$ref' in s:
        return sample(COMMON['$defs'][s['$ref'].split('/')[-1]])
    if 'const' in s:
        return s['const']
    if 'enum' in s:
        return s['enum'][0]
    if 'oneOf' in s:
        return sample(s['oneOf'][0])
    kind = s.get('type')
    if kind == 'integer' or kind == 'number':
        return s.get('minimum', 0)
    if kind == 'boolean':
        return False
    if kind == 'string':
        if s.get('format') == 'date-time':
            return TIME
        if s.get('format') == 'uri':
            return 'https://example.invalid/fixture'
        if s.get('pattern', '').startswith('^') and ':' in s['pattern']:
            return s['pattern'].split(':')[0][1:] + ':' + UID
        return 'synthetic fixture'
    if kind == 'array':
        return [sample(s['items'])]
    if kind == 'object':
        if 'properties' in s:
            return {k: sample(s['properties'][k]) for k in s['required']}
        return {'syntheticMetric': fact('number', 0)}
    raise ValueError(s)


def fixture(key, fields):
    return dict(schemaVersion='1.0.0', datasetType=key, datasetRevision=1,
                updatedAt=TIME, purpose='test_fixture', records=[dict(
                    id=key + ':' + UID, revision=1,
                    names=dict(english='Synthetic fixture', englishStatus='known', japanese=None,
                               japaneseStatus='untranslated', reading=None, aliases=[]),
                    gameVersion=dict(status='unknown', value=None), createdAt=TIME, updatedAt=TIME,
                    verifiedOn=DATE, verificationStatus='partial', lifecycle='unknown', origin='manual',
                    approval=dict(status='unapproved', approvedOn=None, evidence=None),
                    sources=[dict(id='fixture', kind='test_fixture', title='Synthetic fixture',
                                  url=None, locator='B-04 test', retrievedAt=None)],
                    facts={k: fact(v['properties']['valueType']['const'], sample(v['then']['properties']['value']))
                           for k, v in fields.items()}, references=[], protectedFields=[], tags=[])])


def check(v, d, expected, label):
    actual = v.is_valid(d)
    if actual != expected:
        errors = list(v.iter_errors(d))
        raise AssertionError(f'{label}: expected {expected}, got {actual}: {errors[:1]}')
    COUNTS[label.split(':')[0]] += 1


def main():
    Draft202012Validator.check_schema(COMMON)
    assert len(KEYS) == len(set(KEYS)) == 40
    for key in KEYS:
        schema = read(f'data/schemas/categories/{key}.schema.json')
        Draft202012Validator.check_schema(schema)
        COUNTS['schema'] += 1
        v = Draft202012Validator(schema, registry=REGISTRY, format_checker=FormatChecker())
        empty = read(f'data/datasets/{key}.json')
        assert empty['datasetType'] == key and empty['purpose'] == 'game_data'
        check(v, empty, True, 'saved dataset:' + key)
        fields = schema['allOf'][1]['properties']['records']['items']['properties']['facts']
        d = fixture(key, fields['properties'])
        if key == 'translations':
            d['records'][0]['names'].update(japanese='架空', japaneseStatus='reference')
        check(v, d, True, 'known fixture:' + key)
        def mutate(label, fn, expected=False):
            x = copy.deepcopy(d)
            fn(x, x['records'][0], x['records'][0]['facts'])
            check(v, x, expected, label + ':' + key)
        for name in fields['required']:
            mutate('required missing', lambda x,r,f: f.pop(name))
        for name, field in fields['properties'].items():
            kind = field['properties']['valueType']['const']
            mutate('wrong valueType', lambda x,r,f: f[name].update(valueType='text' if kind!='text' else 'integer'))
            mutate('wrong value', lambda x,r,f: f[name].update(value=True if kind!='boolean' else 'false'))
            locked = field['properties'].get('state', {}).get('const') == 'known'
            for status in ('unknown','unregistered','not_applicable'):
                mutate('null state', lambda x,r,f: f[name].update(state=status,value=None,basis=None,sourceIds=[],verifiedOn=None), not locked)
            value = d['records'][0]['facts'][name]['value']
            if kind == 'reference':
                mutate('ref prefix mismatch', lambda x,r,f: f[name]['value'].update(id='invalid:'+UID))
            if kind == 'list' and value and isinstance(value[0],dict):
                if 'item' in value[0]:
                    mutate('invalid quantity', lambda x,r,f: f[name]['value'][0].update(quantity=0))
                    mutate('ref prefix mismatch', lambda x,r,f: f[name]['value'][0]['item'].update(id='invalid:'+UID))
                if 'datasetType' in value[0]:
                    mutate('ref prefix mismatch', lambda x,r,f: f[name]['value'][0].update(id='invalid:'+UID))
                if 'stepId' in value[0]:
                    mutate('invalid step', lambda x,r,f: f[name]['value'][0].pop('description'))
        mutate('extra field',lambda x,r,f:f.update(invalidFact=fact('text','synthetic')))
        mutate('wrong dataset',lambda x,r,f:x.update(datasetType=next(k for k in KEYS if k!=key)))
        mutate('wrong ID',lambda x,r,f:r.update(id='invalid:'+UID))
        mutate('fixture publication blocked',lambda x,r,f:x.update(purpose='game_data'))
        target = 'classes'
        relation = 'translation_of' if key=='translations' else 'related'
        mutate('relationship accepted',lambda x,r,f:r.update(references=[dict(datasetType=target,id=target+':'+UID,relation=relation)]),True)
        mutate('relationship rejected',lambda x,r,f:r.update(references=[dict(datasetType=target,id=target+':'+UID,relation='invalid')]))
        mutate('relationship wrong prefix',lambda x,r,f:r.update(references=[dict(datasetType=target,id='invalid:'+UID,relation=relation)]))
    print(json.dumps(dict(COUNTS),ensure_ascii=False,sort_keys=True))
    print(f'{sum(COUNTS.values())} checks passed across {len(KEYS)} categories')


if __name__ == '__main__':
    main()
