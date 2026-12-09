import argparse,importlib.util,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("final_review",ROOT/"scripts/data/preparation-final-review.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Review(unittest.TestCase):
    def setUp(self):
        self.args=m.inputs(ARGS.reports,ARGS.browser);self.s,self.p,self.c,self.r=self.args
    def check(self): return m.review(*self.args)
    def reject(self):
        with self.assertRaises((ValueError,KeyError)): self.check()
    def test_valid(self):
        v=self.check();self.assertTrue(v["ok"]);self.assertFalse(v["registrationAllowed"]);self.assertIsNone(v["individualSpecificationConformance"])
    def test_baseline(self): self.s["baselineBlob"]="bad";self.reject()
    def test_criteria(self): self.s["criteriaBlob"]="bad";self.reject()
    def test_missing_predecessor(self): self.p["tasks"][0]["status"]="未着手";self.reject()
    def test_missing_path(self): self.p["tasks"][0]["relatedPaths"].append("fake.txt");self.reject()
    def test_history_missing(self): self.s["historicalRuns"].pop();self.reject()
    def test_history_failure(self): self.s["historicalRuns"][0]["conclusion"]="failure";self.reject()
    def test_history_commit(self): self.s["historicalRuns"][0]["commit"]="fake";self.reject()
    def test_history_job(self): self.s["historicalRuns"][1]["jobs"].pop();self.reject()
    def test_restriction(self): self.p["restrictions"]["registrationAllowed"]=True;self.reject()
    def test_version_mismatch(self): self.r["release-gate"]["version"]="fake";self.reject()
    def test_phase_block(self): self.r["current-phase-review"]["blockers"]=["blocked"];self.reject()
    def test_scope(self): self.r["implementation-audit"]["specifications"]["total"]=1;self.reject()
    def test_real_records(self): self.r["current-phase-review"]["gameRecords"]=1;self.reject()
    def test_unconfirmed(self): self.r["current-phase-review"]["qualityUnconfirmed"]=0;self.reject()
    def test_security(self): self.r["current-phase-review"]["securityReview"]=0;self.reject()
    def test_public_diff(self): self.r["release-gate"]["publicationChanges"]=1;self.reject()
    def test_archive(self): self.r["security-archive"]["secretValuesIncluded"]=True;self.reject()
    def test_release(self): self.c["formalReleaseApproval"]="承認済み";self.reject()
    def test_source(self): self.r["source-policy"]["permissionHeld"]=14;self.reject()
    def test_game(self): self.r["game-version-policy"]["approvedGameVersion"]="2.2.6_1";self.reject()
    def test_db(self): self.r["db-registration-scope"]["approvedRecordTotal"]=40;self.reject()
    def test_article(self): self.r["article-scope"]["approvedArticleTotal"]=140;self.reject()
    def test_order(self): self.r["production-order"]["backupPerformed"]=True;self.reject()
    def test_unknown(self): self.r["production-progress"]["actualArticleCompletion"]["percent"]=0;self.reject()
    def test_dashboard(self): self.r["dashboard"]["engines"]=2;self.reject()
    def test_remaining(self): self.s["remaining"][0]["status"]="approved";self.reject()
    def test_readonly(self):
        paths=[ROOT/"management"/n for n in ("preparation-final-review.json","p01-tasks.json","release-criteria.json")];before=[p.read_bytes() for p in paths];self.check();self.assertEqual(before,[p.read_bytes() for p in paths])
if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--reports",type=Path,required=True);parser.add_argument("--browser",type=Path,required=True);ARGS,extra=parser.parse_known_args();unittest.main(argv=[__file__]+extra)
