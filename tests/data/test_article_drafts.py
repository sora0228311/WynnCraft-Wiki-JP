"""E-04 real CLI and isolated draft tests. No live acquisition."""
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('ingestion_test',ROOT/'tests/data/test_ingestion.py')
T=importlib.util.module_from_spec(spec);spec.loader.exec_module(T)
def run(root,*args,input=None):
    p=subprocess.run(['node',str(root/'scripts/data/article-drafts.mjs'),*args],input=json.dumps(input) if input is not None else None,text=True,capture_output=True,cwd=root,env={**os.environ,'WIKI_PYTHON':sys.executable},timeout=240)
    return p.returncode,json.loads(p.stdout)
def item(r,mode='new',path='docs/items/e04-fixture.md',expected=None,slots=None):
    return dict(mode=mode,id=r['id'],template='item-guide.md',path=path,expectedHash=expected,mapping=slots or [])
def batch(rs,items,update=None):
    return dict(ingestion=T.batch(*rs),update=update,items=items)
class TestDrafts(unittest.TestCase):
    def test_catalog(self):
        before=T.state_hash();code,p=run(ROOT,'--catalog');self.assertEqual(code,0,p);self.assertEqual(p['count'],68);self.assertEqual({x['name'] for x in p['templates']},{x.name for x in (ROOT/'templates').glob('*.md')});self.assertEqual(before,T.state_hash())
    def test_real_batch(self):
        before=T.state_hash()
        a,b=T.record(i=1),T.record(i=2)
        a['english']='E04SYNTH weapon A';b['english']='E04SYNTH weapon B'
        a['fields']=[T.field('requiredLevel',0,'level'),T.field('tradeable',False)]
        code,cat=run(ROOT,'--catalog');self.assertEqual(code,0)
        template=next(t for t in cat['templates'] if t['name']=='item-guide.md')
        slot=next(s['key'] for s in template['slots'] if s['label']=='必要レベル')
        x=batch([a,b],[item(a,slots=[dict(slot=slot,field='requiredLevel')]),item(b,path='docs/items/e04-fixture-b.md')])
        code,p=run(ROOT,input=x);self.assertEqual(code,0,p);self.assertEqual(p['counts']['drafts'],2);self.assertEqual(p['counts']['templates'],68);self.assertFalse(p['publicationAllowed']);self.assertFalse(p['writeAllowed'])
        d=p['drafts'][0];self.assertIn('0 level',d['body']);self.assertIn('いいえ',d['body']);self.assertIn('未翻訳',d['body']);self.assertEqual(d['quality']['reviewStatus'],'hold');self.assertGreater(len(d['missing']),0)
        x['items'][1]['path']=x['items'][0]['path'];code,p=run(ROOT,input=x);self.assertNotEqual(code,0);self.assertEqual(p['drafts'],[]);self.assertEqual(p['error'],'BATCH_DUPLICATE')
        a['source']['permission']='unknown';code,p=run(ROOT,input=batch([a],[item(a)]));self.assertNotEqual(code,0);self.assertEqual(p['error'],'E02_REJECTED')
        self.assertEqual(before,T.state_hash())
    def test_isolated_updates(self):
        before=T.state_hash()
        with tempfile.TemporaryDirectory(prefix='wiki-e04-') as td:
            root=Path(td)
            for name in ['data','docs','scripts','management','templates']:
                shutil.copytree(ROOT/name,root/name)
            shutil.copy2(ROOT/'mkdocs.yml',root/'mkdocs.yml')
            a,b=T.record(i=1),T.record(i=2)
            a['english']='E04SYNTH update A';b['english']='E04SYNTH update B'
            old='# Existing\n\n手動編集を保持。\n'
            h=hashlib.sha256(old.encode()).hexdigest()
            for n in ['e04-fixture.md','e04-fixture-b.md']:(root/'docs/items'/n).write_text(old,encoding='utf-8')
            x=batch([a,b],[item(a,'partial',expected=h),item(b,'rewrite','docs/items/e04-fixture-b.md',h)])
            code,p=run(root,input=x);self.assertEqual(code,0,p);self.assertEqual(p['counts']['partial'],1);self.assertEqual(p['counts']['rewrite'],1)
            self.assertTrue(p['drafts'][0]['body'].startswith(old));self.assertTrue(p['drafts'][1]['alternativeOnly']);self.assertEqual(p['drafts'][1]['diff']['before'],old)
            self.assertEqual((root/'docs/items/e04-fixture.md').read_text(encoding='utf-8'),old)
            self.assertEqual((root/'docs/items/e04-fixture-b.md').read_text(encoding='utf-8'),old)
            x['items'][1]['expectedHash']='wrong';code,p=run(root,input=x);self.assertNotEqual(code,0);self.assertEqual(p['drafts'],[])
        self.assertEqual(before,T.state_hash());print('PASS E04 partial preserves original / independent rewrite / source unchanged',flush=True)
    def test_e03_guard(self):
        spec=importlib.util.spec_from_file_location('e03_test',ROOT/'tests/data/test_update_impact.py');U=importlib.util.module_from_spec(spec);spec.loader.exec_module(U)
        r=T.record();m=U.meta();m['acquisitionStatus']='partial'
        code,p=run(ROOT,input=batch([r],[item(r)],dict(before=T.baseline(),after=[],meta=m)));self.assertNotEqual(code,0);self.assertEqual(p['error'],'E03_REJECTED')
        m=U.meta();ds=T.baseline()
        code,p=run(ROOT,input=batch([r],[item(r)],dict(before=ds,after=ds,meta=m)));self.assertEqual(code,0,p);self.assertEqual(p['drafts'][0]['priority'],'normal');self.assertFalse(p['publicationAllowed'])
if __name__=='__main__':unittest.main(verbosity=2)
