"""Offline E-02 unit + integration; no remote calls and no real data writes."""
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('ingest',ROOT/'scripts/data/ingest-candidates.py')
M=importlib.util.module_from_spec(spec);spec.loader.exec_module(M)
TYPES,_=M.metadata()
def baseline():
    return [M.read(ROOT/'data/datasets'/f'{k}.json') for k in TYPES]
def record(k='weapons',i=1):
    r=dict(datasetType=k,id=f'{k}:00000000-0000-4000-8000-{i:012d}',english=f'E02SYNTH {k} {i}',gameVersion=None,minecraftVersion=None,source=dict(kind='test_fixture',title='Synthetic only',url='https://example.invalid/e02',retrievedAt='2026-12-04T09:00:00Z',verifiedOn='2026-12-04',permission='review_allowed',permissionEvidence='synthetic permission only',reliability='primary',publishedOn=None,updatedOn=None,conditions=None),fields=[])
    if k=='translations':
        r['fields']=[field('category','classes'),field('context','synthetic context')]
    if k in ('mythic-items','market-prices'):
        r['fields']=[field('item',dict(datasetType='weapons',id='weapons:00000000-0000-4000-8000-000000000004'))]
    if k=='market-prices':
        r['fields'] += [field('observedAt','2026-12-04T08:00:00Z'),field('priceType','listing')]
    return r
def field(k,v,unit=None,basis='manual'):
    return dict(target=k,fact=dict(state='known',value=v,unit=unit,basis=basis))
def batch(*rs):
    return dict(mode='test_fixture',records=list(rs))
def report(*rs,old=None):
    return M.convert(batch(*rs),baseline() if old is None else old)
def state_hash():
    files=[ROOT/'mkdocs.yml',*(ROOT/'data').rglob('*'),*(ROOT/'docs').rglob('*'),*(ROOT/'management').rglob('*')]
    return {str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in files if p.is_file()}
class TestIngestion(unittest.TestCase):
    def expect_code(self,r,code):
        self.assertFalse(r['ok']);self.assertFalse(r['publicationAllowed']);self.assertEqual(r['candidates'],[]);self.assertEqual(r['errors'][0]['code'],code)
    def test_40_schemas(self):
        for i,k in enumerate(TYPES):
            with self.subTest(k=k):
                r=report(record(k,i+1))
                self.assertTrue(r['ok'],r)
                self.assertFalse(r['publicationAllowed'])
                self.assertEqual(r['candidates'][0]['record']['approval']['status'],'unapproved')
    def test_required_identity_and_observation(self):
        for k in ('mythic-items','market-prices','translations'):
            r=record(k);r['fields']=[]
            self.expect_code(report(r),'REQUIRED_KNOWN_FIELD')
        r=record('market-prices');r['fields'][-1]=field('priceType','unknown')
        self.expect_code(report(r),'SCHEMA_REJECTED')
    def test_zeros(self):
        r=record();r['fields']=[field('requiredLevel',0,'level'),field('tradeable',False),dict(target='rarity',fact=dict(state='unknown')),dict(target='attackSpeed',fact=dict(state='not_applicable'))]
        p=report(r);self.assertTrue(p['ok'],p);f=p['candidates'][0]['record']['facts']
        self.assertEqual(f['requiredLevel']['value'],0);self.assertIs(f['tradeable']['value'],False)
        self.assertEqual(f['rarity']['state'],'unknown');self.assertEqual(f['attackSpeed']['state'],'not_applicable');self.assertEqual(f['weaponType']['state'],'unregistered')
    def test_range_metric(self):
        r=record();r['fields']=[field('damage',{'neutral':dict(state='known',valueType='range',value=dict(min=0,max=2,base=1),unit='damage',basis='manual')})]
        p=report(r);self.assertTrue(p['ok'],p);self.assertEqual(p['candidates'][0]['record']['facts']['damage']['value']['neutral']['sourceIds'],['e02-source'])
    def test_xyz(self):
        r=record();r['fields']=[field('location',dict(x=-3,y=0,z=8))]
        p=report(r);self.assertTrue(p['ok'],p);self.assertEqual(p['candidates'][0]['record']['facts']['location']['value'],dict(x=-3,y=0,z=8))
    def test_bad_values(self):
        for f,code in [(field('requiredLevel',True,'level'),'INTEGER'),(field('requiredLevel','1','level'),'INTEGER'),(field('requiredLevel',1,'XP'),'UNIT_MISMATCH'),(field('requiredLevel',2**53,'level'),'INVALID_NUMBER'),(field('location',[1,2,3]),'COORDINATE_XYZ'),(field('location',dict(x=1,y=2)),'COORDINATE_XYZ'),(field('requiredLevel',-1,'level'),'SCHEMA_REJECTED'),(field('tradeable',0),'BOOLEAN'),(field('notKnown',1),'UNKNOWN_OR_DUPLICATE_FIELD'),(dict(target='rarity',fact=dict(state='unknown',value=0)),'UNKNOWN_VALUE'),(field('damage',{'secretToken':'E02_PRIVATE_TOKEN'}),'UNSAFE_FIELD')]:
            with self.subTest(f=f):
                r=record();r['fields']=[f];self.expect_code(report(r),code)
    def test_permission(self):
        for v in ['unknown','denied']:
            r=record();r['source']['permission']=v;self.expect_code(report(r),'PERMISSION_HOLD')
    def test_url(self):
        for v in ['http://example.invalid','https://a:b@example.invalid','https://example.invalid/?token=abc','https://example.invalid/#secret']:
            r=record();r['source']['url']=v;self.expect_code(report(r),'SOURCE_URL')
    def test_date(self):
        r=record();r['source']['verifiedOn']='2026-02-30';self.expect_code(report(r),'SOURCE_METADATA')
    def test_reliability(self):
        r=record();r['source']['reliability']='unconfirmed';self.expect_code(report(r),'RELIABILITY_HOLD')
    def test_duplicate_fields(self):
        r=record();r['fields']=[field('rarity','a'),field('rarity','b')];self.expect_code(report(r),'UNKNOWN_OR_DUPLICATE_FIELD')
    def test_duplicate_batch(self):
        a=record();b=copy.deepcopy(a);self.expect_code(report(a,b),'EXISTING_OR_DUPLICATE_ID')
    def test_duplicate_name(self):
        a=record();b=record(i=2);b['english']='  e02synth WEAPONS 1 ';self.expect_code(report(a,b),'EXISTING_OR_DUPLICATE_NAME')
    def test_existing(self):
        old=baseline();r=record();p=report(r,old=old);self.assertTrue(p['ok'],p)
        next(d for d in old if d['datasetType']=='weapons')['records']=[p['candidates'][0]['record']]
        saved=copy.deepcopy(old);self.expect_code(report(r,old=old),'EXISTING_OR_DUPLICATE_ID');self.assertEqual(saved,old)
    def test_approved_translation(self):
        old=baseline();a=record('translations',2);a['english']='E02SYNTH weapons 1';a['fields'][0]=field('category','weapons')
        p=report(a,old=old);self.assertTrue(p['ok'],p);tr=p['candidates'][0]['record'];tr['approval']={'status':'approved','approvedOn':'2026-12-04','evidence':'synthetic'}
        tr['names'].update(japanese='架空訳',japaneseStatus='reference');tr['protectedFields']=['names']
        next(d for d in old if d['datasetType']=='translations')['records']=[tr];saved=copy.deepcopy(old)
        p=report(record(),old=old);self.assertTrue(p['ok'],p);self.assertTrue(p['candidates'][0]['review']['translationReviewRequired']);self.assertIsNone(p['candidates'][0]['record']['names']['japanese']);self.assertEqual(saved,old)
    def test_no_partial_or_secrets_in_errors(self):
        r=record(i=2);r['fields']=[field('requiredLevel','E02_PRIVATE_TOKEN','level')]
        p=report(record(),r);self.assertFalse(p['ok']);self.assertEqual(p['candidates'],[]);self.assertNotIn('E02_PRIVATE_TOKEN',json.dumps(p))
    def test_duplicate_json(self):
        with self.assertRaises(M.Reject):M.strict_load('{"a":1,"a":2}')
    def test_manual_draft(self):
        r=record();r['source']['kind']='official_site';r['source']['reliability']='official'
        p=M.convert(dict(mode='manual_review',records=[r]),baseline())
        self.assertTrue(p['ok'],p);self.assertFalse(p['publicationAllowed'])
        candidate=p['candidates'][0]['record']
        self.assertEqual(candidate['approval']['status'],'unapproved')
        self.assertEqual(candidate['sources'][0]['kind'],'official_site')
        self.assertNotIn('purpose',p['candidates'][0])
        # Actual game_data validation must reject even a structurally valid draft.
        ds=baseline()
        d=next(x for x in ds if x['datasetType']=='weapons')
        d['records']=[candidate];d['updatedAt']='2026-12-04T09:00:00Z'
        v=subprocess.run([sys.executable,str(ROOT/'scripts/data/validate-structure.py')],input=json.dumps(ds),text=True,capture_output=True,cwd=ROOT,timeout=120)
        self.assertNotEqual(v.returncode,0);self.assertFalse(json.loads(v.stdout)['ok'])
    def test_real_cli_and_structure(self):
        before=state_hash()
        rs=[record(k,i+1) for i,k in enumerate(TYPES)]
        p=subprocess.run([sys.executable,str(ROOT/'scripts/data/ingest-candidates.py')],input=json.dumps(batch(*rs)),text=True,capture_output=True,cwd=ROOT,timeout=120)
        self.assertEqual(p.returncode,0,p.stdout);out=json.loads(p.stdout);self.assertEqual(len(out['candidates']),40)
        ds=baseline()
        for d in ds:
            d['purpose']='test_fixture';d['updatedAt']='2026-12-04T09:00:00Z';d['records']=[x['record'] for x in out['candidates'] if x['datasetType']==d['datasetType']]
        v=subprocess.run([sys.executable,str(ROOT/'scripts/data/validate-structure.py')],input=json.dumps(ds),text=True,capture_output=True,cwd=ROOT,timeout=120)
        self.assertEqual(v.returncode,0,v.stdout);self.assertTrue(json.loads(v.stdout)['ok'])
        # Real B-05 review must not accept these as a game_data update.
        js="""import {validate,makeReview} from './scripts/data/database-review.mjs';import fs from 'node:fs';const [a,b,t]=JSON.parse(fs.readFileSync(0,'utf8'));const s={ok:true};const x=makeReview(a,b,t,{acquisitionStatus:'complete',source:'synthetic',reason:'synthetic',maxChanges:100},s,s);if(x.ok)process.exit(1);console.log('PASS E02 B05 candidate rejection');"""
        v=subprocess.run(['node','--input-type=module','-e',js],input=json.dumps([baseline(),ds,TYPES]),text=True,capture_output=True,cwd=ROOT,timeout=120)
        self.assertEqual(v.returncode,0,v.stdout+v.stderr)
        self.assertEqual(before,state_hash())
        print('PASS E02 real CLI / 40 schemas / B05 reject / source unchanged',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
