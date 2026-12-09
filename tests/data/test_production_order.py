import importlib.util
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("production_order",ROOT/"scripts/data/production-order.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class OrderTest(unittest.TestCase):
    def setUp(self):
        self.p=m.load("management/production-order.json")
        self.d=m.load("management/db-registration-scope.json")
        self.a=m.load("management/article-scope.json")
    def check(self):
        return m.validate(self.p,self.d,self.a)
    def reject(self):
        with self.assertRaises((ValueError,KeyError)):
            self.check()
    def test_valid(self):
        r=self.check();self.assertEqual(r["databaseTypes"],40);self.assertEqual(r["articleTopics"],65);self.assertEqual(r["articleUnits"],140)
    def test_missing_edge(self):
        self.p["edges"].pop();self.reject()
    def test_required_optional_swap(self):
        e=next(x for x in self.p["edges"] if x["requiredFields"]);e["optionalFields"].append(e["requiredFields"].pop());self.reject()
    def test_group_split(self):
        g=next(x for x in self.p["groups"] if len(x["members"])>1);g["members"].pop();self.reject()
    def test_missing_self_cycle(self):
        g=next(x for x in self.p["groups"] if x["cycle"]);g["cycle"]=False;self.reject()
    def test_bad_group_edge(self):
        g=next(x for x in self.p["groups"] if x["prerequisites"]);g["prerequisites"]=[];self.reject()
    def test_bad_optional(self):
        g=next(x for x in self.p["groups"] if x["optionalTargetGroups"]);g["optionalTargetGroups"]=[];self.reject()
    def test_bad_wave(self):
        self.p["groups"][0]["wave"]+=1;self.reject()
    def test_bad_db_lock(self):
        self.p["groups"][0]["lockKeys"]=[];self.reject()
    def test_approved_group(self):
        self.p["groups"][0]["recordIds"]=["invented"];self.reject()
    def test_missing_topic(self):
        self.p["articleTopics"].pop();self.reject()
    def test_missing_unit(self):
        self.p["articleTopics"][0]["units"].pop();self.reject()
    def test_bad_article_wave(self):
        self.p["articleTopics"][0]["wave"]+=1;self.reject()
    def test_bad_dependency(self):
        t=next(x for x in self.p["articleTopics"] if x["prerequisiteGroups"]);t["prerequisiteGroups"]=[];self.reject()
    def test_duplicate_path_lock(self):
        t=next(x for x in self.p["articleTopics"] if "path:docs/items/index.md" in x["lockKeys"]);t["lockKeys"].remove("path:docs/items/index.md");self.reject()
    def test_overlap_lock(self):
        t=next(x for x in self.p["articleTopics"] if any(k.startswith("overlap:") for k in x["lockKeys"]));t["lockKeys"]=[k for k in t["lockKeys"] if not k.startswith("overlap:")];self.reject()
    def test_new_path_hold(self):
        u=next(u for t in self.p["articleTopics"] for u in t["units"] if u["path"] is None);u["path"]="docs/guide/fake.md";self.reject()
    def test_auto_merge(self):
        self.p["concurrency"]["automaticMerge"]=True;self.reject()
    def test_parallel_approval(self):
        self.p["concurrency"]["parallelLimit"]=2;self.reject()
    def test_backup_claim(self):
        self.p["backup"]["actualBackupPerformed"]=True;self.reject()
    def test_backup_missing_gate(self):
        self.p["backup"]["requiredBeforeProduction"]=[];self.reject()
    def test_publication(self):
        self.p["restrictions"]["articlePublicationAllowed"]=True;self.reject()
    def test_approved_total(self):
        self.p["approvedArticleTotal"]=140;self.reject()
    def test_readonly(self):
        paths=[ROOT/"management"/x for x in ("production-order.json","db-registration-scope.json","article-scope.json")];before=[p.read_bytes() for p in paths];self.check();self.assertEqual(before,[p.read_bytes() for p in paths])
if __name__=="__main__":
    unittest.main()
