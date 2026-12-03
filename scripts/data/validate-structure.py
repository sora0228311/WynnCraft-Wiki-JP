"""Offline structural validation of all 40 datasets from stdin."""
import json
import sys
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[2]
URI = 'https://wynncraft-wiki-jp.invalid/schemas/common.schema.json'
def read(path):
    return json.loads(path.read_text(encoding='utf-8'))
def reject_constant(value):
    raise ValueError('Invalid JSON constant: ' + value)
def main():
    checker = FormatChecker()
    invalid_examples = {'date': '2026-02-30', 'date-time': '2026-12-03', 'uri': 'not a URI'}
    if any(kind not in checker.checkers or checker.conforms(value, kind)
           for kind, value in invalid_examples.items()):
        raise RuntimeError('Required date/date-time/URI format validators unavailable')
    common = read(ROOT / 'data/schemas/common.schema.json')
    Draft202012Validator.check_schema(common)
    registry = Registry().with_resource(URI, Resource.from_contents(common))
    keys = common['$defs']['datasetType']['enum']
    data = json.load(sys.stdin, parse_constant=reject_constant)
    if not isinstance(data, list) or len(data) != len(keys):
        raise ValueError('All 40 datasets required')
    errors, seen = [], set()
    for d in data:
        key = d.get('datasetType') if isinstance(d, dict) else None
        if key not in keys or key in seen:
            errors.append({'code': 'INVALID_DATASET_TYPE'})
            continue
        seen.add(key)
        schema = read(ROOT / 'data/schemas/categories' / (key + '.schema.json'))
        Draft202012Validator.check_schema(schema)
        v = Draft202012Validator(schema, registry=registry, format_checker=checker)
        for e in v.iter_errors(d):
            errors.append({'datasetType': key, 'path': list(e.absolute_path), 'rule': e.validator, 'message': e.message})
    print(json.dumps({'ok': not errors, 'errors': errors}, ensure_ascii=False))
    return 0 if not errors else 1
if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as exc:
        print(json.dumps({'ok': False, 'errors': [{'code': 'VALIDATOR_FAILURE', 'message': str(exc)}]}, ensure_ascii=False))
        sys.exit(1)
