// E-04: private review envelope only; no network, file writes, approval or publication.
import {readFileSync,readdirSync,lstatSync,readSync} from 'node:fs';
import {join,posix} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {canonical,validate} from './database-review.mjs';
import {displayName} from './translations.mjs';
import {planPublication} from './wiki-publication.mjs';
import {inspectRecords,summarize} from './quality-audit.mjs';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const read=p=>JSON.parse(readFileSync(join(ROOT,p),'utf8'));
const txt=p=>readFileSync(join(ROOT,p),'utf8');
const hash=s=>createHash('sha256').update(s).digest('hex');
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',');
const norm=s=>String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const md=s=>String(s??'').replace(/[\r\n\t]+/g,' ').replace(/[&<>\[\]()|#*!_~\x60\\]/g,c=>'&#'+c.codePointAt(0)+';');
const validPath=p=>typeof p==='string'&&/^docs\/[a-z0-9-]+\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.md$/.test(p);
const fail=code=>{throw Error(code)};
const need=(ok,code)=>{if(!ok)fail(code)};
const py=(script,args=[],input)=>spawnSync(process.env.WIKI_PYTHON||'python',['-X','utf8',...(script==='-c'?['-c',...args]:[join(ROOT,script),...args])],{input,encoding:'utf8',timeout:180000,maxBuffer:32*1024*1024});
function runJSON(p,code){try{need(p.status===0,code);return JSON.parse(p.stdout);}catch{fail(code);}}
function files(dir,prefix=''){
 const out={};for(const n of readdirSync(dir).sort()){const p=join(dir,n),k=prefix+n,s=lstatSync(p);need(!s.isSymbolicLink(),'SYMLINK');if(s.isDirectory())Object.assign(out,files(p,k+'/'));else if(s.isFile())out[k]=s.size;}return out;
}
export function outline(body){
 need(typeof body==='string'&&body.length<=512000,'TEMPLATE_SIZE');
 const sections=[],slots=[];let fenced=false,heading=null;
 for(const line of body.split(/\r?\n/)){
  if(/^\s*(?:\x60{3,}|~{3,})/.test(line)){fenced=!fenced;continue;}
  if(fenced)continue;
  const h=line.match(/^(#{2,6})\s+(.+?)\s*$/);
  if(h){heading={key:'s'+(sections.length+1),level:h[1].length,label:h[2]};sections.push(heading);}
  const row=line.match(/^\|\s*([^|]+?)\s*\|\s*(?:未記入|未確認|未登録|未評価)\s*\|/);
  if(row)slots.push({key:'r'+(slots.length+1),section:heading?.key??null,label:row[1].trim()});
 }
 return {sections,slots,templateHash:hash(body)};
}
export function renderFact(f){
 if(!f||f.state==='unregistered')return '未登録';
 if(f.state==='unknown')return '未確認';
 if(f.state==='not_applicable')return '対象外';
 if(f.state!=='known')fail('FACT_STATE');
 function val(v){
  if(v===null)return '未確認';
  if(typeof v==='boolean')return v?'はい':'いいえ';
  if(typeof v!=='object')return md(v);
  if(Array.isArray(v))return v.length?v.map(val).join('；'):'なし（確認済み）';
  if(Object.hasOwn(v,'datasetType')&&Object.hasOwn(v,'id'))return '参照ID '+md(v.id)+'（関連名称要確認）';
  if(Object.hasOwn(v,'state')&&Object.hasOwn(v,'valueType'))return renderFact(v);
  if(['x','y','z'].every(k=>Object.hasOwn(v,k)))return 'X: '+md(v.x)+' Y: '+md(v.y)+' Z: '+md(v.z);
  if(Object.hasOwn(v,'min')&&Object.hasOwn(v,'max'))return md(v.min)+' ～ '+md(v.max)+(v.base==null?'':'（基礎値 '+md(v.base)+'）');
  return Object.entries(v).map(([k,x])=>md(k)+'：'+val(x)).join('；');
 }
 return val(f.value)+(f.unit?' '+md(f.unit):'')+'（根拠 '+md(f.basis)+'／確認日 '+md(f.verifiedOn)+'／出典 '+f.sourceIds.map(md).join('、')+'）';
}
export function draftBody(record,template,mapping,labels){
 need(Array.isArray(mapping)&&mapping.length<=200,'MAPPING');
 const slots=new Map(template.slots.map(s=>[s.key,s])),mapped=new Map();
 for(const x of mapping){need(exact(x,['slot','field'])&&slots.has(x.slot)&&Object.hasOwn(record.facts,x.field)&&!mapped.has(x.slot),'MAPPING');mapped.set(x.slot,x.field);}
 const missing=[],used=new Set(),parts=['# '+md(displayName(record.names)),'','> 編集用・未承認の下書き。公開不可。','',
 '**最終更新日：** 未確定（公開承認後に設定）','**対応Wynncraftゲームバージョン：** '+(record.gameVersion.status==='known'?md(record.gameVersion.value):'未確認'),
 '**情報確認日：** '+md(record.verifiedOn??'未確認'),'**情報源：** 下記出典欄を参照','**固有ID：** '+md(record.id),''];
 const group=section=>{
  const rows=template.slots.filter(s=>s.section===section);
  if(rows.length){parts.push('| 項目 | 内容 |','| --- | --- |');for(const s of rows){const k=mapped.get(s.key),f=k?record.facts[k]:null;if(k)used.add(k);if(!f||['unknown','unregistered'].includes(f.state))missing.push({slot:s.key,field:k??null});parts.push('| '+md(s.label)+' | '+renderFact(f)+' |');}parts.push('');}
  else if(section!==null){missing.push({section,field:null});parts.push('未確認（本文の調査・編集が必要）','');}
 };
 group(null);
 for(const s of template.sections){parts.push('#'.repeat(s.level)+' '+md(s.label),'');group(s.key);}
 parts.push('## 構造化データ確認欄（編集用）','','| 項目 | 内容 |','| --- | --- |');
 for(const [k,f] of Object.entries(record.facts)){if(['unknown','unregistered'].includes(f.state))missing.push({field:k});if(!used.has(k))parts.push('| '+md(labels[k]??k)+' | '+renderFact(f)+' |');}
 parts.push('','## 出典確認欄（編集用）','');
 for(const s of record.sources)parts.push('- '+md(s.id)+'：'+md(s.title)+'（'+md(s.kind)+'／取得 '+md(s.retrievedAt??'未確認')+'） '+md(s.url??'URL未確認'));
 parts.push('','利用許諾・原文との照合・攻略成立・翻訳・ネタバレ対策は別途確認。','');
 return {body:parts.join('\n'),missing};
}
export function createCandidate({item,record,type,template,labels,route,old,manifest,existingTitles,priority='normal'}){
 need(exact(item,['mode','id','template','path','expectedHash','mapping'])&&['new','partial','rewrite'].includes(item.mode),'ITEM');
 need(validPath(item.path)&&item.path.startsWith('docs/'+route+'/')&&!item.path.includes('/records/')&&!item.path.endsWith('/index.md'),'PATH');
 const managed=Object.hasOwn(manifest.files,item.path)||Object.values(manifest.records).includes(item.path)||Object.keys(manifest.blocks).some(k=>k.startsWith(item.path+'#'));
 need(!managed,'B06_MANAGED_ARTICLE');
 const newMode=item.mode==='new';
 need(newMode?old===null&&item.expectedHash===null:typeof old==='string'&&item.expectedHash===hash(old),'BASE_HASH_OR_EXISTENCE');
 const title=norm(displayName(record.names)),english=norm(record.names.english);
 if(newMode)need(!existingTitles.some(t=>norm(t)===title||norm(t)===english||(english!==''&&(norm(t).startsWith(english+'(')||norm(t).startsWith(english+' (')))),'DUPLICATE_TITLE');
 const d=draftBody(record,template,item.mapping,labels);
 // Partial update is append-only. Rewrite is an independent alternative, never a replacement.
 const body=item.mode==='partial'?old+'\n\n## 追加調査候補（未承認・編集用）\n\n'+d.body.replace(/^# /m,'### ').replace(/^#{2,6} /gm,m=>'#'.repeat(Math.min(6,m.length+1))+' '):d.body;
 return {mode:item.mode,id:item.id,type,path:item.path,template:item.template,templateHash:template.templateHash,priority,baseHash:old===null?null:hash(old),candidateHash:hash(body),originalPreserved:item.mode==='partial'?body.startsWith(old):null,alternativeOnly:item.mode==='rewrite',body,missing:d.missing,diff:{beforeHash:old===null?null:hash(old),afterHash:hash(body),before:old,after:body},publicationAllowed:false,reviewStatus:'hold'};
}
function main(){
 const types=read('data/dataset-types.json').types.map(x=>x.key),cfg=read('data/publication-routes.json'),manifest=read('management/publication-manifest.json');
 const tf=files(join(ROOT,'templates')),catalog=Object.keys(tf).filter(k=>/^[a-z0-9-]+\.md$/.test(k)).map(k=>({name:k,...outline(txt('templates/'+k))}));
 need(catalog.length===68&&Object.keys(tf).length===68,'TEMPLATE_REGISTRY');
 if(process.argv[2]==='--catalog'&&process.argv.length===3){console.log(JSON.stringify({count:catalog.length,templates:catalog,publicationAllowed:false}));return;}
 need(process.argv.length===2,'ARGS');
 const buf=Buffer.alloc(8*1024*1024+1);let n=0;while(n<buf.length){const k=readSync(0,buf,n,buf.length-n,null);if(!k)break;n+=k;}need(n<buf.length,'INPUT_LIMIT');
 const x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,n)));
 need(exact(x,['ingestion','update','items'])&&Array.isArray(x.items)&&x.items.length>0&&x.items.length<=30,'BATCH');
 const ds=types.map(k=>read('data/datasets/'+k+'.json'));
 const s=runJSON(py('scripts/data/validate-structure.py',[],JSON.stringify(ds)),'SCHEMA_FAILED');
 need(validate(ds,types,s).ok,'B05_REJECTED');
 const req=Object.fromEntries(types.map(k=>[k,read('data/schemas/categories/'+k+'.schema.json').allOf[1].properties.records.items.properties.facts.required]));
 const quality=inspectRecords(ds,types,s,req);
 const index=new Map(ds.flatMap(d=>d.records.map(r=>[r.id,{type:d.datasetType,record:r}])));
 if(x.ingestion!==null){
  const r=runJSON(py('scripts/data/ingest-candidates.py',[],JSON.stringify(x.ingestion)),'E02_REJECTED');
  need(r.ok&&r.publicationAllowed===false,'E02_REJECTED');
  for(const a of r.candidates){need(!index.has(a.record.id),'DUPLICATE_ID');index.set(a.record.id,{type:a.datasetType,record:a.record});}
 }
 let impacts=[];
 if(x.update!==null){
  const p=spawnSync(process.execPath,[join(ROOT,'scripts/data/update-impact.mjs')],{input:JSON.stringify(x.update),encoding:'utf8',timeout:300000,maxBuffer:32*1024*1024});
  const r=runJSON(p,'E03_REJECTED');need(r.counts!==null&&r.publicationAllowed===false,'E03_REJECTED');impacts=r.changes;
 }
 const ids=Object.keys(manifest.records),bindings=Object.fromEntries(ids.filter(id=>!Object.hasOwn(manifest.files,manifest.records[id])).map(id=>[id,manifest.records[id]]));
 const pub=planPublication({ids,bindings,date:'2026-12-05',reason:'E04 read-only review',maxFiles:5000});need(pub.changes.length===0,'B06_DRIFT');
 const df=files(join(ROOT,'docs')),titles=Object.keys(df).filter(k=>k.endsWith('.md')).map(k=>txt('docs/'+k).match(/^# (.+)$/m)?.[1]??'');
 const seen=new Set(),seenId=new Set(),drafts=[];
 for(const item of x.items){
  need(obj(item)&&!seen.has(item.path)&&!seenId.has(item.id),'BATCH_DUPLICATE');
  const e=index.get(item.id),template=catalog.find(t=>t.name===item.template);need(e&&template,'RECORD_OR_TEMPLATE');
  need(cfg.routes[e.type],'ROUTE');need(validPath(item.path),'PATH');
  const old=Object.hasOwn(df,item.path.slice(5))?txt(item.path):null;
  const d=createCandidate({item,...e,template,labels:cfg.labels,route:cfg.routes[e.type],old,manifest,existingTitles:titles,priority:impacts.find(i=>i.id===item.id)?.priority??'normal'});
  need(d.body.length<=512000,'DRAFT_SIZE');drafts.push(d);seen.add(item.path);seenId.add(item.id);titles.push(displayName(e.record.names));
 }
 const scan=runJSON(py('-c',["import sys,json;sys.path.insert(0,sys.argv[1]);from quality_articles import article; x=json.load(sys.stdin);print(json.dumps([article(d['path'][5:],d['body'],set(x['files'])) for d in x['drafts']]))".replace('from quality_articles import article','import importlib;article=importlib.import_module("quality-articles").article'),join(ROOT,'scripts/data')],JSON.stringify({files:[...Object.keys(df),...drafts.map(d=>d.path.slice(5))],drafts:drafts.map(({path,body})=>({path,body}))})),'F03_ARTICLE_SCAN');
 for(let i=0;i<drafts.length;i++)drafts[i].quality=summarize(scan[i].map(a=>({severity:a.severity,code:a.code,scope:'article'})).concat([{severity:'hold',code:'DRAFT_UNAPPROVED',scope:'draft'},{severity:'unconfirmed',code:'HUMAN_REVIEW_REQUIRED',scope:'draft'}]),{missing:drafts[i].missing.length});
 console.log(JSON.stringify({ok:true,publicationAllowed:false,writeAllowed:false,reviewStatus:'hold',counts:{templates:catalog.length,drafts:drafts.length,new:drafts.filter(d=>d.mode==='new').length,partial:drafts.filter(d=>d.mode==='partial').length,rewrite:drafts.filter(d=>d.mode==='rewrite').length,baselineRecordIssues:quality.issues.length},drafts}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{main();}catch(e){console.log(JSON.stringify({ok:false,publicationAllowed:false,writeAllowed:false,drafts:[],error:/^[A-Z][A-Z0-9_]{0,80}$/.test(e.message)?e.message:'DRAFT_REJECTED'}));process.exitCode=1;}}
