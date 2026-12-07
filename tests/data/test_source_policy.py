import copy
import importlib.util
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("policy",ROOT/"scripts/data/source-policy.py")
A=importlib.util.module_from_spec(spec);spec.loader.exec_module(A)
class SourcePolicy(unittest.TestCase):
    def setUp(self):
        self.c=A.load(ROOT/"management/source-policy.json")
        self.a=(ROOT/"AGENTS.md").read_text(encoding="utf-8")
        self.l=A.load(ROOT/"management/p01-tasks.json")
    def evaluate(self):
        return A.evaluate(self.c,self.a,self.l)
    def test_real(self):
        self.assertEqual(self.evaluate()["permissionHeld"],15)
    def test_count(self):
        self.c["sources"].pop()
        with self.assertRaisesRegex(ValueError,"SOURCE_COUNT"):self.evaluate()
    def test_identity(self):
        self.c["sources"][0]["name"]="unknown"
        with self.assertRaisesRegex(ValueError,"SOURCE_IDENTITIES"):self.evaluate()
    def test_unapproved(self):
        self.c["sources"][0]["acquisitionAllowed"]=True
        with self.assertRaisesRegex(ValueError,"SOURCE_APPROVAL"):self.evaluate()
    def test_redistribution(self):
        self.c["sources"][3]["redistributionAllowed"]=True
        with self.assertRaisesRegex(ValueError,"SOURCE_APPROVAL"):self.evaluate()
    def test_permission(self):
        self.c["sources"][1]["permissionStatus"]="approved"
        with self.assertRaisesRegex(ValueError,"SOURCE_APPROVAL"):self.evaluate()
    def test_api(self):
        self.c["api"]["canonicalReadable"]=True
        with self.assertRaisesRegex(ValueError,"API_TERMS"):self.evaluate()
    def test_api_network(self):
        self.c["api"]["networkAllowed"]=True
        with self.assertRaisesRegex(ValueError,"API_APPROVAL"):self.evaluate()
    def test_url(self):
        self.c["sources"][0]["evidenceUrls"]=["http://example.invalid/"]
        with self.assertRaisesRegex(ValueError,"SOURCE_URL"):self.evaluate()
    def test_conflict(self):
        self.c["sources"][1]["reviewState"]="partial"
        with self.assertRaisesRegex(ValueError,"UNRESOLVED_TERMS"):self.evaluate()
    def test_version(self):
        self.c["gameVersion"]="fixture"
        with self.assertRaisesRegex(ValueError,"GAME_VERSION_UNCONFIRMED"):self.evaluate()
    def test_readonly(self):
        p=ROOT/"management/source-policy.json";before=p.read_bytes();self.evaluate();self.assertEqual(before,p.read_bytes())
if __name__=="__main__":
    unittest.main()
