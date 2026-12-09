import copy
import importlib.util
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("article_scope",ROOT/"scripts/data/article-scope.py")
m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
class ScopeTest(unittest.TestCase):
    def setUp(self):
        self.s=m.load("management/article-scope.json")
        self.r=m.load("management/release-criteria.json")
        self.d=m.load("management/db-registration-scope.json")
    def check(self):
        return m.review(self.s,self.r,self.d)
    def topic(self):
        return self.s["categories"][0]["topics"][0]
    def reject(self):
        with self.assertRaises((ValueError,KeyError)):
            self.check()
    def test_valid(self):
        self.assertEqual(self.check()["topics"],65)
    def test_missing_category(self):
        self.s["categories"].pop(); self.reject()
    def test_missing_topic(self):
        self.s["categories"][0]["topics"].pop(); self.reject()
    def test_duplicate_topic(self):
        self.s["categories"][0]["topics"][1]["scopeKey"]=self.topic()["scopeKey"]; self.reject()
    def test_wrong_title(self):
        self.topic()["topic"]="wrong"; self.reject()
    def test_approved_total(self):
        self.s["articleTotal"]=65; self.reject()
    def test_candidate_count(self):
        self.topic()["candidateArticleCount"]=1; self.reject()
    def test_approval(self):
        self.topic()["approval"]="approved"; self.reject()
    def test_id(self):
        self.topic()["candidateUnits"][0]["articleId"]="fake"; self.reject()
    def test_permission(self):
        self.s["restrictions"]["articlePublicationAllowed"]=True; self.reject()
    def test_missing_permission(self):
        del self.s["restrictions"]["registrationAllowed"]; self.reject()
    def test_wrong_path(self):
        self.topic()["existingPaths"]=["docs/guide/../index.md"]; self.reject()
    def test_bad_template(self):
        self.topic()["templateCandidates"]=["templates/missing.md"]; self.reject()
    def test_bad_db(self):
        self.topic()["databaseDependencies"]=["missing"]; self.reject()
    def test_bad_source(self):
        self.topic()["sourceCandidates"]=["invented"]; self.reject()
    def test_shared(self):
        self.s["sharedExistingPaths"]=[]; self.reject()
    def test_overlap(self):
        self.s["conceptualOverlapCandidates"][0]["scopeKeys"]=["fake","fake2"]; self.reject()
    def test_no_completion(self):
        self.topic()["completionCriteria"]=""; self.reject()
if __name__=="__main__":
    unittest.main()
