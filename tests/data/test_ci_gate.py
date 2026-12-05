"""F-05 isolated negative/positive gates and workflow contract."""
import copy,importlib.util,tempfile,unittest
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('gate',ROOT/'scripts/data/ci-gate.py');G=importlib.util.module_from_spec(spec);spec.loader.exec_module(G)
class TestGate(unittest.TestCase):
    def test_reports(self):
        q=dict(publicationAllowed=False,writeAllowed=False,automatedInspectionCompleted=True,totals=dict(error=0,warning=0,hold=0,unconfirmed=242),counts=dict(datasetTypes=40,publicationChanges=0))
        r=dict(externalFetched=False,writeAllowed=False,publicationAllowed=False,pages=80,issues=[])
        v=dict(version='ver.0.133.0',historyEntries=133,historicalGaps=[],writeAllowed=False,publicationAllowed=False)
        self.assertEqual(G.evaluate(q,r,v)['unconfirmed'],242)
        for key in ('error','warning','hold'):
            bad=copy.deepcopy(q);bad['totals'][key]=1
            with self.assertRaisesRegex(ValueError,'QUALITY_BLOCK'):G.evaluate(bad,r,v)
        with self.assertRaisesRegex(ValueError,'REFERENCE_BLOCK'):G.evaluate(q,{**r,'issues':[{'code':'ANCHOR_NOT_FOUND'}]},v)
        with self.assertRaisesRegex(ValueError,'VERSION_BLOCK'):G.evaluate(q,r,{**v,'historicalGaps':['ver.0.2.0']})
        with self.assertRaisesRegex(ValueError,'QUALITY_REPORT'):G.evaluate({**q,'publicationAllowed':True},r,v)
    def test_site(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);p=root/'index.html';p.write_text('<html>ok</html>',encoding='utf-8')
            before=p.read_bytes();self.assertEqual(G.scan(root),1);self.assertEqual(p.read_bytes(),before)
            p.write_text('F05SYNTH',encoding='utf-8')
            with self.assertRaisesRegex(ValueError,'FIXTURE_OR_PRIVATE_CONTENT'):G.scan(root)
            p.write_bytes(before);(root/'d04-test').mkdir()
            with self.assertRaisesRegex(ValueError,'FIXTURE_PATH'):G.scan(root)
    def test_workflow_contract(self):
        def load(name):return yaml.load((ROOT/'.github/workflows'/name).read_text(encoding='utf-8'),Loader=yaml.BaseLoader)
        p=load('pages.yml');w=load('wiki-checks.yml');j=p['jobs']
        self.assertEqual(set(p['on']),{'push','pull_request','workflow_dispatch'})
        self.assertEqual(p['permissions'],{'contents':'read'});self.assertEqual(w['permissions'],{'contents':'read'})
        self.assertEqual(set(w['on']),{'workflow_call'});self.assertEqual(j['checks']['uses'],'./.github/workflows/wiki-checks.yml')
        self.assertEqual(j['build']['needs'],'checks');self.assertEqual(j['deploy']['needs'],'build')
        self.assertEqual(j['build']['permissions'],{'contents':'read','pages':'read'})
        self.assertEqual(j['deploy']['permissions'],{'pages':'write','id-token':'write'})
        for n in ('build','deploy'):
            self.assertIn("github.ref == 'refs/heads/main'",j[n]['if']);self.assertNotIn('always()',j[n]['if']);self.assertIn('timeout-minutes',j[n])
        self.assertEqual(p['concurrency']['cancel-in-progress'],'false')
        self.assertTrue(any(s.get('uses')=='actions/download-artifact@v4' and s.get('with',{}).get('name')=='verified-wiki-site' for s in j['build']['steps']))
        self.assertTrue(any('sha256sum -c site.tar.sha256' in s.get('run','') for s in j['build']['steps']))
        self.assertTrue(any(s.get('uses')=='actions/upload-artifact@v4' and s.get('with',{}).get('name')=='verified-wiki-site' for s in w['jobs']['verify']['steps']))
        self.assertFalse(any('mkdocs build' in s.get('run','') for s in j['build']['steps']))
        self.assertTrue(any(s.get('uses')=='actions/deploy-pages@v4' for s in j['deploy']['steps']))
        self.assertTrue(any('ci-gate.py --site site' in s.get('run','') for s in j['build']['steps']))
        self.assertTrue(all('continue-on-error' not in s for s in w['jobs']['verify']['steps']))
        self.assertTrue(any(s.get('name')=='Read-only release gate' for s in w['jobs']['verify']['steps']))
if __name__=='__main__':unittest.main(verbosity=2)
