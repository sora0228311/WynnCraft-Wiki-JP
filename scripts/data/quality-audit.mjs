// F-03: private diagnostics only. No repair, fetch, approval, or publish.
import {readFileSync,readSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {validate,canonical} from './database-review.mjs';
import {analyze} from './update-impact.mjs';
import {planPublication} from './wiki-publication.mjs';
import {createHash} from 'node:crypto';
import C from '../../docs/javascripts/changelog-core.js';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const read=p=>JSON.parse(readFileSync(join(ROOT,p),'utf8'));
const text=p=>readFileSync(join(ROOT,p),'utf8');
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const digest=x=>createHash('sha256').update(canonical(x),'utf8').digest('hex');
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const safeCode=x=>typeof x==='string'&&/^[A-Z][A-Z0-9_]{0,80}$/.test(x)?x:"VALIDATOR_DIAGNOSTIC";
const issue=(severity,code,scope,extra={})=>({severity,code,scope,...extra});
const py=(path,input)=>spawnSync(process.env.WIKI_PYTHON||"python",["-X","utf8",join(ROOT,path)],{input,encoding:"utf8",timeout:150000,maxBuffer:16*1024*1024});
function structure(ds){
 try{const p=py("scripts/data/validate-structure.py",JSON.stringify(ds));const v=JSON.parse(p.stdout);return {ok:p.status===0&&v.ok===true};}catch{return {ok:false};}
}
function safeUrl(s){
 if(s===null)return true;
 if(typeof s!=="string")return false;
 try{const u=new URL(s);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password&&!u.search&&!u.hash;}catch{return false;}
}
export function inspectRecords(ds,types,struct,required,gameVersion=null){
 const issues=[];const add=(s,c,k,id,field)=>issues.push(issue(s,c,k,{id,field}));
 if(!struct?.ok)return {issues:[issue("error","SCHEMA_FAILED","datasets")],records:null};
 const checked=validate(ds,types,struct);
 for(const x of checked.errors??[])issues.push(issue("error",safeCode(x.code),"B05"));
 for(const x of checked.warnings??[])issues.push(issue("warning",safeCode(x.code),"B05"));
 // Semantic checks can reject corrupt records. Never walk a structurally invalid record.
 let count=0;
 for(const d of ds)for(const r of d.records){
  count++;const k=d.datasetType,id=r.id;
  if(d.purpose!=="game_data"||r.approval.status!=="approved")add("hold","UNAPPROVED_OR_FIXTURE",k,id,"approval");
  if(r.verificationStatus!=="verified"||!date(r.verifiedOn))add("unconfirmed","RECORD_VERIFICATION_REQUIRED",k,id,"verifiedOn");
  if(r.gameVersion.status!=="known")add("unconfirmed","GAME_VERSION_UNKNOWN",k,id,"gameVersion");
  else if(gameVersion!==null&&r.gameVersion.value!==gameVersion)add("unconfirmed","VERSION_MISMATCH_REVIEW",k,id,"gameVersion");
  if(r.lifecycle!=="current")add("unconfirmed","LIFECYCLE_REVIEW",k,id,"lifecycle");
  if(r.names.englishStatus!=="known"||["unknown","untranslated"].includes(r.names.japaneseStatus))add("unconfirmed","TRANSLATION_REVIEW",k,id,"names");
  if(!r.sources.length)add("unconfirmed","SOURCE_MISSING",k,id,"sources");
  for(const s of r.sources){
   if(!safeUrl(s.url))add("error","SOURCE_URL_REVIEW",k,id,"sources");
   if(!s.url||!s.retrievedAt)add("unconfirmed","SOURCE_METADATA_INCOMPLETE",k,id,"sources");
  }
  // Existing common schema has no licensing attestation. Do not infer it from approval.
  add("unconfirmed","PERMISSION_HUMAN_REVIEW",k,id,"sources");
  for(const field of required[k]??[]){
   const f=r.facts[field];
   if(!f)add("error","REQUIRED_FIELD_MISSING",k,id,field);
   else if(["unknown","unregistered"].includes(f.state))add("unconfirmed","REQUIRED_VALUE_UNKNOWN",k,id,field);
  }
  function scan(v,field){
   if(Array.isArray(v)){for(const x of v)scan(x,field);return;}
   if(typeof v==="number"&&(!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER))add("error","UNSAFE_NUMBER",k,id,field);
   if(!obj(v))return;
   if(v.state==="known"&&v.valueType==="range"&&v.value?.base!=null&&(v.value.base<v.value.min||v.value.base>v.value.max))add("warning","RANGE_BASE_REVIEW",k,id,field);
   if(v.state&&v.state!=="known")return;
   for(const x of Object.values(v))scan(x,field);
  }
  for(const [field,f] of Object.entries(r.facts))scan(f,field);
 }
 if(!count)issues.push(issue("unconfirmed","NO_GAME_RECORDS","datasets"));
 return {issues,records:count};
}
export function inspectHistory(history,home,expected){
 const issues=[];
 const entries=history.split(/^## /m).slice(1).filter(s=>!s.startsWith("バージョンの付け方")).map(s=>{const [title,...body]=s.split("\n");return {title,body:body.join("\n").replace(/^- /gm,"")};});
 const p=C.prepare(entries),rows=C.query(p.rows).rows;
 if(p.bad.length||!rows.length||rows[0].version!==expected||!history.includes("**"+expected+"**")||!home.includes("**"+expected+"**"))issues.push(issue("error","HISTORY_VERSION_MISMATCH","changelog"));
 const latest=(home.split("## 最新の更新履歴")[1]??"").split("## ")[0].split("\n").filter(l=>/^\| \d{4}年/.test(l));
 if(latest.length!==5||rows.slice(0,5).some((r,i)=>{const [y,m,d]=r.date.split("-");return !latest[i]?.includes(y+"年"+Number(m)+"月"+Number(d)+"日")||!r.tasks.length||!latest[i]?.includes(r.tasks[0]);}))issues.push(issue("error","HOME_HISTORY_MISMATCH","changelog"));
 return issues;
}
export function summarize(issues,counts){
 const totals={error:0,warning:0,unconfirmed:0,hold:0};
 for(const x of issues)totals[x.severity]++;
 return {schemaVersion:1,publicationAllowed:false,writeAllowed:false,automatedInspectionCompleted:true,reviewStatus:totals.error||totals.hold||totals.unconfirmed?"hold":"human_review_required",counts,totals,issues};
}
function requiredFields(types){return Object.fromEntries(types.map(k=>[k,read("data/schemas/categories/"+k+".schema.json").allOf[1].properties.records.items.properties.facts.required]));}
function audit(){
 const types=read("data/dataset-types.json").types.map(x=>x.key),ds=types.map(k=>read("data/datasets/"+k+".json"));
 const struct=structure(ds),d=inspectRecords(ds,types,struct,requiredFields(types));
 const p=py("scripts/data/quality-articles.py");
 let article;try{article=JSON.parse(p.stdout);if(!Array.isArray(article.issues))throw Error("scan");}catch{article={pages:0,issues:[{severity:"error",code:"ARTICLE_SCAN_FAILED",path:null}]};}
 const issues=[...d.issues,...article.issues.map(x=>issue(x.severity,x.code,"article",{path:x.path})),...inspectHistory(text("docs/changelog.md"),text("docs/index.md"),read("management/tasks.json").wikiVersion)];
 let changes=null;
 try{
  const m=read("management/publication-manifest.json"),ids=Object.keys(m.records),bindings=Object.fromEntries(ids.filter(id=>!Object.hasOwn(m.files,m.records[id])).map(id=>[id,m.records[id]]));
  const plan=planPublication({ids,bindings,date:"2026-12-04",reason:"F03 read-only audit",maxFiles:5000});
  changes=plan.changes.length;
  if(changes)issues.push(issue("hold","B06_PUBLICATION_DRIFT","publication",{changedFiles:changes}));
 }catch{issues.push(issue("error","B06_PLAN_REJECTED","publication"));}
 return summarize(issues,{datasetTypes:types.length,records:d.records,articlePages:article.pages,publicationChanges:changes});
}
function stdin(){
 const b=Buffer.alloc(8*1024*1024+1);let n=0;
 while(n<b.length){const k=readSync(0,b,n,b.length-n,null);if(!k)break;n+=k;}
 if(n===b.length)throw Error("limit");return new TextDecoder("utf-8",{fatal:true}).decode(b.subarray(0,n));
}
function review(mode){
 const input=stdin();
 if(mode==="--ingestion"){
  const p=py("scripts/data/ingest-candidates.py",input),r=JSON.parse(p.stdout);
  if(p.status!==0||!r.ok)return summarize([issue("error","E02_CANDIDATE_REJECTED","ingestion")],{candidates:0});
  return summarize([issue("hold","UNAPPROVED_CANDIDATES","ingestion"),issue("unconfirmed","PERMISSION_HUMAN_REVIEW","ingestion")],{candidates:r.candidates.length});
 }
 const x=JSON.parse(input);if(!obj(x)||Object.keys(x).sort().join(",")!=="after,before,meta")throw Error("input");
 const types=read("data/dataset-types.json").types.map(x=>x.key),routes=read("data/publication-routes.json").routes,manifest=read("management/publication-manifest.json");
 const r=analyze({...x,types,routes,manifest,structureBefore:structure(x.before),structureAfter:structure(x.after)});
 const issues=[issue("hold","UPDATE_REVIEW_NOT_APPROVAL","update"),...r.blockers.map(c=>issue("hold",safeCode(c),"B05")),...r.warnings.map(c=>issue("unconfirmed",safeCode(c),"E03"))];
 if(r.counts===null)issues.push(issue("error","E03_COMPARISON_REJECTED","update"));
 return summarize(issues,{changes:r.counts?.total??null,impacts:r.counts?.impactedRecords??null});
}
function main(){
 try{
  const args=process.argv.slice(2);
  const r=args.length===0?audit():args.length===1&&["--ingestion","--update"].includes(args[0])?review(args[0]):null;
  if(!r)throw Error("args");
  console.log(JSON.stringify(r));if(r.totals.error)process.exitCode=1;
 }catch{console.log(JSON.stringify(summarize([issue("error","AUDIT_FAILED","input")],{})));process.exitCode=1;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
