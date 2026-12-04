"""F-03 isolated fixtures and real read-only quality CLI."""
import copy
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
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
T=load('e02_test',ROOT/'tests/data/test_ingestion.py')
A=load('article_audit',ROOT/'scripts/data/quality-articles.py')
def run(root,*args,input=None):
    p=subprocess.run(['node',str(root/'scripts/data/quality-audit.mjs'),*args],input=json.dumps(input) if input is not None else None,text=True,capture_output=True,cwd=root,env={**os.environ,'WIKI_PYTHON':sys.executable},timeout=180)
    return p.returncode,json.loads(p.stdout)
def codes(p):return {x['code'] for x in p['issues']}
class TestQuality(unittest.TestCase):
    def test_articles(self):
        files={'items/a.md','items/b.md','assets/img.svg'}
        good='# Title\n\n**最終更新日：** 2026-12-04\n**対応Wynncraftゲームバージョン：** fixture\n**情報源：** fixture\n**情報確認日：** 2026-12-04\n\n[link](b.md)\n![alt](../assets/img.svg)'
        self.assertEqual(A.article('items/a.md',good,files),[])
        bad=good+'\n# second\n[missing](bad.md)\n![](missing.svg)\n[bad](../../secret.md)\n[unsafe](javascript:alert%281%29)\n[external](https://example.invalid)\n[anchor](#anchor)\n準備中'
        c={x['code'] for x in A.article('items/a.md',bad,files)}
        self.assertTrue({'ARTICLE_H1_COUNT','INTERNAL_LINK_MISSING','IMAGE_REFERENCE_MISSING','IMAGE_ALT_MISSING','REFERENCE_OUTSIDE_DOCS','UNSAFE_LINK','EXTERNAL_LINK_OR_LICENSE_REVIEW','ANCHOR_REVIEW','ARTICLE_REVIEW_REQUIRED'}<=c,c)
    def test_real_cli_baseline(self):
        before=T.state_hash()
        code,p=run(ROOT);self.assertNotIn('AUDIT_FAILED',codes(p));self.assertNotIn('B06_PLAN_REJECTED',codes(p));self.assertNotIn('SCHEMA_FAILED',codes(p));self.assertNotIn('ARTICLE_SCAN_FAILED',codes(p));self.assertNotIn('HISTORY_VERSION_MISMATCH',codes(p));self.assertNotIn('HOME_HISTORY_MISMATCH',codes(p))
        self.assertEqual(p['counts']['datasetTypes'],40);self.assertGreater(p['counts']['articlePages'],0);self.assertFalse(p['publicationAllowed']);self.assertEqual(p['reviewStatus'],'hold');self.assertEqual(before,T.state_hash())
        print('F03 BASELINE '+json.dumps(dict(exit=code,counts=p['counts'],totals=p['totals'],codes=sorted(codes(p))),ensure_ascii=False),flush=True)
    def test_ingestion_and_update(self):
        before=T.state_hash()
        r=T.record();code,p=run(ROOT,'--ingestion',input=T.batch(r));self.assertEqual(code,0,p);self.assertIn('UNAPPROVED_CANDIDATES',codes(p));self.assertEqual(p['counts']['candidates'],1)
        r['source']['permission']='unknown';code,p=run(ROOT,'--ingestion',input=T.batch(r));self.assertNotEqual(code,0);self.assertIn('E02_CANDIDATE_REJECTED',codes(p))
        U=load('e03_test',ROOT/'tests/data/test_update_impact.py')
        m=U.meta();m['acquisitionStatus']='partial';code,p=run(ROOT,'--update',input=dict(before=T.baseline(),after=[],meta=m));self.assertNotEqual(code,0);self.assertIn('ACQUISITION_OR_SCOPE_INCOMPLETE',codes(p))
        m=U.meta();ds=T.baseline();code,p=run(ROOT,'--update',input=dict(before=ds,after=ds,meta=m));self.assertEqual(code,0,p);self.assertEqual(p['counts']['changes'],0);self.assertIn('UPDATE_REVIEW_NOT_APPROVAL',codes(p));self.assertFalse(p['publicationAllowed'])
        self.assertEqual(before,T.state_hash())
    def test_isolated_publication_drift(self):
        before=T.state_hash()
        with tempfile.TemporaryDirectory(prefix='wiki-f03-') as td:
            root=Path(td)
            for name in ['data','docs','scripts','management']:
                shutil.copytree(ROOT/name,root/name)
            shutil.copy2(ROOT/'mkdocs.yml',root/'mkdocs.yml')
            m=T.M.read(root/'management/publication-manifest.json')
            m['files']['docs/index.md']='0'*64
            (root/'management/publication-manifest.json').write_text(json.dumps(m),encoding='utf-8')
            code,p=run(root);self.assertNotEqual(code,0);self.assertIn('B06_PLAN_REJECTED',codes(p));self.assertFalse(p['publicationAllowed'])
        self.assertEqual(before,T.state_hash())
        print('PASS F03 isolated B06 drift / source unchanged',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
