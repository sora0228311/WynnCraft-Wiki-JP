"""F-07 isolated ZIP roundtrip tests; no artifact upload or production writes."""
import importlib.util,os,json,tempfile,unittest,zipfile,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('backup',ROOT/'scripts/data/backup.py');B=importlib.util.module_from_spec(spec);spec.loader.exec_module(B)
def cmd(root,*args,stdin=None):
    return subprocess.run(args,cwd=root,input=stdin,text=True,capture_output=True,timeout=180,check=False)
class BackupTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory(prefix='wiki-f07-');cls.folder=Path(cls.tmp.name)
        cls.before=B.collect(ROOT)[0];cls.created=B.create(ROOT,cls.folder);cls.archive=cls.folder/cls.created['filename'];cls.digest=cls.created['archiveSha256']
    @classmethod
    def tearDownClass(cls):cls.tmp.cleanup()
    def test_full_restore_and_build(self):
        m,files,d=B.read_archive(self.archive,self.digest);self.assertEqual(files,self.before)
        view,confirm,_=B.plan(self.archive,self.digest);self.assertEqual(view['mode'],'full')
        r=B.restore(ROOT,self.archive,self.digest,None,confirm,self.folder);dest=self.folder/r['directory']
        self.assertEqual({p.relative_to(dest).as_posix():p.read_bytes() for p in dest.rglob('*') if p.is_file()},files)
        datasets=[json.loads(p.read_text()) for p in sorted((dest/'data/datasets').glob('*.json'))];self.assertEqual(len(datasets),40)
        import sys
        check=cmd(dest,sys.executable,'scripts/data/validate-structure.py',stdin=json.dumps(datasets))
        self.assertEqual(check.returncode,0,'restored dataset validation failed')
        build=cmd(dest,sys.executable,'-m','mkdocs','build','--strict','--site-dir',str(dest.parent/'site'))
        self.assertEqual(build.returncode,0,'restored strict build failed')
        self.assertTrue((dest.parent/'site/index.html').is_file())
        self.assertEqual(B.collect(ROOT)[0],self.before)
        print('PASS F07 full ZIP restore, 40 datasets, strict build, original unchanged',flush=True)
    def test_select_and_confirm(self):
        selection=['AGENTS.md','management/progress.json'];v,d,_=B.plan(self.archive,self.digest,selection);self.assertEqual(v['mode'],'selected')
        before=set(self.folder.iterdir())
        with self.assertRaises(ValueError):B.restore(ROOT,self.archive,self.digest,selection,'wrong',self.folder)
        self.assertEqual(before,set(self.folder.iterdir()))
        r=B.restore(ROOT,self.archive,self.digest,selection,d,self.folder);p=self.folder/r['directory']
        self.assertEqual(sorted(x.relative_to(p).as_posix() for x in p.rglob('*') if x.is_file()),sorted(selection))
        with self.assertRaises(ValueError):B.restore(ROOT,self.archive,self.digest,selection,d,ROOT)
    def test_corruption_and_unsafe_paths(self):
        raw=self.archive.read_bytes();p=self.folder/'broken.zip';p.write_bytes(raw[:-50])
        with self.assertRaises(Exception):B.read_archive(p,self.digest)
        for n in ('../escape','/outside','a/../../escape','C:/escape','a\\b','con.txt'):
            with self.assertRaises(ValueError):B.safe_name(n)
        p=self.folder/'unsafe.zip'
        with zipfile.ZipFile(p,'w') as z:z.writestr('../escape','fixture')
        with self.assertRaises(ValueError):B.read_archive(p)
        with zipfile.ZipFile(p,'w') as z:
            for name in ('manifest.json','files/extra.txt'):z.writestr(name,'{}')
        with self.assertRaises(ValueError):B.read_archive(p)
    def test_tampering(self):
        p=self.folder/'changed.zip'
        with zipfile.ZipFile(self.archive) as src,zipfile.ZipFile(p,'w') as dst:
            for i in src.infolist():
                b=src.read(i.filename)
                dst.writestr(i.filename,b+b'x' if i.filename=='files/AGENTS.md' else b)
        with self.assertRaises(ValueError):B.read_archive(p)
    def test_secret_and_generations(self):
        fake='gh'+'p_'+'Z'*36
        with self.assertRaisesRegex(ValueError,'CREDENTIAL_PATTERN'):B.check_bytes('docs/test.md',fake.encode())
        self.assertTrue(B.excluded('.env'));self.assertTrue(B.excluded('private.key'))
        other=B.create(ROOT,self.folder);q=self.folder/other['filename']
        self.assertNotEqual(q,self.archive);self.assertTrue(self.archive.exists());self.assertTrue(B.compare(self.archive,q)['duplicate'])
        self.assertEqual(B.collect(ROOT)[0],self.before)
if __name__=='__main__':unittest.main(verbosity=2)
