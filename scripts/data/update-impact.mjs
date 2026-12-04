// E-03: private, read-only update review. No fetch, file write, approval or publication.
import {canonical,makeReview} from './database-review.mjs';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,realpathSync} from 'node:fs';
import {join,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const digest=x=>createHash('sha256').update(canonical(x),'utf8').digest('hex');
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string'&&x.trim().length>0&&x.length<=256&&!/[\x00-\x1f]/.test(x);
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const timestamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(x)&&date(x.slice(0,10))&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,19)===x.slice(0,19);
const same=(a,b)=>canonical(a)===canonical(b);
const index=ds=>new Map(ds.flatMap(d=>d.records.map(r=>[r.id,{type:d.datasetType,r}])));
const unknown=()=>({status:"unknown",value:null});
const version=v=>obj(v)&&Object.keys(v).length===2&&(v.status==="known"?str(v.value):v.status==="unknown"&&v.value===null);
const safePath=p=>typeof p==="string"&&/^docs\/[a-z0-9-]+\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.md$/.test(p);
function sourceOK(s){
 if(!obj(s)||!["official_site","official_api","official_other","community","in_game","user_provided","manual_other","test_fixture"].includes(s.kind)||!date(s.verifiedOn)||s.permission!=="review_allowed")return false;
 if(s.url===null)return !s.kind.startsWith("official");
 if(!str(s.url))return false;
 try{const u=new URL(s.url);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash&&(!u.port||u.port==="443");}catch{return false;}
}
function metaOK(m){
 return obj(m)&&["complete","partial","failed","unknown"].includes(m.acquisitionStatus)&&["live","test","unknown"].includes(m.environment)&&["applied","announced","planned","unknown"].includes(m.releaseStatus)&&["major","minor","balance","hotfix","unknown"].includes(m.changeKind)&&version(m.previousGameVersion)&&version(m.gameVersion)&&version(m.apiVersion)&&version(m.minecraftVersion)&&version(m.wikiVersion)&&sourceOK(m.source)&&typeof m.sameScopeConfirmed==="boolean"&&Number.isSafeInteger(m.maxChanges)&&m.maxChanges>0&&m.maxChanges<=5000&&str(m.reason)&&(m.appliedAt===null||timestamp(m.appliedAt))&&(m.releaseStatus!=="applied"||m.appliedAt!==null)&&(m.appliedAt===null||m.appliedAt.slice(0,10)<=m.source.verifiedOn);
}
function shapeOK(ds,types){
 return Array.isArray(ds)&&ds.length===40&&new Set(ds.map(d=>d?.datasetType)).size===40&&ds.every(d=>obj(d)&&types.includes(d.datasetType)&&Array.isArray(d.records))&&ds.reduce((n,d)=>n+d.records.length,0)<=5000;
}
function refIds(r){
 const ids=new Set();
 function walk(v){
  if(Array.isArray(v)){for(const x of v)walk(x);return;}
  if(!obj(v))return;
  if(typeof v.datasetType==="string"&&typeof v.id==="string"&&v.id.startsWith(v.datasetType+":")){ids.add(v.id);return;}
  if(Object.hasOwn(v,"state")&&v.state!=="known")return;
  for(const x of Object.values(v))walk(x);
 }
 walk(r.references);walk(r.facts);return ids;
}
function reverseGraph(...indexes){
 const graph=new Map();
 for(const ix of indexes)for(const [id,{r}] of ix)for(const ref of refIds(r)){
  if(!graph.has(ref))graph.set(ref,new Set());
  graph.get(ref).add(id);
 }
 return graph;
}
function numeric(before,after){
 const out=[];
 const scalar=(a,b,path,unit,basis)=>{
  if(typeof a!=="number"||typeof b!=="number"||!Number.isFinite(a)||!Number.isFinite(b)||a===b)return;
  const delta=b-a;
  out.push({path,before:a,after:b,unit,basis,delta:Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&Number.isSafeInteger(delta)?delta:null});
 };
 function compare(a,b,path){
  if(!obj(a)||!obj(b)||a.state!=="known"||b.state!=="known"||a.valueType!==b.valueType||a.unit!==b.unit||a.basis!==b.basis||a.unit===null)return;
  if(["integer","number"].includes(a.valueType))scalar(a.value,b.value,path,a.unit,a.basis);
  if(a.valueType==="range")for(const k of ["min","max","base"])scalar(a.value?.[k],b.value?.[k],path+"."+k,a.unit,a.basis);
 }
 for(const [k,a] of Object.entries(before.facts)){
  const b=after.facts[k];compare(a,b,"facts."+k);
  if(a.state==="known"&&b?.state==="known"&&a.valueType==="object"&&b.valueType==="object"&&obj(a.value)&&obj(b.value))for(const [key,sub] of Object.entries(a.value))compare(sub,b.value[key],"facts."+k+"."+key);
 }
 return out;
}
function priority(type,kind,paths){
 if(kind==="missing_candidate")return "high";
 if(kind==="added")return "normal";
 if(paths.some(p=>/^facts\.(steps|prerequisites|conditions|requiredLevel|skillRequirements|equipment|location|entrances|abilityPoints|completionConditions|damage|identifications|health|xp|rewards)(\.|$)/.test(p)))return "high";
 return paths.length?"normal":"metadata_only";
}
function versionState(r,m,live){
 if(r.gameVersion?.status!=="known")return "version_unknown";
 if(!live)return "not_evaluated";
 return r.gameVersion.value===m.gameVersion.value?"matches_target":"different_version_review";
}
function reportBase(){return {schemaVersion:1,publicationAllowed:false,writeAllowed:false,changes:[],impacts:[],unmappedIds:[],warnings:[],blockers:[],counts:null};}
export function analyze({before,after,meta,types,routes,manifest,structureBefore,structureAfter,articleExists=()=>false}){
 const out=reportBase();
 if(!Array.isArray(types)||types.length!==40||new Set(types).size!==40||!obj(routes)||!types.every(k=>typeof routes[k]==="string")||!obj(manifest)||manifest.schemaVersion!==1||!obj(manifest.records)||!metaOK(meta)){
  out.blockers=["INVALID_REVIEW_INPUT"];return out;
 }
 out.context={previousGameVersion:meta.previousGameVersion,gameVersion:meta.gameVersion,apiVersion:meta.apiVersion,minecraftVersion:meta.minecraftVersion,wikiVersion:meta.wikiVersion,environment:meta.environment,releaseStatus:meta.releaseStatus,changeKind:meta.changeKind,source:{kind:meta.source.kind,url:meta.source.url,verifiedOn:meta.source.verifiedOn},acquisitionStatus:meta.acquisitionStatus,sameScopeConfirmed:meta.sameScopeConfirmed,appliedAt:meta.appliedAt};
 if(meta.acquisitionStatus!=="complete"||!meta.sameScopeConfirmed){
  out.blockers=["ACQUISITION_OR_SCOPE_INCOMPLETE"];out.warnings=["MISSING_RECORDS_NOT_EVALUATED"];return out;
 }
 if(!shapeOK(before,types)||!shapeOK(after,types)||!structureBefore?.ok||!structureAfter?.ok){
  out.blockers=["SCHEMA_OR_SNAPSHOT_INVALID"];return out;
 }
 if(new Set([...before,...after].map(d=>d.purpose)).size!==1){out.blockers=["MIXED_PURPOSE"];return out;}
 const r=makeReview(before,after,types,{acquisitionStatus:"complete",source:meta.source.url??meta.source.kind,reason:meta.reason,maxChanges:meta.maxChanges},structureBefore,structureAfter);
 out.blockers=[...new Set(r.blockers.map(b=>b.code))].sort();
 // B-05 may reject a deletion because a reference dangles. Do not infer anything from invalid snapshots.
 if(!r.counts){out.warnings=["B05_VALIDATION_FAILED"];return out;}
 out.snapshotDigests={before:digest(before),after:digest(after),review:digest(r)};
 out.b05ReviewOK=r.ok;
 out.warnings=[...new Set(r.warnings.map(w=>w.code).filter(str))].sort();
 const live=meta.environment==="live"&&meta.releaseStatus==="applied"&&meta.gameVersion.status==="known"&&meta.source.kind.startsWith("official");
 if(!live)out.warnings.push("NOT_CONFIRMED_LIVE_VERSION");
 const a=index(before),b=index(after),graph=reverseGraph(a,b),seeds=[];
 function add(id,kind,fields=[]){
  const type=(b.get(id)??a.get(id)).type;
  const paths=fields.map(x=>x.path.join(".")).filter(p=>/^(facts|names|references|gameVersion|minecraftVersion|lifecycle|tags)(\.|$)/.test(p)).sort();
  const change={id,type,kind,paths,priority:priority(type,kind,paths),numeric:kind==="changed"?numeric(a.get(id).r,b.get(id).r):[],versionState:versionState((b.get(id)??a.get(id)).r,meta,live),status:"review_required"};
  out.changes.push(change);if(kind!=="changed"||paths.length)seeds.push(id);
 }
 for(const x of r.added)add(x.id,"added");
 for(const x of r.changed)add(x.id,"changed",x.fields);
 for(const x of r.removed)add(x.id,"missing_candidate");
 out.changes.sort((x,y)=>x.id.localeCompare(y.id));
 const queue=[...new Set(seeds)].sort(),distance=new Map(queue.map(id=>[id,0]));
 for(let i=0;i<queue.length;i++)for(const dep of [...(graph.get(queue[i])??[])].sort())if(!distance.has(dep)){distance.set(dep,distance.get(queue[i])+1);queue.push(dep);}
 for(const id of [...distance.keys()].sort()){
  const entry=b.get(id)??a.get(id),cat=routes[entry.type],path=Object.hasOwn(manifest.records,id)?manifest.records[id]:null;
  // Only known manifest bindings to existing paths; no guessed generated article.
  const bound=safePath(path)&&path.startsWith("docs/"+cat+"/")&&articleExists(path);
  if(!bound)out.unmappedIds.push(id);
  out.impacts.push({id,type:entry.type,category:cat,article:bound?path:null,distance:distance.get(id),reason:distance.get(id)===0?"direct_change":"reverse_reference",status:"review_required",versionState:versionState(entry.r,meta,live)});
 }
 out.counts={...r.counts,impactedRecords:out.impacts.length,mappedArticles:new Set(out.impacts.map(x=>x.article).filter(Boolean)).size,unmappedRecords:out.unmappedIds.length};
 out.warnings=[...new Set(out.warnings)].sort();
 return out;
}
function structure(ds){
 const p=spawnSync(process.env.WIKI_PYTHON||"python",["-X","utf8",join(ROOT,"scripts/data/validate-structure.py")],{input:JSON.stringify(ds),encoding:"utf8",maxBuffer:16*1024*1024,timeout:120000});
 try{return {ok:p.status===0&&JSON.parse(p.stdout).ok===true};}catch{return {ok:false};}
}
function read(p){return JSON.parse(readFileSync(join(ROOT,p),"utf8"));}
function main(){
 try{
  if(process.argv.length!==2)throw Error("args");
  // Bounded stdin; no input path or output path from the caller.
  const buf=Buffer.alloc(8*1024*1024+1);let n=0;
  while(n<buf.length){const count=readFileSyncChunk(buf,n);if(!count)break;n+=count;}
  if(n>=buf.length)throw Error("input");
  const input=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(buf.subarray(0,n)));
  if(!obj(input)||Object.keys(input).sort().join(",")!=="after,before,meta")throw Error("input");
  const types=read("data/dataset-types.json").types.map(x=>x.key),routes=read("data/publication-routes.json").routes,manifest=read("management/publication-manifest.json");
  const valid=metaOK(input.meta)&&input.meta.acquisitionStatus==="complete"&&input.meta.sameScopeConfirmed&&shapeOK(input.before,types)&&shapeOK(input.after,types);
  const r=analyze({...input,types,routes,manifest,structureBefore:valid?structure(input.before):{ok:false},structureAfter:valid?structure(input.after):{ok:false},articleExists:p=>{try{const f=join(ROOT,p);if(!existsSync(f))return false;const rel=relative(realpathSync(ROOT),realpathSync(f));return !rel.startsWith("..")&&!isAbsolute(rel);}catch{return false;}}});
  console.log(JSON.stringify(r));
  // A report is not an approval, even when B-05 has no blockers.
  if(r.counts===null)process.exitCode=1;
 }catch{console.log(JSON.stringify({...reportBase(),blockers:["INPUT_REJECTED"]}));process.exitCode=1;}
}
import {readSync} from 'node:fs';
function readFileSyncChunk(buf,offset){return readSync(0,buf,offset,buf.length-offset,null);}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
