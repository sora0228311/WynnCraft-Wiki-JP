"""E-05 isolated 40-schema integration; no writes or live acquisition."""
import copy, hashlib, importlib.util, json, os, subprocess, sys, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('ingestion',ROOT/'tests/data/test_ingestion.py')
T=importlib.util.module_from_spec(spec);spec.loader.exec_module(T)
def digest(ds):
    p=subprocess.run(['node','--input-type=module','-e',"import {canonical} from './scripts/data/database-review.mjs';import {createHash} from 'node:crypto';import {readFileSync} from 'node:fs';console.log(createHash('sha256').update(canonical(JSON.parse(readFileSync(0,'utf8')))).digest('hex'))"],input=json.dumps(ds),text=True,capture_output=True,cwd=ROOT,check=True)
    return p.stdout.strip()
def run(before,after,extra=None,**overrides):
    meta=dict(acquisitionStatus='complete',sameScopeConfirmed=True,source='E05SYNTH',reason='isolated review',maxChanges=100,baseDigest=digest(before))
    meta.update(overrides)
    p=subprocess.run(['node',str(ROOT/'scripts/data/database-update-candidates.mjs')],input=json.dumps(dict(before=before,after=after,meta=meta,**(extra or {}))),text=True,capture_output=True,cwd=ROOT,env={**os.environ,'WIKI_PYTHON':sys.executable},timeout=180)
    return p.returncode,json.loads(p.stdout)
class TestUpdateCandidates(unittest.TestCase):
    def test_review(self):
        hashes=T.state_hash()
        rs=[T.record(k,i+1) for i,k in enumerate(T.TYPES)]
        w=next(r for r in rs if r['datasetType']=='weapons')
        w['fields']=[T.field('requiredLevel',10,'level','manual'),T.field('rarity','Mythic')]
        r=T.report(*rs);self.assertTrue(r['ok'],r)
        before=T.baseline()
        for d in before:
            d['purpose']='test_fixture';d['datasetRevision']=1;d['updatedAt']='2026-12-04T09:00:00Z'
            d['records']=[x['record'] for x in r['candidates'] if x['datasetType']==d['datasetType']]
        after=copy.deepcopy(before)
        w=next(d for d in after if d['datasetType']=='weapons')
        w['records'][0]['facts']['requiredLevel']['value']=12;w['records'][0]['revision']+=1;w['datasetRevision']+=1
        code,p=run(before,after);self.assertEqual(code,0,p);self.assertEqual(len(p['byDataset']),40);self.assertEqual(p['counts']['changed'],1)
        self.assertIn('PROTECTED_CHANGE',p['blockers']);self.assertFalse(p['writeAllowed']);self.assertFalse(p['publicationAllowed']);self.assertEqual(p['reviewStatus'],'hold')
        self.assertEqual(p['candidates'][0]['kind'],'change')
        spec=importlib.util.spec_from_file_location('impact',ROOT/'tests/data/test_update_impact.py');U=importlib.util.module_from_spec(spec);spec.loader.exec_module(U)
        code,p=run(before,after,extra=dict(history=[],impactMeta=U.meta(),articleItems=None));self.assertEqual(code,0,p);self.assertEqual(len(p['history']),1);self.assertEqual(p['impact']['counts']['changed'],1)
        code,q=run(before,after,extra=dict(history=p['history'],impactMeta=None,articleItems=None));self.assertEqual(code,0,q);self.assertEqual(q['history'],p['history'])
        bad=copy.deepcopy(p['history']);bad[0]['digest']='bad';code,q=run(before,after,extra=dict(history=bad,impactMeta=None,articleItems=None));self.assertNotEqual(code,0);self.assertEqual(q['candidates'],[])
        for status in ('failed','partial','unknown'):
            code,p=run(before,[],acquisitionStatus=status);self.assertNotEqual(code,0);self.assertEqual(p['candidates'],[])
        code,p=run(before,[],sameScopeConfirmed=False);self.assertNotEqual(code,0);self.assertEqual(p['candidates'],[])
        code,p=run(before,after,baseDigest='0'*64);self.assertNotEqual(code,0);self.assertEqual(p['candidates'],[])
        self.assertEqual(hashes,T.state_hash())
    def test_new_and_missing(self):
        before=T.baseline()
        for d in before:
            d['purpose']='test_fixture';d['datasetRevision']=1;d['updatedAt']='2026-12-04T09:00:00Z'
        after=copy.deepcopy(before)
        r=T.report(T.record());self.assertTrue(r['ok'],r)
        w=next(d for d in after if d['datasetType']=='weapons');w['records']=[r['candidates'][0]['record']];w['datasetRevision']+=1
        code,p=run(before,after);self.assertEqual(code,0,p);self.assertEqual(p['counts']['added'],1);self.assertEqual(p['candidates'][0]['kind'],'new')
        later=copy.deepcopy(after);w=next(d for d in later if d['datasetType']=='weapons');w['records']=[];w['datasetRevision']+=1
        code,p=run(after,later);self.assertEqual(code,0,p);self.assertEqual(p['candidates'][0]['kind'],'missing_candidate');self.assertIn('DELETION_CANDIDATE',p['blockers'])
if __name__=='__main__':unittest.main(verbosity=2)
