import importlib.util
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("scope",ROOT/"scripts/data/db-registration-scope.py")
A=importlib.util.module_from_spec(spec);spec.loader.exec_module(A)
class Scope(unittest.TestCase):
    def setUp(self):self.x=A.inputs()
    def review(self):return A.evaluate(**self.x)
    def test_real(self):
        v=self.review();self.assertEqual((v["datasetTypes"],v["requiredFacts"],v["optionalFacts"],v["realRecords"]),(40,335,203,0));self.assertIsNone(v["approvedRecordTotal"])
    def test_missing_type(self):
        self.x["c"]["types"].pop()
        with self.assertRaisesRegex(ValueError,"TYPE_COUNT"):self.review()
    def test_type_order(self):
        self.x["c"]["types"].reverse()
        with self.assertRaisesRegex(ValueError,"TYPE_SCOPE"):self.review()
    def test_fake_id(self):
        self.x["c"]["types"][0]["targetRecordIds"]=["fixture"]
        with self.assertRaisesRegex(ValueError,"RECORD_APPROVAL"):self.review()
    def test_fake_count(self):
        self.x["c"]["types"][0]["candidateRecordCount"]=0
        with self.assertRaisesRegex(ValueError,"RECORD_APPROVAL"):self.review()
    def test_approved_total(self):
        self.x["c"]["approvedRecordTotal"]=1
        with self.assertRaisesRegex(ValueError,"TOTAL_APPROVAL"):self.review()
    def test_real_records(self):
        self.x["datasets"]["classes"]["records"].append({})
        with self.assertRaisesRegex(ValueError,"REAL_RECORDS"):self.review()
    def test_missing_field(self):
        self.x["c"]["types"][0]["requiredFields"].pop()
        with self.assertRaisesRegex(ValueError,"FIELD_DEFINITION"):self.review()
    def test_schema_drift(self):
        self.x["schemas"]["classes"]["allOf"][1]["properties"]["records"]["items"]["properties"]["facts"]["required"].pop()
        with self.assertRaisesRegex(ValueError,"SCHEMA_FIELDS"):self.review()
    def test_wrong_reference(self):
        x=next(v for v in self.x["c"]["types"][0]["optionalFields"] if v["referenceTargets"]);x["referenceTargets"]=["classes"]
        with self.assertRaisesRegex(ValueError,"REFERENCE_TARGET"):self.review()
    def test_known_flag(self):
        self.x["c"]["types"][7]["requiredFields"][0]["knownRequired"]=False
        with self.assertRaisesRegex(ValueError,"KNOWN_REQUIRED"):self.review()
    def test_wrong_source(self):
        self.x["c"]["types"][0]["sourceCandidates"].append("SRC-99")
        with self.assertRaisesRegex(ValueError,"SOURCE_MAPPING"):self.review()
    def test_wrong_api(self):
        self.x["c"]["types"][0]["apiCandidateEndpointIds"]=[]
        with self.assertRaisesRegex(ValueError,"API_MAPPING"):self.review()
    def test_source_approval(self):
        self.x["sources"]["sources"][0]["permissionStatus"]="approved"
        with self.assertRaisesRegex(ValueError,"SOURCE_APPROVAL"):self.review()
    def test_game_approval(self):
        self.x["c"]["approvedGameVersion"]="2.2.6_1"
        with self.assertRaisesRegex(ValueError,"VERSION_APPROVAL"):self.review()
    def test_mythic_identity(self):
        self.x["c"]["types"][7]["recordIdentityRule"]="review_identity_before_uuid"
        with self.assertRaisesRegex(ValueError,"IDENTITY"):self.review()
    def test_readonly(self):
        p=ROOT/"management/db-registration-scope.json";before=p.read_bytes();self.review();self.assertEqual(before,p.read_bytes())
if __name__=="__main__":
    unittest.main()
