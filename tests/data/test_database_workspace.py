"""B-05 offline integration tests. Synthetic records live only in TemporaryDirectory."""
import copy
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
CLI = ROOT / 'scripts/data/database-workspace.mjs'
DATA = ROOT / 'data/datasets'
CASES = []
def read(p): return json.loads(p.read_text(encoding='utf-8'))
def write(p, value): p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
def check(name, ok):
    assert ok, name
    CASES.append(name)
    print('PASS', name, flush=True)
def run(*args, good=True, env=None, preload=None):
    cmd = ['node'] + (['--import', str(preload)] if preload else []) + [str(CLI)] + list(map(str,args))
    p = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', timeout=150,
                       env={**os.environ, 'WIKI_PYTHON': sys.executable, **(env or {})})
    assert (p.returncode == 0) == good, (cmd, p.returncode, p.stdout, p.stderr)
    try: return json.loads(p.stdout)
    except json.JSONDecodeError: return {'stderr':p.stderr}
def fact(kind, value=None, unit=None):
    if value is None:
        return dict(state='unknown', valueType=kind, value=None, unit=None, basis=None, sourceIds=[], verifiedOn=None)
    return dict(state='known', valueType=kind, value=value, unit=unit, basis='official', sourceIds=['fixture-source'], verifiedOn='2026-12-03')
def record():
    r = copy.deepcopy(read(ROOT/'tests/data/common.fixture.json')['records'][0])
    fields = read(ROOT/'data/schemas/categories/weapons.schema.json')['allOf'][1]['properties']['records']['items']['properties']['facts']
    r.update(id='weapons:00000000-0000-4000-8000-000000000001', origin='api')
    r['names'].update(english='Synthetic integration fixture', japanese=None, japaneseStatus='untranslated', reading=None)
    r['approval'] = dict(status='approved', approvedOn='2026-12-03', evidence='Synthetic test only')
    r['sources'][0].update(kind='official_site', url='https://example.invalid/b05', title='Synthetic test, not a real source')
    r['facts'] = {k: fact(fields['properties'][k]['properties']['valueType']['const']) for k in fields['required']}
    r['facts']['requiredLevel'] = fact('integer', 10, 'level')
    return r
def main():
    baseline = {p.name:p.read_bytes() for p in DATA.glob('*.json')}
    with tempfile.TemporaryDirectory(prefix='wiki-b05-') as td:
        tmp = Path(td)
        base, candidate, workspace = tmp/'base', tmp/'candidate', tmp/'workspace'
        shutil.copytree(DATA, base); shutil.copytree(DATA, candidate)
        meta, approval = tmp/'meta.json', tmp/'approval.json'
        m = dict(acquisitionStatus='complete', source='synthetic test only', reason='integration test', maxChanges=10)
        write(meta,m)
        result = run('validate',base)
        check('all 40 baseline schemas + Node/Python bridge',result['ok'] and result['counts']['datasets']==40)
        p = base/'weapons.json'
        saved = p.read_bytes()
        p.unlink()
        check('missing dataset rejected','Exactly 40' in run('validate',base,good=False)['stderr'])
        p.write_bytes(saved)
        p.write_text('{',encoding='utf-8')
        check('malformed JSON rejected',bool(run('validate',base,good=False)['stderr']))
        p.write_bytes(saved)
        check('Python missing fails closed',not run('validate',base,good=False,env={'WIKI_PYTHON':str(tmp/'missing-python')})['ok'])
        # A synthetic game_data-shaped record is used to exercise apply, never registered in the repository.
        w = candidate/'weapons.json'
        d = read(w); d.update(datasetRevision=1, updatedAt='2026-12-03T00:00:00Z', records=[record()]); write(w,d)
        check('nonempty record passes actual category schema and semantic checks',run('validate',candidate)['ok'])
        bad = copy.deepcopy(d); del bad['records'][0]['facts']['weaponType']; write(w,bad)
        r = run('validate',candidate,good=False)
        check('missing category-required field rejected by standard validator',r['errors'][0]['code']=='SCHEMA_FAILED')
        bad = copy.deepcopy(d); bad['records'][0]['facts']['requiredLevel']['value']='10'; write(w,bad)
        check('wrong value type rejected by standard validator',run('validate',candidate,good=False)['errors'][0]['code']=='SCHEMA_FAILED')
        bad = copy.deepcopy(d); bad['records'][0]['facts']['requiredLevel']['unit']='s'; write(w,bad)
        check('semantic invalid unit rejected after schema',any(e['code']=='UNIT_MISMATCH' for e in run('validate',candidate,good=False)['errors']))
        bad = copy.deepcopy(d); bad['records'][0]['updatedAt']='2026-12-03'; write(w,bad)
        check('invalid timestamp rejected',run('validate',candidate,good=False)['errors'][0]['code']=='SCHEMA_FAILED')
        bad = copy.deepcopy(d); bad['records'][0]['sources'][0]['url']='not a URI'; write(w,bad)
        check('invalid URI rejected',run('validate',candidate,good=False)['errors'][0]['code']=='SCHEMA_FAILED')
        write(w,d)
        inside = ROOT/'tests/data'
        check('repository workspace rejected','outside repository' in run('init',inside,base,good=False)['stderr'])
        init = run('init',workspace,base); current = workspace/'current.json'; old = current.read_bytes()
        check('init writes verified empty baseline',init['ok'] and read(current)['currentDigest']==init['digest'])
        check('repeat init protects baseline','Already initialized' in run('init',workspace,base,good=False)['stderr'] and current.read_bytes()==old)
        plan = run('plan',workspace,candidate,meta)
        check('plan has one add and does not mutate baseline',plan['review']['counts']['added']==1 and current.read_bytes()==old)
        a = {k:plan[k] for k in ['baseDigest','candidateDigest','reviewDigest']}; a['evidence']='Synthetic approval only'
        write(approval,{**a,'candidateDigest':'bad'})
        run('apply',workspace,candidate,meta,approval,good=False)
        check('wrong approval leaves exact bytes unchanged',current.read_bytes()==old)
        write(approval,a)
        write(meta,{**m,'acquisitionStatus':'partial'})
        check('partial acquisition rejected',not run('plan',workspace,candidate,meta,good=False)['review']['ok'])
        run('apply',workspace,candidate,meta,approval,good=False)
        check('partial acquisition cannot apply',current.read_bytes()==old)
        write(meta,m)
        lock = workspace/'.update.lock'; lock.write_text('synthetic stale lock')
        run('apply',workspace,candidate,meta,approval,good=False)
        check('existing lock blocks write',current.read_bytes()==old and lock.exists())
        lock.unlink() # test process owns the synthetic lock; no active updater
        check('manual stale-lock recovery',not lock.exists())
        for operation in ['renameSync','fsyncSync']:
            preload = tmp/(operation+'.mjs')
            preload.write_text("import fs from 'node:fs'; import {syncBuiltinESMExports} from 'node:module';\n"
                               + "fs."+operation+"=()=>{throw Error('injected "+operation+" failure')}; syncBuiltinESMExports();\n",encoding='utf-8')
            r = run('apply',workspace,candidate,meta,approval,good=False,preload=preload)
            check('injected '+operation+' preserves baseline and cleans lock/temp',
                  'injected '+operation in r['stderr'] and current.read_bytes()==old and not lock.exists() and not list(workspace.glob('.current-*.tmp')))
        applied = run('apply',workspace,candidate,meta,approval)
        check('successful retry applies approved candidate',applied['ok'] and applied['historyCount']==1 and applied['currentDigest']==a['candidateDigest'])
        first = current.read_bytes()
        h = run('history',workspace)
        check('history chain and approval stored',len(h['history'])==1 and h['history'][0]['digest']==init['digest'] and h['history'][0]['approval']==a)
        snap = run('snapshot',workspace,init['digest'])
        check('old snapshot matches exact original JSON objects',all(x==read(base/(x['datasetType']+'.json')) for x in snap['datasets']))
        current_snap = run('snapshot',workspace,applied['currentDigest'])
        check('current snapshot matches candidate',all(x==read(candidate/(x['datasetType']+'.json')) for x in current_snap['datasets']))
        run('apply',workspace,candidate,meta,approval,good=False)
        check('stale/no-op approval cannot reapply',current.read_bytes()==first)
        d['records'][0]['revision']=2; d['datasetRevision']=2; d['records'][0]['facts']['requiredLevel']['value']=11; write(w,d)
        plan = run('plan',workspace,candidate,meta)
        check('field diff detects revision and value change',plan['review']['counts']['changed']==1 and any(x['path']==['facts','requiredLevel','value'] for x in plan['review']['changed'][0]['fields']))
        a2 = {k:plan[k] for k in ['baseDigest','candidateDigest','reviewDigest']}; a2['evidence']='Synthetic second approval'
        write(approval,a2)
        bad=copy.deepcopy(d); bad['records'][0]['facts']['requiredLevel']=fact('integer'); write(w,bad)
        check('known-value loss blocked',any(x['code']=='KNOWN_VALUE_LOSS' for x in run('plan',workspace,candidate,meta,good=False)['review']['blockers']))
        bad=copy.deepcopy(d); bad['records']=[]; write(w,bad)
        check('deletion candidate blocked',any(x['code']=='DELETION_CANDIDATE' for x in run('plan',workspace,candidate,meta,good=False)['review']['blockers']))
        bad=copy.deepcopy(d); bad['records'][0]['names']['english']='changed approved name'; write(w,bad)
        check('approved name protected',any(x['code']=='PROTECTED_CHANGE' for x in run('plan',workspace,candidate,meta,good=False)['review']['blockers']))
        write(w,d)
        applied2=run('apply',workspace,candidate,meta,approval)
        check('second update retains linked history',applied2['historyCount']==2 and len(run('history',workspace)['history'])==2)
        final=current.read_bytes()
        corrupt=read(current); corrupt['history'][0]['snapshot'][0]['datasetRevision']+=1; write(current,corrupt)
        check('history corruption detected','History corrupt' in run('history',workspace,good=False)['stderr'])
        current.write_bytes(final)
        corrupt=read(current); corrupt['current'][0]['datasetRevision']+=1; write(current,corrupt)
        check('current corruption detected','Current state corrupt' in run('history',workspace,good=False)['stderr'])
        # Restore the test-only saved state after deliberate corruption, then revalidate its snapshots.
        current.write_bytes(final)
        s=run('snapshot',workspace,applied2['currentDigest'])
        restored=tmp/'restored'; restored.mkdir()
        for x in s['datasets']: write(restored/(x['datasetType']+'.json'),x)
        check('test-only restore from saved state and snapshot revalidation',run('validate',restored)['ok'] and current.read_bytes()==final)
        check('repository datasets unchanged',baseline=={p.name:p.read_bytes() for p in DATA.glob('*.json')})
    print(f'B-05 integration: {len(CASES)} cases passed',flush=True)
if __name__=='__main__': main()
