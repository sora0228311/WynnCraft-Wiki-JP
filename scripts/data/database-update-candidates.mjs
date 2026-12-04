// E-05: bounded offline review; never apply, approve, fetch or persist.
import {readSync,readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {canonical,makeReview} from './database-review.mjs';
import {inspectRecords,summarize} from './quality-audit.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const read=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const hash=x=>createHash('sha256').update(canonical(x)).digest('hex');
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...ks].sort().join(',');
const requireOK=(v,c)=>{if(!v)throw Error(c)};
const text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=500&&!/[\x00-\x1f]/.test(x);
const hold=()=>({schemaVersion:1,publicationAllowed:false,writeAllowed:false,reviewStatus:'hold',candidates:[],counts:null});
export function acquisitionGate(m){
 requireOK(exact(m,['acquisitionStatus','sameScopeConfirmed','source','reason','maxChanges','baseDigest']),'META');
 requireOK(['complete','partial','failed','unknown'].includes(m.acquisitionStatus)&&typeof m.sameScopeConfirmed==='boolean'&&text(m.source)&&text(m.reason)&&Number.isSafeInteger(m.maxChanges)&&m.maxChanges>=1&&m.maxChanges<=5000&&typeof m.baseDigest==='string'&&/^[a-f0-9]{64}$/.test(m.baseDigest),'META');
 return m.acquisitionStatus==='complete'&&m.sameScopeConfirmed;
}
export function projectReview(r, before, after, m, types){
 const out=hold();
 if(!r.counts)return {...out,blockers:['VALIDATION_FAILED']};
 const blockers=[...new Set(r.blockers.map(b=>b.code))].sort();
 const byId=new Map([...before,...after].flatMap(d=>d.records.map(v=>[v.id,d.datasetType])));
 const base=new Map(before.flatMap(d=>d.records.map(v=>[v.id,v])));
 const next=new Map(after.flatMap(d=>d.records.map(v=>[v.id,v])));
 const candidate=(id,kind,fields=[])=>({id,type:byId.get(id),kind,status:'hold',beforeDigest:base.has(id)?hash(base.get(id)):null,afterDigest:next.has(id)?hash(next.get(id)):null,changedPaths:fields.map(f=>f.path),reason:m.reason});
 const candidates=[...r.added.map(v=>candidate(v.id,'new')),...r.changed.map(v=>candidate(v.id,'change',v.fields)),...r.removed.map(v=>candidate(v.id,'missing_candidate'))].sort((a,b)=>a.id.localeCompare(b.id));
 if(blockers.includes('LARGE_CHANGE'))return {...out,blockers,counts:r.counts};
 return {...out,blockers,counts:r.counts,candidates,byDataset:types.map(type=>({type,new:candidates.filter(c=>c.type===type&&c.kind==='new').length,change:candidates.filter(c=>c.type===type&&c.kind==='change').length,missing:candidates.filter(c=>c.type===type&&c.kind==='missing_candidate').length})),snapshotDigests:{before:hash(before),after:hash(after),review:hash(r)},datasetChanges:r.datasetChanges};
}
function run(cmd,args,input,code){
 const p=spawnSync(cmd,args,{input:JSON.stringify(input),encoding:'utf8',timeout:180000,maxBuffer:32*1024*1024});
 requireOK(p.status===0,code);return JSON.parse(p.stdout);
}
function main(){
 requireOK(process.argv.length===2,'ARGS');
 const buf=Buffer.alloc(8*1024*1024+1);let n=0;while(n<buf.length){const k=readSync(0,buf,n,buf.length-n,null);if(!k)break;n+=k;}
 requireOK(n<buf.length,'INPUT_LIMIT');
 const x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,n)));
 requireOK(exact(x,['before','after','meta']),'INPUT');
 if(!acquisitionGate(x.meta)){console.log(JSON.stringify({...hold(),blockers:['ACQUISITION_OR_SCOPE_INCOMPLETE']}));process.exitCode=1;return;}
 const types=read('data/dataset-types.json').types.map(t=>t.key);
 const shape=ds=>Array.isArray(ds)&&ds.length===40&&new Set(ds.map(d=>d?.datasetType)).size===40&&ds.every(d=>types.includes(d?.datasetType)&&Array.isArray(d.records))&&ds.reduce((n,d)=>n+d.records.length,0)<=5000;
 requireOK(shape(x.before)&&shape(x.after),'SNAPSHOT_SHAPE');
 requireOK(hash(x.before)===x.meta.baseDigest,'BASE_DIGEST');
 requireOK(new Set([...x.before,...x.after].map(d=>d.purpose)).size===1,'MIXED_PURPOSE');
 const live=types.map(k=>read('data/datasets/'+k+'.json'));
 if(x.before[0].purpose==='game_data')requireOK(hash(x.before)===hash(live),'STALE_BASELINE');
 const py=process.env.WIKI_PYTHON||'python';
 const structure=ds=>run(py,['-X','utf8',join(root,'scripts/data/validate-structure.py')],ds,'SCHEMA_REJECTED');
 const a=structure(x.before),b=structure(x.after);
 const review=makeReview(x.before,x.after,types,x.meta,a,b);
 const out=projectReview(review,x.before,x.after,x.meta,types);
 if(out.counts!==null){
 const required=Object.fromEntries(types.map(k=>[k,read('data/schemas/categories/'+k+'.schema.json').allOf[1].properties.records.items.properties.facts.required]));
 const quality=inspectRecords(x.after,types,b,required);
 out.quality=summarize(quality.issues,{records:x.after.reduce((n,d)=>n+d.records.length,0)});
 }
 console.log(JSON.stringify(out));if(out.counts===null||out.blockers.includes('LARGE_CHANGE'))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{main()}catch(e){console.log(JSON.stringify({...hold(),blockers:[/^[A-Z_]+$/.test(e.message)?e.message:'INPUT_REJECTED']}));process.exitCode=1;}}
