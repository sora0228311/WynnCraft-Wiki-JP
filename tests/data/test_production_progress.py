import importlib.util
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("production_progress",ROOT/"scripts/data/production-progress.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class ProgressTest(unittest.TestCase):
    def setUp(self):
        self.names=("production-tasks.json","production-order.json","db-registration-scope.json","article-scope.json","tasks.json","p01-tasks.json")
        self.args=[m.load("management/"+x) for x in self.names];self.p=self.args[0]
    def check(self): return m.review(*self.args)
    def reject(self):
        with self.assertRaises((ValueError,KeyError)): self.check()
    def test_valid(self):
        r=self.check();self.assertEqual(r["planningInventory"]["articleUnits"],140);self.assertIsNone(r["actualArticleCompletion"]["percent"]);self.assertEqual(r["legacy"]["total"],50)
    def test_false_completion(self):
        self.p["units"][0]["status"]="完了";self.reject()
    def test_false_approval(self):
        self.p["groups"][0]["approval"]="approved";self.reject()
    def test_false_id(self):
        self.p["types"][0]["approvedIds"]=["fake"];self.reject()
    def test_false_evidence(self):
        self.p["topics"][0]["evidence"]=["fake"];self.reject()
    def test_duplicate(self):
        self.p["units"][1]["id"]=self.p["units"][0]["id"];self.reject()
    def test_missing_unit(self):
        self.p["units"].pop();self.reject()
    def test_missing_db(self):
        self.p["types"].pop();self.reject()
    def test_missing_group(self):
        self.p["groups"].pop();self.reject()
    def test_missing_topic(self):
        self.p["topics"].pop();self.reject()
    def test_wrong_dep(self):
        self.p["units"][0]["dependencies"]=["fake"];self.reject()
    def test_wrong_lock(self):
        self.p["units"][0]["lockKeys"]=[];self.reject()
    def test_wrong_wave(self):
        self.p["groups"][0]["wave"]+=1;self.reject()
    def test_wrong_parent(self):
        self.p["types"][0]["parentId"]="fake";self.reject()
    def test_legacy(self):
        self.args[4]["tasks"].pop();self.reject()
    def test_prep(self):
        progress=self.args[5]["progress"]
        progress["completed"]=(progress["completed"]+1)%9
        self.reject()
    def test_prep_six_seven_eight(self):
        import copy
        for completed in (6,7,8):
            with self.subTest(completed=completed):
                args=copy.deepcopy(self.args)
                for i,t in enumerate(args[5]["tasks"]):
                    t["status"]="完了" if i<completed else "未着手"
                args[5]["progress"]={"completed":completed,"total":8,"percent":completed/8*100,"next":f"P-01-{completed+1:02d}" if completed<8 else None}
                self.assertEqual(m.review(*args)["preparation"]["completed"],completed)
                for bad in ({"completed":(completed+1)%9},{"total":9},{"percent":-1}):
                    changed=copy.deepcopy(args)
                    changed[5]["progress"].update(bad)
                    with self.assertRaisesRegex(ValueError,"PREP_RATE"):
                        m.review(*changed)
    def test_unknown_not_zero(self):
        self.p["actualArticleCompletion"]["percent"]=0;self.reject()
    def test_unknown_denominator(self):
        self.p["actualRecordCompletion"]["denominator"]=40;self.reject()
    def test_false_aggregate(self):
        self.p["planningInventory"]["articleUnits"]=139;self.reject()
    def test_shared_paths(self):
        self.p["sharedExistingPaths"]=[];self.reject()
    def test_restrictions(self):
        self.p["restrictions"]["registrationAllowed"]=True;self.reject()
    def test_read_only(self):
        paths=[ROOT/"management"/n for n in self.names];before=[p.read_bytes() for p in paths];self.check();self.assertEqual(before,[p.read_bytes() for p in paths])
if __name__=="__main__": unittest.main()
