"""Exercise baseline ledger and reject incorrect counts or dependency graphs."""
import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import unittest
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("audit",ROOT/"scripts/data/implementation-audit.py")
A=importlib.util.module_from_spec(spec);spec.loader.exec_module(A)
class Audit(unittest.TestCase):
    def setUp(self):
        self.t=A.load(ROOT/"management/tasks.json");self.p=A.load(ROOT/"management/progress.json");self.r=A.load(ROOT/"management/release-criteria.json")
        self.paths=set(subprocess.check_output(["git","ls-files","-z"],cwd=ROOT).decode().split("\0"))
    def audit(self):
        return A.reconcile(self.t,self.p,self.r,self.paths)
    def test_real_ledger(self):
        rows=self.audit();self.assertEqual(len(rows),50);self.assertEqual(len({x["id"] for x in rows}),50)
        self.assertEqual(sum(x["scope"]=="必須" for x in rows),41)
    def test_specs(self):
        g,o=A.specs((ROOT/"AGENTS.md").read_text(encoding="utf-8"));self.assertEqual((len(g),sum(g.values()),len(o),sum(o.values())),(9,3714,13,3143))
    def test_duplicate(self):
        self.t["tasks"][1]["id"]=self.t["tasks"][0]["id"]
        with self.assertRaisesRegex(ValueError,"TASK_IDS"):self.audit()
    def test_scope(self):
        self.r["taskClassifications"][0]["scope"]="任意"
        with self.assertRaisesRegex(ValueError,"SCOPE"):self.audit()
    def test_stale(self):
        self.p["taskProgress"]["completion"]["numerator"]+=1
        with self.assertRaisesRegex(ValueError,"TOTAL"):self.audit()
    def test_stale_scope_progress(self):
        self.p["release"]["optionalTaskCompletion"]={"numerator":1,"denominator":3,"percent":33.3}
        with self.assertRaisesRegex(ValueError,"SCOPE_PROGRESS"):self.audit()
    def test_cycle(self):
        self.t["tasks"][0]["dependencies"]=[self.t["tasks"][0]["id"]]
        with self.assertRaisesRegex(ValueError,"DEPENDENCY"):self.audit()
    def test_missing_path_reported(self):
        self.t["tasks"][0]["relatedPaths"]=["management/nonexistent-audit-fixture"]
        self.assertEqual(self.audit()[0]["missingPaths"],["management/nonexistent-audit-fixture"])
    def test_readonly(self):
        before=(ROOT/"management/tasks.json").read_bytes();self.audit();self.assertEqual(before,(ROOT/"management/tasks.json").read_bytes())
if __name__=="__main__":unittest.main()
