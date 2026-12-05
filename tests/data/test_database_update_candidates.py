"""E-05 isolated 40-schema integration; no writes or live acquisition."""
import copy, hashlib, importlib.util, json, os, subprocess, sys, unittest, shutil, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('ingestion',ROOT/'tests/data/test_ingestion.py')
T=importlib.util.module_from_spec(spec);spec.loader.exec_module(T)
def digest(ds):
    p=subprocess.run(['node','--input-type=module','-e',"import {canonical} from './scripts/data/database-review.mjs';import {createHash} from 'node:crypto';import {readFileSync} from 'node:fs';console.log(createHash('sha256').update(canonical(JSON.parse(readFileSync(0,'utf8')))).digest('hex'))"],input=json.dumps(ds),text=True,capture_output=True,cwd=ROOT,check=True)
    return p.stdout.strip()
def run(before,after,extra=None,root=ROOT,**overrides):
    meta=dict(acquisitionStatus='complete',sameScopeConfirmed=True,source='E05SYNTH',reason='isolated review',maxChanges=100,baseDigest=digest(before))
    meta.update(overrides)
    p=subprocess.run(['node',str(root/'scripts/data/database-update-candidates.mjs')],input=json.dumps(dict(before=before,after=after,meta=meta,**(extra or {}))),text=True,capture_output=True,cwd=root,env={**os.environ,'WIKI_PYTHON':sys.executable},timeout=300)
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

    def test_direct_article_bridge(self):
        original=T.state_hash()
        spec=importlib.util.spec_from_file_location('publication',ROOT/'tests/data/test_publication.py');P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
        spec=importlib.util.spec_from_file_location('impact',ROOT/'tests/data/test_update_impact.py');U=importlib.util.module_from_spec(spec);spec.loader.exec_module(U)
        with tempfile.TemporaryDirectory(prefix='wiki-e05-bridge-') as td:
            root=Path(td)
            for name in ['data','docs','scripts','management','templates']:
                shutil.copytree(ROOT/name,root/name)
            shutil.copy2(ROOT/'mkdocs.yml',root/'mkdocs.yml')
            before=T.baseline()
            w=next(d for d in before if d['datasetType']=='weapons')
            schema=P.read(root/'data/schemas/categories/weapons.schema.json')['allOf'][1]['properties']['records']['items']['properties']['facts']
            r=copy.deepcopy(P.read(ROOT/'tests/data/common.fixture.json')['records'][0])
            r.update(id='weapons:00000000-0000-4000-8000-000000000001',origin='api',approval=dict(status='approved',approvedOn='2026-12-03',evidence='E05SYNTH approval only'))
            r['names'].update(english='E05SYNTH bridge weapon',japanese='架空連携',japaneseStatus='reference',reading=None,aliases=[])
            r['sources'][0].update(kind='official_site',title='E05SYNTH only',url='https://example.invalid/e05',locator='E05SYNTH locator')
            r['facts']={k:P.fact(schema['properties'][k]['properties']['valueType']['const']) for k in schema['required']}
            r['facts'].update(requiredLevel=P.fact('integer',10,'level'),rarity=P.fact('text','Mythic'))
            w.update(datasetRevision=1,updatedAt='2026-12-03T00:00:00Z',records=[r])
            P.write(root/'data/datasets/weapons.json',w)
            path='docs/items/e05-bridge.md'
            old='# E05SYNTH existing\n\n手動編集を保持。\n'
            (root/path).write_text(old,encoding='utf-8')
            isolated={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in root.rglob('*') if p.is_file() and p.suffix!='.pyc'}
            after=copy.deepcopy(before)
            w2=next(d for d in after if d['datasetType']=='weapons');w2['records'][0]['facts']['requiredLevel']['value']=12;w2['records'][0]['revision']=2;w2['datasetRevision']=2
            item=dict(mode='partial',id=r['id'],template='item-guide.md',path=path,expectedHash=hashlib.sha256(old.encode()).hexdigest(),mapping=[])
            extra=dict(history=[],impactMeta=U.meta(),articleItems=[item])
            code,p=run(before,after,extra=extra,root=root);self.assertEqual(code,0,p)
            self.assertEqual(p['counts']['changed'],1);self.assertEqual(p['impact']['counts']['changed'],1)
            self.assertFalse(p['publicationAllowed']);self.assertFalse(p['writeAllowed']);self.assertEqual(p['reviewStatus'],'hold')
            bridge=p['articleReview']['drafts'];self.assertFalse(bridge['publicationAllowed']);self.assertFalse(bridge['writeAllowed'])
            d=bridge['drafts'][0];self.assertTrue(d['body'].startswith(old));self.assertIn('10 level',d['body']);self.assertNotIn('12 level',d['body']);self.assertEqual(d['priority'],'high')
            bad=copy.deepcopy(extra);bad['articleItems'][0]['expectedHash']='bad'
            code,p=run(before,after,extra=bad,root=root);self.assertNotEqual(code,0);self.assertEqual(p['candidates'],[]);self.assertIn('E04_REJECTED',p['blockers'])
            bad=copy.deepcopy(extra);bad['articleItems'][0]['id']='weapons:00000000-0000-4000-8000-000000000099'
            code,p=run(before,after,extra=bad,root=root);self.assertNotEqual(code,0);self.assertIn('ARTICLE_SCOPE',p['blockers'])
            self.assertEqual(isolated,{str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in root.rglob('*') if p.is_file() and p.suffix!='.pyc'})
        self.assertEqual(original,T.state_hash())
        print('PASS E05 direct E03/E04 bridge / old approved value only / stale hash and unrelated ID rejected / source unchanged',flush=True)

if __name__=='__main__':unittest.main(verbosity=2)
