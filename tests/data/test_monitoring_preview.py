import copy,importlib.util,json,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sp=importlib.util.spec_from_file_location("monitor",ROOT/"scripts/data/monitoring-preview.py");m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
class Preview(unittest.TestCase):
    def setUp(self):
        self.c=m.read_json(ROOT/"management/monitoring-preview.json");self.s=m.read_json(ROOT/"management/source-policy.json")
        self.e=dict(jobId="MON-02",event="DB_CHANGE",observation="a"*64,observedAt="2026-12-09T09:00:00+09:00",status="success",count=2,attempts=1,elapsedSeconds=1)
        self.f=dict(synthetic=True,events=[self.e],seen=[])
    def check(self):return m.preview(self.c,self.s,self.f)
    def reject(self):
        with self.assertRaises((ValueError,KeyError,TypeError)):self.check()
    def test_valid(self):
        v=self.check();self.assertEqual(v["activeJobs"],0);self.assertEqual(v["actualNotifications"],0);self.assertEqual(v["preview"][0]["disposition"],"candidate");self.assertTrue(all(v[k] is False for k in m.FLAGS))
    def test_time(self):
        v=self.check()["preview"][0];self.assertEqual(v["observedUtc"],"2026-12-09T00:00:00+00:00");self.assertEqual(v["observedJst"],"2026-12-09T09:00:00+09:00")
    def test_duplicate(self):
        self.f["events"].append(copy.deepcopy(self.e));self.assertEqual([x["disposition"] for x in self.check()["preview"]],["candidate","duplicate"])
    def test_history(self):
        self.f["seen"]=[self.check()["preview"][0]["key"]];self.assertEqual(self.check()["preview"][0]["disposition"],"duplicate")
    def test_conflicting_observation(self):
        self.f["events"].append(dict(self.e,count=3));self.reject()
    def test_no_change(self):
        self.e.update(event="NO_CHANGE",count=0);self.assertEqual(self.check()["preview"][0]["disposition"],"suppressed")
    def test_skipped(self):
        self.e.update(event="RUN_STATUS",status="skipped",count=0,attempts=0,elapsedSeconds=0);self.assertEqual(self.check()["preview"][0]["disposition"],"skipped")
    def test_partial(self):
        self.e["status"]="partial";self.assertEqual(self.check()["preview"][0]["disposition"],"review")
    def test_stops(self):
        for change in ({"status":"failure"},{"status":"timeout"},{"status":"conflict"},{"attempts":3},{"elapsedSeconds":61},{"count":101},{"event":"LARGE_CHANGE"}):
            with self.subTest(change=change):
                self.f["events"]=[dict(self.e,**change)];v=self.check();self.assertTrue(v["stopRequired"]);self.assertEqual(v["preview"][0]["disposition"],"stop")
    def test_enabled(self):
        self.c["jobs"][0]["enabled"]=True;self.reject()
    def test_schedule(self):
        self.c["jobs"][0]["schedule"]="daily";self.reject()
    def test_channel(self):
        self.c["jobs"][0]["notificationChannel"]="discord";self.reject()
    def test_flags(self):
        for k in m.FLAGS:
            with self.subTest(k=k):
                self.c[k]=True;self.reject();self.c[k]=False
    def test_permissions(self):
        self.s["sources"][0]["permissionStatus"]="approved";self.reject()
    def test_live_input(self):
        self.f["synthetic"]=False;self.reject()
    def test_extra_secret(self):
        self.e["secret"]="E07SYNTH_PRIVATE";self.reject()
    def test_observation(self):
        self.e["observation"]="token";self.reject()
    def test_bounds(self):
        self.f["events"]=[self.e]*101;self.reject()
    def test_invalid_count(self):
        self.e["count"]=True;self.reject()
    def test_invalid_time(self):
        self.e["observedAt"]="2026-12-09";self.reject()
    def test_wrong_event(self):
        self.e["event"]="DEPLOY_FAILURE";self.reject()
    def test_wrong_adapter(self):
        self.c["jobs"][0]["adapter"]="../secret";self.reject()
    def test_not_run_count(self):
        self.e["status"]="not_run";self.reject()
    def test_readonly(self):
        before=copy.deepcopy((self.c,self.s,self.f));self.check();self.assertEqual(before,(self.c,self.s,self.f))
    def test_duplicate_json_key(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/"x.json";p.write_text('{"x":1,"x":2}')
            with self.assertRaises(ValueError):m.read_json(p)
    def test_big_input(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/"x.json";p.write_bytes(b" "*262145)
            with self.assertRaises(ValueError):m.read_json(p)
if __name__=="__main__":unittest.main()
