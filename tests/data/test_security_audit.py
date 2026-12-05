import importlib.util,json,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('audit',ROOT/'scripts/data/security-audit.py');S=importlib.util.module_from_spec(spec);spec.loader.exec_module(S)
class TestSecurity(unittest.TestCase):
    def test_secret(self):
        a=S.Audit();fake='gh'+'p_'+'Z'*36;a.text('fake.md',fake)
        r=a.report();self.assertEqual(r['status'],'blocked');self.assertNotIn(fake,json.dumps(r));self.assertNotIn('fake.md',json.dumps(r))
    def test_markup(self):
        for html in ('<img onerror="alert(1)">','<a href="java&#x09;script:alert(1)">x</a>','<script src="https://example.invalid/a.js"></script>','<iframe srcdoc="x"></iframe>'):
            a=S.Audit();S.Markup(a,'index.html').feed(html);self.assertEqual(a.report()['status'],'blocked')
        a=S.Audit();S.Markup(a,'index.html').feed('<a href="https://example.invalid/">ok</a><script src="assets/app.js"></script>');self.assertEqual(a.report()['status'],'pass')
    def test_site(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);(p/'index.html').write_text('<h1>ok</h1>');a=S.Audit();S.inspect_site(a,p);self.assertEqual(a.report()['status'],'pass')
            (p/'private.pem').write_text('fixture');a=S.Audit();S.inspect_site(a,p);self.assertEqual(a.report()['status'],'blocked')
    def test_permissions(self):
        good=(ROOT/'.github/workflows/pages.yml').read_text();a=S.Audit();S.inspect_workflow(a,'.github/workflows/pages.yml',good);self.assertNotEqual(a.report()['status'],'blocked')
        for bad in (good.replace('contents: read','contents: write',1),good.replace('actions/checkout@v4','unknown/checkout@v1'),good.replace('persist-credentials: false','persist-credentials: true'),good.replace('workflow_dispatch:','schedule:')):
            a=S.Audit();S.inspect_workflow(a,'.github/workflows/pages.yml',bad);self.assertEqual(a.report()['status'],'blocked')
if __name__=='__main__':unittest.main(verbosity=2)
