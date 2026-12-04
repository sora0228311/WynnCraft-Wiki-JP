"""E-03 real CLI and actual 40-schema validation, all data isolated in memory."""
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('e02_test',ROOT/'tests/data/test_ingestion.py')
T=importlib.util.module_from_spec(spec);spec.loader.exec_module(T)
def meta():
    v=lambda s:dict(status='known' if s else 'unknown',value=s)
    return dict(acquisitionStatus='complete',sameScopeConfirmed=True,environment='test',releaseStatus='planned',changeKind='balance',previousGameVersion=v('fixture-A'),gameVersion=v('fixture-B'),apiVersion=v('v3'),minecraftVersion=v(None),wikiVersion=v('ver.0.127.0'),source=dict(kind='test_fixture',url='https://example.invalid/e03',verifiedOn='2026-12-04',permission='review_allowed'),appliedAt=None,maxChanges=100,reason='synthetic only')
def run(before,after,m):
    p=subprocess.run(['node',str(ROOT/'scripts/data/update-impact.mjs')],input=json.dumps(dict(before=before,after=after,meta=m)),text=True,capture_output=True,cwd=ROOT,env={**os.environ,'WIKI_PYTHON':sys.executable},timeout=180)
    return p.returncode,json.loads(p.stdout)
class TestImpact(unittest.TestCase):
    def test_real_cli(self):
        hashes=T.state_hash()
        rs=[T.record(k,i+1) for i,k in enumerate(T.TYPES)]
        w=next(r for r in rs if r['datasetType']=='weapons')
        w['fields']=[T.field('requiredLevel',10,'level','official'),T.field('rarity','Mythic')]
        r=T.report(*rs);self.assertTrue(r['ok'],r)
        ds=T.baseline()
        for d in ds:
            d['purpose']='test_fixture';d['updatedAt']='2026-12-04T09:00:00Z';d['datasetRevision']=1
            d['records']=[x['record'] for x in r['candidates'] if x['datasetType']==d['datasetType']]
        before=copy.deepcopy(ds);after=copy.deepcopy(ds)
        d=next(x for x in after if x['datasetType']=='weapons');d['records'][0]['facts']['requiredLevel']['value']=12;d['records'][0]['revision']+=1;d['datasetRevision']+=1
        code,p=run(before,after,meta());self.assertEqual(code,0,p)
        self.assertEqual(p['counts']['changed'],1);self.assertEqual(p['counts']['impactedRecords'],3)
        self.assertEqual(p['changes'][0]['numeric'][0]['delta'],2)
        self.assertFalse(p['publicationAllowed']);self.assertIn('NOT_GAME_DATA',p['blockers'])
        self.assertEqual(p['counts']['mappedArticles'],0)
        for status in ['failed','partial','unknown']:
            m=meta();m['acquisitionStatus']=status
            code,p=run(before,[],m);self.assertNotEqual(code,0);self.assertEqual(p['changes'],[]);self.assertIsNone(p['counts'])
        bad=copy.deepcopy(after);bad[0]['schemaVersion']='broken';code,p=run(before,bad,meta());self.assertNotEqual(code,0);self.assertEqual(p['changes'],[])
        self.assertEqual(hashes,T.state_hash())
        print('PASS E03 real CLI / 40 datasets / B05 hold / transitive references / source unchanged',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
