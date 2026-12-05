"""F-04 unit and isolated rendered HTML integration."""
import importlib.util, tempfile, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('audit',ROOT/'scripts/data/reference-audit.py')
M=importlib.util.module_from_spec(spec);spec.loader.exec_module(M)
class TestReferences(unittest.TestCase):
    def test_resolution(self):
        files={'index.html','items/index.html','assets/A.png'}
        self.assertEqual(M.resolve('items/index.html','../#日本',files),('internal','index.html','日本'))
        self.assertEqual(M.resolve('index.html','./',files),('internal','index.html',''))
        self.assertEqual(M.resolve('items/index.html','/WynnCraft-Wiki-JP/#日本',files),('internal','index.html','日本'))
        self.assertEqual(M.resolve('index.html','items/',files),('internal','items/index.html',''))
        self.assertEqual(M.resolve('index.html','assets/a.png',files)[0],'case_mismatch')
        for url in ['javascript:alert(1)','https://a:b@example.invalid','//example.invalid','%00','a%5cb']:
            self.assertEqual(M.resolve('index.html',url,files)[0],'unsafe')
        self.assertEqual(M.resolve('index.html','../secret',files)[0],'outside')
        self.assertEqual(M.resolve('index.html','https://example.invalid',files)[0],'external')
    def test_metadata(self):
        self.assertTrue(M.valid_date('2024-02-29'));self.assertFalse(M.valid_date('2026-02-29'))
        self.assertIn(('review','DATE_FORMAT_REVIEW'),M.metadata('**最終更新日：** 2026-02-30'))
        self.assertIn(('review','METADATA_DUPLICATE'),M.metadata('情報源：未確認\n情報源：未確認'))
    def test_site(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);(root/'index.html').write_text('<h1 id="a">x</h1><a href="#a">ok</a><a href="#missing">bad</a><img src="missing.png"><a href="https://example.invalid">external</a><p id="a">duplicate</p>',encoding='utf-8')
            before=(root/'index.html').read_bytes();r=M.audit_site(root)
            self.assertEqual(r['pages'],1);self.assertEqual(r['counts']['external'],1)
            self.assertEqual({i['code'] for i in r['issues']},{'DUPLICATE_HTML_ID','ANCHOR_NOT_FOUND','MISSING_REVIEW'})
            self.assertEqual(before,(root/'index.html').read_bytes())
if __name__=='__main__':unittest.main(verbosity=2)
