import importlib.util
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("versions",ROOT/"scripts/data/game-version-policy.py")
A=importlib.util.module_from_spec(spec);spec.loader.exec_module(A)
class Versions(unittest.TestCase):
    def setUp(self):
        self.c,self.s,self.a,self.l=[A.load(ROOT/"management"/x) for x in ("game-version-policy.json","source-policy.json","api-endpoints.json","p01-tasks.json")]
    def review(self):
        return A.evaluate(self.c,self.s,self.a,self.l)
    def test_real(self):
        v=self.review();self.assertEqual(v["gameCandidate"],"2.2.6_1");self.assertIsNone(v["approvedGameVersion"]);self.assertFalse(v["publicationAllowed"])
    def test_numeric_hotfix_order(self):
        self.assertEqual(A.classify_version("2.2.6","2.2.6_1"),"older")
        self.assertEqual(A.classify_version("2.2.6_10","2.2.6_2"),"newer")
        self.assertEqual(A.classify_version("2.2.6_1","2.2.6_1"),"same_label")
        self.assertEqual(A.classify_version("2.2.10","2.2.6_1"),"newer")
    def test_unknown(self):
        self.assertEqual(A.classify_version(None,"2.2.6_1"),"unknown")
        self.assertEqual(A.classify_version("2.2.6",None),"unknown")
    def test_non_game_labels(self):
        for v in ("v3.7.2","ver.0.142.0","2.2.6_0","2.2.06","2.2.6_01","2.2.6-beta","2.2.6\n"):
            self.assertEqual(A.classify_version(v,"2.2.6_1"),"unrecognized")
    def test_target_approval(self):
        self.c["game"]["approvedTarget"]="2.2.6_1"
        with self.assertRaisesRegex(ValueError,"GAME_APPROVAL"):self.review()
    def test_live_guess(self):
        self.c["game"]["observedLiveVersion"]="2.2.6_1"
        with self.assertRaisesRegex(ValueError,"GAME_APPROVAL"):self.review()
    def test_mismatched_candidate(self):
        self.c["game"]["targetCandidate"]="2.2.7"
        with self.assertRaisesRegex(ValueError,"CANDIDATE_RELATION"):self.review()
    def test_evidence_date(self):
        self.c["game"]["evidence"][0]["date"]="2026-12-08"
        with self.assertRaisesRegex(ValueError,"GAME_EVIDENCE"):self.review()
    def test_evidence_url(self):
        self.c["game"]["evidence"][0]["url"]="https://wynncraft.com.example.invalid/news"
        with self.assertRaisesRegex(ValueError,"GAME_EVIDENCE"):self.review()
    def test_no_cross_version(self):
        self.c["rules"]["crossVersionCarryForward"]=True
        with self.assertRaisesRegex(ValueError,"APPROVAL_BOUNDARY"):self.review()
    def test_source_permission(self):
        self.s["sources"][3]["acquisitionAllowed"]=True
        with self.assertRaisesRegex(ValueError,"SOURCE_PERMISSION"):self.review()
    def test_api_not_game(self):
        self.c["api"]["major"]="2.2.6"
        with self.assertRaisesRegex(ValueError,"API_METADATA"):self.review()
    def test_client_exact_unknown(self):
        self.c["minecraft"]["exactLatestClient"]="1.21.11"
        with self.assertRaisesRegex(ValueError,"MINECRAFT_METADATA"):self.review()
    def test_readonly(self):
        paths=[ROOT/"management"/x for x in ("game-version-policy.json","source-policy.json","api-endpoints.json","p01-tasks.json")]
        before=[p.read_bytes() for p in paths];self.review();self.assertEqual(before,[p.read_bytes() for p in paths])
if __name__=="__main__":
    unittest.main()
