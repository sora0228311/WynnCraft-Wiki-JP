import importlib.util,json,tempfile,unittest,io,tarfile,subprocess,os,zlib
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
    def test_paths_and_archive(self):
        for bad in ('../escape','/absolute','a/../../escape','a\\escape','C:/escape','a//b'):
            with self.assertRaises(ValueError):S.safe_relative(bad)
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);archive=p/'site.tar'
            for name,kind,expected in [('index.html',tarfile.REGTYPE,True),('../escape',tarfile.REGTYPE,False),('index.html',tarfile.SYMTYPE,False)]:
                with tarfile.open(archive,'w') as t:
                    m=tarfile.TarInfo(name);m.type=kind
                    if kind==tarfile.REGTYPE:m.size=1;t.addfile(m,io.BytesIO(b'x'))
                    else:m.linkname='../../outside';t.addfile(m)
                if expected:
                    a=S.Audit();S.inspect_archive(a,archive);self.assertEqual(a.archiveMembers,1)
                else:
                    with self.assertRaises(ValueError):S.inspect_archive(S.Audit(),archive)
            (p/'link').symlink_to(p,target_is_directory=True)
            with self.assertRaises(ValueError):S.safe_under(p,'link/site.tar')
    def test_local_advisory(self):
        a=S.Audit();a.deps=[dict(name='fixture',installed='1.0')]
        S.compare_advisories(a,dict(schemaVersion=1,source='synthetic only',asOf='2026-12-05',entries=[dict(package='fixture',affected='<2',id='FIXTURE_ONLY')]))
        self.assertEqual(a.report()['status'],'blocked');self.assertFalse(a.report()['networkUsed'])
        self.assertNotIn('FIXTURE_ONLY',json.dumps(a.report()))
    def test_image_metadata(self):
        def chunk(tag,b):return len(b).to_bytes(4,'big')+tag+b+zlib.crc32(tag+b).to_bytes(4,'big')
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'fixture.png';p.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'tEXt',b'comment\x00F06SYNTH')+chunk(b'IEND',b''))
            a=S.Audit();S.inspect_image(a,'fixture.png',p)
            self.assertIn('IMAGE_METADATA_PRESENT',json.dumps(a.report()));self.assertNotIn('F06SYNTH',json.dumps(a.report()))
    def test_history(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);env={**os.environ,'GIT_AUTHOR_NAME':'Fixture','GIT_AUTHOR_EMAIL':'fixture@example.invalid','GIT_COMMITTER_NAME':'Fixture','GIT_COMMITTER_EMAIL':'fixture@example.invalid'}
            def git(*args):subprocess.run(['git',*args],cwd=root,env=env,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            git('init');p=root/'test.txt';fake='gh'+'p_'+'Z'*36;p.write_text(fake);git('add','test.txt');git('commit','-m','fixture')
            p.write_text('clean');git('add','test.txt');git('commit','-m','clean')
            a=S.Audit();S.inspect_history(a,root);r=a.report()
            self.assertEqual(r['status'],'blocked');self.assertEqual(r['history']['commits'],2);self.assertNotIn(fake,json.dumps(r));self.assertFalse(r['history']['remoteFetched'])
if __name__=='__main__':unittest.main(verbosity=2)
