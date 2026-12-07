"""P-01-01: test live counts, authorization stops, isolated copy and no writes."""
import argparse
import importlib.util
from pathlib import Path
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("current",ROOT/"scripts/data/current-phase-review.py")
A=importlib.util.module_from_spec(spec);spec.loader.exec_module(A)
parser=argparse.ArgumentParser();parser.add_argument("--inventory",type=Path,required=True);args,rest=parser.parse_known_args()
class Live(unittest.TestCase):
    def setUp(self):
        self.l,self.t,self.p,self.c=[A.load(ROOT/"management"/x) for x in ("p01-tasks.json","tasks.json","progress.json","release-criteria.json")]
        self.a=A.load(args.inventory)
    def review(self):
        return A.evaluate(self.l,self.t,self.p,self.c,self.a)
    def test_live(self):
        self.assertEqual(self.review()["blockers"],[])
        self.assertFalse(self.review()["publicationAllowed"])
    def test_variable_unconfirmed(self):
        self.a["quality"]["totals"]["unconfirmed"]=241
        self.assertEqual(self.review()["qualityUnconfirmed"],241)
        self.assertEqual(self.review()["blockers"],[])
    def test_variable_security_reviews(self):
        self.a["security"][0]["count"]+=1
        self.assertEqual(self.review()["securityReview"],sum(x["count"] for x in self.a["security"]))
    def test_nonempty_observation_not_authorization(self):
        self.a["databases"][0]["records"]=3
        v=self.review();self.assertEqual(v["gameRecords"],3)
        self.assertIn("PREPARATION_REAL_RECORDS_NOT_AUTHORIZED",v["blockers"]);self.assertFalse(v["registrationAllowed"])
    def test_quality_block(self):
        self.a["quality"]["totals"]["error"]=1
        with self.assertRaisesRegex(ValueError,"QUALITY_BLOCK"):self.review()
    def test_security_block(self):
        self.a["security"][0]["severity"]="block"
        with self.assertRaisesRegex(ValueError,"SECURITY_BLOCK"):self.review()
    def test_scope_hold(self):
        self.c["articles"]["articleTotal"]=65
        self.assertIn("SCOPE_TOTALS_REQUIRE_SEPARATE_APPROVAL",self.review()["blockers"])
    def test_release_hold(self):
        self.c["gates"]["groups"][0]["conditions"][0]["status"]="合格"
        self.assertIn("RELEASE_EVALUATION_NOT_AUTHORIZED",self.review()["blockers"])
    def test_approval_boundary(self):
        self.l["restrictions"]["registrationAllowed"]=True
        with self.assertRaisesRegex(ValueError,"APPROVAL_BOUNDARY"):self.review()
    def test_dependency(self):
        self.l["tasks"][0]["status"]="未着手"
        self.l["tasks"][1]["status"]="作業中"
        with self.assertRaisesRegex(ValueError,"DEPENDENCY_STATUS"):self.review()
    def test_readonly(self):
        paths=[ROOT/"management"/x for x in ("p01-tasks.json","tasks.json","progress.json","release-criteria.json")]
        before=[x.read_bytes() for x in paths];self.review();self.assertEqual(before,[x.read_bytes() for x in paths])
    def test_clean_copy_extra_no_reinsert(self):
        from isolated_fixture import add_uncopied_tracked
        with tempfile.TemporaryDirectory() as td:
            repo=Path(td);add_uncopied_tracked(repo,{"docs/assets/data/b06-records.json":b"removed","docs/items/records/weapons/index.md":b"removed","data/datasets/weapons.json":b"removed","management/publication-manifest.json":b"removed","mkdocs.yml":b"removed","AGENTS.md":b"kept","README.md":b"kept"})
            self.assertFalse((repo/"docs").exists());self.assertFalse((repo/"data").exists());self.assertFalse((repo/"management").exists());self.assertFalse((repo/"mkdocs.yml").exists());self.assertEqual((repo/"AGENTS.md").read_bytes(),b"kept")
if __name__=="__main__":
    unittest.main(argv=[__file__,*rest])
