"""B-01 structural tests; all data are synthetic. No network access."""
import copy
import json
from pathlib import Path
import unittest
from jsonschema import Draft202012Validator, FormatChecker

ROOT = Path(__file__).resolve().parents[2]


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


class CommonSchemaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.schema = load(ROOT / "data/schemas/common.schema.json")
        cls.catalog = load(ROOT / "data/dataset-types.json")
        cls.fixture = load(ROOT / "tests/data/common.fixture.json")
        Draft202012Validator.check_schema(cls.schema)
        cls.validator = Draft202012Validator(cls.schema, format_checker=FormatChecker())

    def test_all_40_dataset_types(self):
        types = self.schema["$defs"]["datasetType"]["enum"]
        self.assertEqual(len(set(types)), 40)
        self.assertEqual(types, [x["key"] for x in self.catalog["types"]])
        self.assertEqual(list(range(15, 55)), [x["specItem"] for x in self.catalog["types"]])
        for key in types:
            with self.subTest(dataset=key):
                data = copy.deepcopy(self.fixture)
                data["datasetType"] = key
                self.validator.validate(data)

    def test_known_value_types(self):
        values = {"integer": 0, "number": -1.5, "text": "synthetic", "boolean": False,
                  "coordinate": {"x": 0, "y": 0, "z": 0}, "range": {"min": 0, "max": 1},
                  "reference": {"datasetType": "classes", "id": "fixture-ref"},
                  "list": [], "object": {}}
        for kind, value in values.items():
            with self.subTest(kind=kind):
                data = copy.deepcopy(self.fixture)
                fact = data["records"][0]["facts"]["zero"]
                fact.update(valueType=kind, value=value)
                self.validator.validate(data)

    def test_invalid_examples(self):
        def record(d):
            return d["records"][0]
        def fact(d):
            return record(d)["facts"]["zero"]
        cases = {
            "unknown type": lambda d: d.update(datasetType="invalid"),
            "wrong schema version": lambda d: d.update(schemaVersion="9.0.0"),
            "missing ID": lambda d: record(d).pop("id"),
            "blank ID": lambda d: record(d).update(id=" "),
            "unknown property": lambda d: record(d).update(extra=True),
            "zero as unknown": lambda d: fact(d).update(state="unknown", basis=None),
            "null known": lambda d: fact(d).update(value=None),
            "wrong numeric type": lambda d: fact(d).update(value="0"),
            "missing source": lambda d: fact(d).update(sourceIds=[]),
            "missing verification date": lambda d: fact(d).update(verifiedOn=None),
            "invalid date": lambda d: fact(d).update(verifiedOn="2026-02-30"),
            "bad coordinate": lambda d: fact(d).update(valueType="coordinate", value={"x": 1, "z": 2}),
            "bad reference": lambda d: fact(d).update(valueType="reference", value={"datasetType": "invalid", "id": "x"}),
            "unknown game version with value": lambda d: record(d)["gameVersion"].update(value="fake"),
            "known game version without value": lambda d: record(d)["gameVersion"].update(status="known"),
            "false translation status": lambda d: record(d)["names"].update(japaneseStatus="untranslated"),
            "invalid URI": lambda d: record(d)["sources"][0].update(url="not a URI"),
            "invalid timestamp": lambda d: record(d).update(updatedAt="2026-12-03"),
            "approval without evidence": lambda d: record(d)["approval"].update(status="approved"),
            "test fixture in game data": lambda d: d.update(purpose="game_data"),
            "API missing URL and timestamp": lambda d: record(d)["sources"][0].update(kind="official_api"),
        }
        for label, mutate in cases.items():
            with self.subTest(case=label):
                data = copy.deepcopy(self.fixture)
                mutate(data)
                self.assertFalse(self.validator.is_valid(data))

    def test_empty_dataset(self):
        data = copy.deepcopy(self.fixture)
        data.update(purpose="game_data", records=[], datasetRevision=0)
        self.validator.validate(data)


if __name__ == "__main__":
    unittest.main(verbosity=2)
