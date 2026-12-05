// E-06: read-only version candidate, no commit, approval, network or persistence.
import {readFileSync,readSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import C from '../../docs/javascripts/changelog-core.js';
import {inspectHistory} from './quality-audit.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
export const paths=['AGENTS.md','docs/index.md','docs/changelog.md','management/tasks.json','management/progress.json'];
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
const check=(v,c)=>{if(!v)throw Error(c)};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...keys].sort().join(',');
export function snapshot(files){return Object.fromEntries(paths.map(p=>[p,hash(files[p])]));}
export function nextVersion(current,tier){
 const v=C.version(current);check(v&&current.startsWith('ver.'),'VERSION');
 const i=['major','minor','patch'].indexOf(tier);check(i>=0,'TIER');
 check(!(v[0]===0&&i===0),'FORMAL_RELEASE_REQUIRES_SEPARATE_APPROVAL');
 v[i]++;check(Number.isSafeInteger(v[i]),'VERSION_OVERFLOW');for(let j=i+1;j<3;j++)v[j]=0;
 return 'ver.'+v.join('.');
}
const marker='## 最新の更新履歴';
const verPattern=/現在のWikiバージョン：\*\*(ver\.\d+\.\d+\.\d+)\*\*/g;
function one(s,re,code){const a=[...s.matchAll(re)];check(a.length===1,code);return a[0][1];}
function replaceOne(s,old,next){check(s.split(old).length===2,'REPLACE_AMBIGUOUS');return s.replace(old,()=>next);}
export function inspect(files){
 check(exact(files,paths)&&paths.every(p=>typeof files[p]==='string'&&Buffer.byteLength(files[p])<=4*1024*1024),'FILES');
 const a=files['AGENTS.md'],h=files['docs/index.md'],c=files['docs/changelog.md'],t=JSON.parse(files['management/tasks.json']),p=JSON.parse(files['management/progress.json']);
 const version=one(a,/現在は制作段階 (ver\.\d+\.\d+\.\d+)|現在は正式公開段階 (ver\.\d+\.\d+\.\d+)/g,'AGENTS_VERSION')??one(a,/現在は正式公開段階 (ver\.\d+\.\d+\.\d+)/g,'AGENTS_VERSION');
 check(C.version(version)&&[one(h,verPattern,'HOME_VERSION'),one(c,verPattern,'HISTORY_VERSION'),t.wikiVersion,p.wikiVersion].every(v=>v===version),'VERSION_MISMATCH');
 check(C.version(version)[0]===0?a.includes('現在は制作段階 '+version):a.includes('現在は正式公開段階 '+version),'PHASE');
 const headings=c.split(/^## /m).slice(1).filter(s=>!s.startsWith('バージョンの付け方'));
 const rows=headings.map(s=>{const [title,...body]=s.split('\n');return {title,body:body.join('\n').replace(/^- /gm,'')}});
 const parsed=C.prepare(rows);check(!parsed.bad.length&&parsed.rows.length>=5,'HISTORY_INVALID');
 const ordered=rows.map(r=>C.heading(r.title));check(ordered.every((r,i)=>i===0||(C.compare(ordered[i-1].parts,r.parts)>0&&ordered[i-1].date>=r.date)),'HISTORY_ORDER');
 check(ordered[0].version===version&&!inspectHistory(c,h,version).length,'HISTORY_HOME_MISMATCH');
 // For existing history, distinguish unconfirmed historical gaps from new invalid transitions.
 const gaps=parsed.rows.slice(1).filter((r,i)=>C.tier(r.parts,parsed.rows[i].parts)==='unknown').map(r=>r.version);
 const homeRows=(h.split(marker)[1]??'').split(/^## /m)[0].split('\n').filter(l=>/^\| \d{4}年/.test(l));
 check(homeRows.length===5,'HOME_ROWS');
 check(Array.isArray(t.tasks)&&new Set(t.tasks.map(x=>x.id)).size===t.tasks.length,'TASKS');
 const completed=t.tasks.filter(x=>x.status==='完了').map(x=>x.id);
 check(p.taskProgress?.completion?.numerator===completed.length&&p.taskProgress?.completion?.denominator===t.tasks.length&&Array.isArray(p.taskProgress.completedIds)&&[...completed].sort().join(',')===[...p.taskProgress.completedIds].sort().join(','),'TASK_PROGRESS_MISMATCH');
 return {version,ordered,homeRows,gaps,t,p};
}
export function plan(files,input){
 check(exact(input,['expectedHashes','tier','date','kind','category','taskId','summary','baseCommit','publishedVersion']),'INPUT');
 check(exact(input.expectedHashes,paths)&&paths.every(p=>input.expectedHashes[p]===hash(files[p])),'STALE_SNAPSHOT');
 const old=inspect(files);
 check(C.date(input.date)&&input.date>=old.ordered[0].date,'DATE');
 check(C.kinds.includes(input.kind)&&input.kind!=='正式リリース'&&C.categories.includes(input.category),'CLASSIFICATION');
 check(/^[a-f0-9]{40}$/.test(input.baseCommit),'COMMIT_FORMAT');
 check(input.publishedVersion===null||C.version(input.publishedVersion),'PUBLISHED_VERSION');
 check(typeof input.summary==='string'&&input.summary.length>0&&input.summary.length<=500&&!/[\x00-\x1f\x7f<>|]/.test(input.summary)&&!/(?:ver\.\d+\.\d+\.\d+|[A-G]-\d{2})/.test(input.summary),'SUMMARY');
 check(typeof input.taskId==='string'&&/^[A-G]-\d{2}$/.test(input.taskId)&&old.t.tasks.some(t=>t.id===input.taskId),'TASK_ID');
 const version=nextVersion(old.version,input.tier);
 const [y,m,d]=input.date.split('-');const day=y+'年'+Number(m)+'月'+Number(d)+'日';
 const text=input.summary.trim();check(text.length>0,'SUMMARY');
 const label='（'+input.taskId+'更新候補）';
 const line='| '+day+' | '+text+label+' |';
 const entry='## '+day+' — '+version+'\n\n<div data-changelog-kind="'+input.kind+'" data-changelog-category="'+input.category+'"></div>\n\n- 運営・自動化工程 '+input.taskId+'：'+text+'（更新候補・未承認）\n\n';
 const after={...files};
 after['AGENTS.md']=replaceOne(after['AGENTS.md'],(C.version(old.version)[0]===0?'現在は制作段階 ':'現在は正式公開段階 ')+old.version,(C.version(version)[0]===0?'現在は制作段階 ':'現在は正式公開段階 ')+version);
 for(const p of ['docs/index.md','docs/changelog.md'])after[p]=replaceOne(after[p],'現在のWikiバージョン：**'+old.version+'**','現在のWikiバージョン：**'+version+'**');
 const h=after['docs/index.md'];after['docs/index.md']=replaceOne(h,old.homeRows.join('\n'),[line,...old.homeRows.slice(0,4)].join('\n'));
 const c=after['docs/changelog.md'];const first=c.indexOf('\n## ');check(first>=0,'HISTORY');after['docs/changelog.md']=c.slice(0,first+1)+entry+c.slice(first+1);
 // Only propose ledger version field; never mark task complete or change approval.
 for(const p of ['management/tasks.json','management/progress.json']){const re='"wikiVersion": "'+old.version+'"';after[p]=replaceOne(after[p],re,'"wikiVersion": "'+version+'"');}
 inspect(after);
 const changes=paths.map(path=>({path,beforeHash:hash(files[path]),afterHash:hash(after[path]),before:files[path],after:after[path]}));
 return {schemaVersion:1,writeAllowed:false,publicationAllowed:false,approvalRequired:true,reviewStatus:'hold',beforeVersion:old.version,afterVersion:version,tier:input.tier,kind:input.kind,category:input.category,baseCommit:input.baseCommit,commitVerified:false,publishedVersion:input.publishedVersion,publicationStatus:input.publishedVersion===null?'unconfirmed':input.publishedVersion===old.version?'reported_match':'reported_mismatch',historicalGaps:old.gaps,changes};
}

// Classification is a conservative suggestion from an explicit change manifest.
export function classify(changes){
 check(Array.isArray(changes)&&changes.length>0&&changes.length<=500,'CHANGE_MANIFEST');
 const rules={typo:['patch','記事修正'],correction:['patch','記事修正'],bugfix:['patch','不具合修正'],article:['minor','新規記事追加'],feature:['minor','機能追加'],data:['minor','データベース更新'],breaking:['major','運営仕様変更']};
 const seen=new Set(),kinds=new Set();let rank=2;
 for(const c of changes){
  check(exact(c,['path','type'])&&typeof c.path==='string'&&c.path.length<=240&&!c.path.startsWith('/')&&!c.path.split('/').some(x=>!x||x==='.'||x==='..')&&!/[\x00-\x1f\\]/.test(c.path)&&!seen.has(c.path)&&Object.hasOwn(rules,c.type),'CHANGE_MANIFEST');
  seen.add(c.path);const [tier,kind]=rules[c.type];rank=Math.min(rank,['major','minor','patch'].indexOf(tier));kinds.add(kind);
 }
 return {tier:['major','minor','patch'][rank],kinds:[...kinds].sort(),paths:[...seen].sort(),approvalRequired:true,classificationVerified:false};
}
export function verifyEvidence(files,candidate,evidence){
 check(exact(evidence,['expectedBaseCommit','observedBaseCommit','observedHashes','publishedVersion','publicationCommit','publicationConclusion']),'EVIDENCE');
 check(/^[a-f0-9]{40}$/.test(evidence.expectedBaseCommit)&&evidence.expectedBaseCommit===candidate.baseCommit&&evidence.observedBaseCommit===candidate.baseCommit,'COMMIT_MISMATCH');
 check(exact(evidence.observedHashes,paths)&&paths.every(p=>evidence.observedHashes[p]===hash(files[p])&&candidate.changes.some(c=>c.path===p&&c.beforeHash===evidence.observedHashes[p])),'STALE_SNAPSHOT');
 check(evidence.publishedVersion===candidate.beforeVersion&&evidence.publicationCommit===candidate.baseCommit&&evidence.publicationConclusion==='success','PUBLICATION_MISMATCH');
 return {evidenceConsistent:true,externallyVerified:false,writeAllowed:false,publicationAllowed:false,requiresAtomicRefCheck:true,expectedHead:candidate.baseCommit};
}

function main(){
 const args=process.argv.slice(2);check(args.length===1&&['--snapshot','--plan','--classify','--check-evidence'].includes(args[0]),'ARGS');
 const files=Object.fromEntries(paths.map(p=>[p,readFileSync(join(root,p),'utf8')]));
 if(args[0]==='--snapshot'){const x=inspect(files);console.log(JSON.stringify({version:x.version,historyEntries:x.ordered.length,historicalGaps:x.gaps,expectedHashes:snapshot(files),writeAllowed:false,publicationAllowed:false}));return;}
 const b=Buffer.alloc(65537);let n=0;while(n<b.length){const k=readSync(0,b,n,b.length-n,null);if(!k)break;n+=k;}check(n<b.length,'INPUT_LIMIT');
 const input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b.subarray(0,n)));
 if(args[0]==='--classify'){console.log(JSON.stringify(classify(input)));return;}
 if(args[0]==='--check-evidence'){check(exact(input,['planInput','evidence']),'INPUT');console.log(JSON.stringify(verifyEvidence(files,plan(files,input.planInput),input.evidence)));return;}
 console.log(JSON.stringify(plan(files,input)));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{main()}catch(e){console.log(JSON.stringify({writeAllowed:false,publicationAllowed:false,reviewStatus:'hold',changes:[],error:/^[A-Z][A-Z0-9_]{0,80}$/.test(e.message)?e.message:'INPUT_REJECTED'}));process.exitCode=1;}}
