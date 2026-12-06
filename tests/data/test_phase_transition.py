"""Test phase decision against real inventory, including adversarial changes."""
import argparse
import copy
import importlib.util
import json
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("phase",ROOT/"scripts/data/phase-transition.py")
A=importlib.util.module_from_spec(spec);spec.loader.exec_module(A)
parser=argparse.ArgumentParser()
parser.add_argument("--inventory",type=Path,required=True)
args,rest=parser.parse_known_args()
class Transition(unittest.TestCase):
    def setUp(self):
        self.plan=A.load(ROOT/"management/phase-transition.json")
        self.tasks=A.load(ROOT/"management/tasks.json")
        self.progress=A.load(ROOT/"management/progress.json")
        self.criteria=A.load(ROOT/"management/release-criteria.json")
        self.inventory=A.load(args.inventory)
    def evaluate(self):
        return A.evaluate(self.plan,self.tasks,self.progress,self.criteria,self.inventory)
    def test_real(self):
        v=self.evaluate()
        self.assertEqual((v["prerequisiteRequiredTasks"],v["articleTopics"],v["datasetTypes"],v["orderedStages"]),(40,65,40,8))
        self.assertFalse(v["registrationAllowed"]);self.assertFalse(v["publicationAllowed"]);self.assertFalse(v["formalReleaseAllowed"])
    def test_prerequisite(self):
        next(x for x in self.tasks["tasks"] if x["id"]=="G-02")["status"]="未着手"
        with self.assertRaisesRegex(ValueError,"PREREQUISITES"):self.evaluate()
    def test_publication(self):
        self.plan["baselinePublication"]["conclusion"]="failure"
        with self.assertRaisesRegex(ValueError,"PUBLICATION_EVIDENCE"):self.evaluate()
    def test_quality(self):
        self.inventory["quality"]["totals"]["unconfirmed"]=0
        with self.assertRaisesRegex(ValueError,"QUALITY"):self.evaluate()
    def test_security(self):
        self.inventory["security"][0]["severity"]="block"
        with self.assertRaisesRegex(ValueError,"SECURITY"):self.evaluate()
    def test_release_gate(self):
        self.criteria["gates"]["groups"][0]["conditions"][0]["status"]="合格"
        with self.assertRaisesRegex(ValueError,"RELEASE_GATES"):self.evaluate()
    def test_total(self):
        self.plan["articleTotal"]=65
        with self.assertRaisesRegex(ValueError,"UNKNOWN_TOTALS"):self.evaluate()
    def test_article_approval(self):
        self.plan["articleCategories"][0]["approvedArticleIds"]=["fixture"]
        with self.assertRaisesRegex(ValueError,"ARTICLE_APPROVAL"):self.evaluate()
    def test_records(self):
        self.inventory["databases"][0]["records"]=1
        with self.assertRaisesRegex(ValueError,"UNEXPECTED_RECORDS"):self.evaluate()
    def test_order(self):
        self.plan["order"][0]["dependencies"]=["P-08"]
        with self.assertRaisesRegex(ValueError,"ORDER_DEPENDENCIES"):self.evaluate()
    def test_coverage(self):
        self.plan["order"][1]["datasetSpecItems"].pop()
        with self.assertRaisesRegex(ValueError,"ORDER_COVERAGE"):self.evaluate()
    def test_no_approval(self):
        for field in ("registrationAllowed","publicationAllowed","formalReleaseAllowed","automaticApproval","periodicExecutionAllowed","externalAcquisitionAllowed"):
            with self.subTest(field=field):
                self.plan[field]=True
                with self.assertRaisesRegex(ValueError,"APPROVAL_BOUNDARY"):self.evaluate()
                self.plan[field]=False
    def test_evidence(self):
        self.inventory["tasks"][0]["missingPaths"]=["missing-fixture"]
        with self.assertRaisesRegex(ValueError,"EVIDENCE"):self.evaluate()
    def test_readonly(self):
        paths=[ROOT/"management"/x for x in ("tasks.json","progress.json","release-criteria.json","phase-transition.json")]
        before=[x.read_bytes() for x in paths];self.evaluate();self.assertEqual(before,[x.read_bytes() for x in paths])
if __name__=="__main__":
    unittest.main(argv=[__file__,*rest])
