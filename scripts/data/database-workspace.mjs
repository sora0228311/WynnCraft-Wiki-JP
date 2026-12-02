import {readFileSync,readdirSync,statSync,realpathSync,existsSync,mkdirSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync} from 'node:fs';
import {resolve,join,relative,isAbsolute,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {canonical,validate,makeReview,verifyState,nextState} from './database-review.mjs';
const ROOT=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
const types=JSON.parse(readFileSync(join(ROOT,'data/dataset-types.json'),'utf8')).types.map(x=>x.key);
const digest=x=>createHash('sha256').update(canonical(x),'utf8').digest('hex');
const read=p=>JSON.parse(readFileSync(p,'utf8'));
function structure(d){
 const result=spawnSync(process.env.WIKI_PYTHON||'python',['-X','utf8',join(ROOT,'scripts/data/validate-structure.py')],{input:JSON.stringify(d),encoding:'utf8',maxBuffer:16*1024*1024,timeout:120000});
 if(result.error)return {ok:false,errors:[{code:'SCHEMA_EXECUTION_FAILED',message:result.error.message}]};
 try{const r=JSON.parse(result.stdout);return {...r,ok:result.status===0&&r.ok===true};}catch{return {ok:false,errors:[{code:'SCHEMA_OUTPUT_INVALID'}]};}
}
function loadDir(path){
 const dir=realpathSync(path);
 if(!statSync(dir).isDirectory())throw Error('Dataset directory required');
 const names=readdirSync(dir).filter(x=>x.endsWith('.json'));
 if(names.length!==types.length||types.some(k=>!names.includes(k+'.json')))throw Error('Exactly 40 named datasets required');
 return types.map(k=>{const d=read(join(dir,k+'.json'));if(d.datasetType!==k)throw Error('Filename/type mismatch');return d;});
}
function assertOutside(path){
 const rel=relative(ROOT,path);
 if(rel===''||(!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel)))throw Error('Workspace must be outside repository');
}
function outside(path,create=false){
 const dir=resolve(path);assertOutside(dir);
 if(!existsSync(dir)){
  if(!create)throw Error('Workspace does not exist');
  const parent=realpathSync(dirname(dir));assertOutside(parent);
  mkdirSync(dir,{mode:0o700});
 }
 const real=realpathSync(dir);assertOutside(real);
 if(!statSync(real).isDirectory())throw Error('Workspace directory required');
 return real;
}
function atomicWrite(dir,value){
 const target=join(dir,'current.json'),tmp=join(dir,'.current-'+randomUUID()+'.tmp');let fd;
 try{
  fd=openSync(tmp,'wx',0o600);writeFileSync(fd,JSON.stringify(value,null,2)+'\n','utf8');fsyncSync(fd);closeSync(fd);fd=undefined;
  if(digest(read(tmp))!==digest(value))throw Error('Temporary state verification failed');
  renameSync(tmp,target);
 }finally{if(fd!==undefined)closeSync(fd);if(existsSync(tmp))unlinkSync(tmp);}
}
function locked(dir,fn){
 const lock=join(dir,'.update.lock'),fd=openSync(lock,'wx',0o600);
 try{return fn();}finally{closeSync(fd);unlinkSync(lock);}
}
const state=dir=>verifyState(read(join(dir,'current.json')),digest);
const prepare=(before,after,meta)=>makeReview(before,after,types,meta,structure(before),structure(after));
const output=x=>console.log(JSON.stringify(x,null,2));
try{
 const [cmd,...args]=process.argv.slice(2);
 if(cmd==='validate'&&args.length===1){
  const d=loadDir(args[0]),r=validate(d,types,structure(d));output(r);if(!r.ok)process.exitCode=1;
 }else if(cmd==='init'&&args.length===2){
  const d=loadDir(args[1]),r=validate(d,types,structure(d));if(!r.ok||d.some(x=>x.purpose!=='game_data'))throw Error('Baseline invalid');
  const dir=outside(args[0],true);locked(dir,()=>{if(existsSync(join(dir,'current.json')))throw Error('Already initialized');atomicWrite(dir,{schemaVersion:1,current:d,currentDigest:digest(d),history:[]});});output({ok:true,digest:digest(d)});
 }else if(cmd==='plan'&&args.length===3){
  const s=state(outside(args[0])),d=loadDir(args[1]),meta=read(args[2]),review=prepare(s.current,d,meta);
  output({review,baseDigest:s.currentDigest,candidateDigest:digest(d),reviewDigest:digest(review)});if(!review.ok)process.exitCode=1;
 }else if(cmd==='apply'&&args.length===4){
  const dir=outside(args[0]);locked(dir,()=>{const s=state(dir),d=loadDir(args[1]),review=prepare(s.current,d,read(args[2])),approval=read(args[3]);const next=nextState(s,d,review,approval,digest,new Date().toISOString());atomicWrite(dir,next);output({ok:true,currentDigest:next.currentDigest,historyCount:next.history.length});});
 }else if(cmd==='history'&&args.length===1){
  const s=state(outside(args[0]));output({currentDigest:s.currentDigest,history:s.history.map(({snapshot,...rest})=>rest)});
 }else if(cmd==='snapshot'&&args.length===2){
  const s=state(outside(args[0])),d=s.currentDigest===args[1]?s.current:s.history.find(e=>e.digest===args[1])?.snapshot;if(!d)throw Error('Snapshot not found');output({digest:args[1],datasets:d});
 }else throw Error('Usage: validate <data-dir> | init <external-workspace> <data-dir> | plan <workspace> <candidate-dir> <metadata.json> | apply <workspace> <candidate-dir> <metadata.json> <approval.json> | history <workspace> | snapshot <workspace> <digest>');
}catch(e){console.error(e.message);process.exitCode=1;}
