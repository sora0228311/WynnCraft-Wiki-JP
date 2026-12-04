import {readFileSync,writeFileSync,existsSync,lstatSync,readdirSync,realpathSync,mkdirSync,mkdtempSync,cpSync,renameSync,rmSync} from 'node:fs';
import {resolve,join,dirname,relative,isAbsolute,sep,posix} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {canonical} from './database-review.mjs';
import {displayName} from './translations.mjs';
import WynnBuilder from '../../docs/javascripts/wynnbuilder.js';

const ROOT=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const hash=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>hash(canonical(x));
const json=x=>JSON.stringify(x,null,2)+'\n';
const cfg=read(join(ROOT,'data/publication-routes.json'));
const types=read(join(ROOT,'data/dataset-types.json')).types;
const keys=types.map(t=>t.key);
const titles=Object.fromEntries(types.map(t=>[t.key,t.title]));
const manifestPath='management/publication-manifest.json';
const asset='docs/assets/data/b06-records.json';
const states={unknown:'未確認',unregistered:'未登録',not_applicable:'対象外'};
const basis={official:'公式資料に基づく値',measured:'実測値',estimated:'推定値',derived:'計算値',manual:'手動登録'};
const status={verified:'確認済み',partial:'一部確認',unverified:'未確認'};
const lifecycle={current:'現行',obsolete:'旧情報',unknown:'現行性未確認'};
const translation={official:'公式訳',reference:'参考訳',katakana:'カタカナ表記',untranslated:'未翻訳',unknown:'未確認',not_applicable:'対象外'};
const sorted=a=>[...a].sort((x,y)=>x<y?-1:x>y?1:0);
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const text=p=>readFileSync(join(ROOT,p),'utf8');
const md=s=>String(s??'').replace(/[\r\n\t]+/g,' ').replace(/[&<>\[\]()|#*!_~\x60\\]/g,c=>'&#'+c.codePointAt(0)+';');
const safePath=p=>typeof p==='string'&&/^[A-Za-z0-9_.\/-]+$/.test(p)&&!p.split('/').some(x=>!x||x==='.'||x==='..')&&!p.startsWith('/');
const isWithin=(parent,p)=>{const r=relative(parent,p);return r===''||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep));};
function outside(p,existing=true){
 const a=resolve(p), real=existing?realpathSync(a):join(realpathSync(dirname(a)),posix.basename(a.replaceAll('\\','/')));
 ensure(!isWithin(ROOT,a)&&!isWithin(ROOT,real),'Publication candidates/approvals must remain outside the repository');
 return real;
}
function walk(dir,prefix=''){
 const found={};
 for(const name of sorted(readdirSync(dir))){
  const path=join(dir,name),key=prefix+name,st=lstatSync(path);
  ensure(!st.isSymbolicLink(),'Symlink prohibited: '+key);
  if(st.isDirectory())Object.assign(found,walk(path,key+'/'));
  else {ensure(st.isFile(),'Unsupported file: '+key);found[key]=hash(readFileSync(path));}
 }
 return found;
}
function repoHashes(){
 const h={...walk(join(ROOT,'docs'),'docs/'),...walk(join(ROOT,'data/datasets'),'data/datasets/')};
 for(const p of ['mkdocs.yml',manifestPath,'data/publication-routes.json','data/dataset-types.json','data/category-fields.psv']){
  ensure(lstatSync(join(ROOT,p)).isFile()&&!lstatSync(join(ROOT,p)).isSymbolicLink(),'Invalid source: '+p);
  h[p]=hash(readFileSync(join(ROOT,p)));
 }
 return h;
}
function datasets(){
 const path=join(ROOT,'data/datasets'),files=walk(path);
 ensure(Object.keys(files).length===40&&keys.every(k=>Object.hasOwn(files,k+'.json')),'All 40 dataset files required');
 const result=spawnSync(process.execPath,[join(ROOT,'scripts/data/database-workspace.mjs'),'validate',path],{encoding:'utf8',timeout:150000,maxBuffer:16*1024*1024});
 ensure(!result.error&&result.status===0,'B-05 validation failed: '+(result.stderr||result.stdout||result.error?.message||''));
 const report=JSON.parse(result.stdout);
 ensure(report.ok,'B-05 validation not successful');
 const data=keys.map(k=>read(join(path,k+'.json')));
 ensure(canonical(files)===canonical(walk(path)),'Datasets changed during validation');
 ensure(data.every(d=>d.purpose==='game_data'&&d.records.every(r=>r.approval.status==='approved')),'Only approved game_data may be selected');
 return {data,report};
}
function relLink(from,to){return posix.relative(posix.dirname(from),to);}
const version=r=>r.gameVersion.status==='known'?r.gameVersion.value:({unknown:'不明（未確認）',not_applicable:'対象外'}[r.gameVersion.status]??'未確認');
const name=r=>displayName(r.names);
const sensitive=(r,k)=>cfg.spoilerTypes.includes(k)||Object.entries(r.facts).some(([key,f])=>key==='spoiler'&&(f.state!=='known'||f.value===true)||f.state==='known'&&Array.isArray(f.value)&&f.value.some(x=>x&&typeof x==='object'&&Object.hasOwn(x,'spoiler')));
const header=(title,cols)=>'# '+md(title)+'\n\n'+cols;
function table(headers,rows){return '| '+headers.map(md).join(' | ')+' |\n| '+headers.map(()=> '---').join(' | ')+' |\n'+rows.map(row=>'| '+row.join(' | ')+' |').join('\n')+'\n';}
function factText(f,from,ctx){
 if(!f)return '未登録';
 if(f.state!=='known')return states[f.state]??'未確認';
 const src=f.sourceIds.map(md).join('、');
 return val(f.value,from,ctx)+(f.unit?' '+md(f.unit):'')+'（'+md(basis[f.basis]??f.basis)+'／確認日 '+md(f.verifiedOn)+'／出典 '+src+'）';
}
function refLink(r,from,ctx){
 const dest=ctx.records[r.id];
 if(!dest)return '関連データ未公開';
 return '['+md(name(ctx.index.get(r.id).record))+']('+relLink(from,dest)+')';
}
function val(v,from,ctx){
 if(v===null)return '未確認';
 if(typeof v==='boolean')return v?'はい':'いいえ';
 if(typeof v!=='object')return md(v);
 if(Array.isArray(v))return v.length?v.map(x=>val(x,from,ctx)).join('；'):'なし（確認済み）';
 if(Object.hasOwn(v,'datasetType')&&Object.hasOwn(v,'id'))return refLink(v,from,ctx);
 if(Object.hasOwn(v,'state')&&Object.hasOwn(v,'valueType'))return factText(v,from,ctx);
 if(Object.hasOwn(v,'x')&&Object.hasOwn(v,'y')&&Object.hasOwn(v,'z'))return 'X: '+md(v.x)+' Y: '+md(v.y)+' Z: '+md(v.z);
 if(Object.hasOwn(v,'min')&&Object.hasOwn(v,'max'))return md(v.min)+' ～ '+md(v.max)+(v.base!=null?'（基礎値 '+md(v.base)+'）':'');
 if(Object.hasOwn(v,'item')&&Object.hasOwn(v,'quantity'))return val(v.item,from,ctx)+' × '+md(v.quantity);
 if(Object.hasOwn(v,'stepId')&&Object.hasOwn(v,'description'))return md(v.description)+(v.coordinate?'（'+val(v.coordinate,from,ctx)+'）':'');
 return sorted(Object.keys(v)).map(k=>md(cfg.labels[k]??k)+'：'+val(v[k],from,ctx)).join('；')||'なし（確認済み）';
}
function safeWynnBuilder(r){
 const f=r.facts.wynnBuilderUrl;
 if(f?.state!=='known')return;
 ensure(WynnBuilder.buildURL(f.value)!==null,'Unsafe WynnBuilder URL: '+r.id);
}
function sourceText(s){return md(s.id)+'：'+md(s.title)+'（'+md(s.kind)+'）'+(s.url?' '+md(s.url):'')+(s.retrievedAt?'／取得 '+md(s.retrievedAt):'');}
function detail(r,k,path,ctx,block=false){
 const hide=sensitive(r,k);
 let out=(block?'## 承認済み構造化データ\n\n':'# '+md(name(r))+'\n\n');
 if(r.lifecycle==='obsolete')out+='!!! warning "旧バージョンの情報"\n    現行仕様として使用しないでください。\n\n';
 if(r.gameVersion.status==='unknown')out+='!!! warning "対応バージョン未確認"\n    対応Wynncraftゲームバージョンは未確認です。\n\n';
 out+='**記事反映日：** '+md(ctx.recordMeta[r.id].date)+'  \n**最終更新日（データ）：** '+md(r.updatedAt)+'  \n**情報確認日：** '+md(r.verifiedOn??'未確認')+'  \n**対応Wynncraftゲームバージョン：** '+md(version(r))+'  \n**確認状態：** '+md(status[r.verificationStatus])+'／'+md(lifecycle[r.lifecycle])+'  \n**訳区分：** '+md(translation[r.names.japaneseStatus])+'  \n**固有ID：** '+md(r.id)+'\n\n';
 if(hide)out+='<details class="quest-spoiler" data-search-exclude markdown="1">\n<summary>詳細データ（ネタバレ注意）</summary>\n\n';
 out+=table(['項目','内容・根拠'],ctx.fields[k].map(f=>[md(cfg.labels[f])+'（'+md(f)+'）',factText(r.facts[f],path,ctx)]));
 const refs=r.references.filter(ref=>ctx.records[ref.id]);
 if(refs.length)out+='\n**関連情報**\n\n'+refs.map(ref=>'- '+refLink(ref,path,ctx)+'（'+md(ref.relation)+'）').join('\n')+'\n';
 if(r.references.some(ref=>!ctx.records[ref.id]))out+='\n未公開の関連データがあります。\n';
 out+='\n**情報源**\n\n'+r.sources.map(s=>'- '+sourceText(s)).join('\n')+'\n';
 if(r.facts.wynnBuilderUrl?.state==='known')out+='\nWynnBuilder URLは形式のみ確認済みです。構成一致・ゲーム内性能は個別検証が必要です。\n';
 if(hide)out+='\n</details>\n';
 return (!block&&hide?'---\nsearch:\n  exclude: true\n---\n\n':'')+out;
}
function summaryTable(k,records,path,ctx){
 const columns=cfg.summaryFields[k];
 const allowedWhenSensitive=new Set(['requiredLevel','recommendedLevel','level','difficulty','durationMinutes','playerCount','questType','discoveryType']);
 function value(r,field){
  if(sensitive(r,k)&&!allowedWhenSensitive.has(field))return '詳細記事参照';
  const f=r.facts[field];
  if(!f)return '未登録';
  if(f.state!=='known')return states[f.state]??'未確認';
  const v=field==='priceType'?(f.value==='listing'?'listing（出品）':'transaction（成約）'):field==='category'?(titles[f.value]??f.value):null;
  return (v===null?val(f.value,path,ctx):md(v))+(f.unit?' '+md(f.unit):'')+'（'+md(basis[f.basis])+'）';
 }
 return table(['名称（日英）',...columns.map(f=>cfg.labels[f]),'対応ゲーム版','確認状態'],records.map(({record:r})=>[refLink({id:r.id},path,ctx),...columns.map(f=>value(r,f)),md(version(r)),md(status[r.verificationStatus])+'／'+md(lifecycle[r.lifecycle])]));
}
function listPage(k,records,path,ctx){
 return '# '+md(titles[k])+'\n\n承認済み・公開選択済みの構造化データです。攻略解説の完成を意味しません。\n\n'+summaryTable(k,records,path,ctx);
}
function referencesIn(v,out=new Set()){
 if(v&&typeof v==='object'){
  if(Object.hasOwn(v,'datasetType')&&Object.hasOwn(v,'id'))out.add(v.id);
  else for(const x of Object.values(v))referencesIn(x,out);
 }return out;
}
function publicFacts(facts,ctx){
 return Object.fromEntries(Object.entries(facts).map(([k,f])=>{
  if(f.state==='known'&&[...referencesIn(f.value)].some(id=>!ctx.records[id]))
   return [k,{state:'unregistered',valueType:f.valueType,value:null,unit:null,basis:null,sourceIds:[],verifiedOn:null,publicationStatus:'related_unpublished'}];
  return [k,sanitizeProjection(f,ctx)];
 }));
}
function sanitizeProjection(v,ctx){
 if(v===null||typeof v!=='object')return v;
 if(Array.isArray(v))return v.map(x=>sanitizeProjection(x,ctx));
 if(Object.hasOwn(v,'datasetType')&&Object.hasOwn(v,'id'))return ctx.records[v.id]?{datasetType:v.datasetType,id:v.id}:null;
 return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,sanitizeProjection(x,ctx)]));
}
function publicRecord(r,k,ctx){
 const base={id:r.id,datasetType:k,names:r.names,article:ctx.records[r.id].slice(5),gameVersion:r.gameVersion,verificationStatus:r.verificationStatus,lifecycle:r.lifecycle,verifiedOn:r.verifiedOn,updatedAt:r.updatedAt};
 if(sensitive(r,k))return {...base,names:{english:r.names.english,japanese:r.names.japanese,japaneseStatus:r.names.japaneseStatus},spoilerExcluded:true,tags:[],facts:{},references:[]};
 return {...base,spoilerExcluded:false,tags:r.tags,facts:publicFacts(r.facts,ctx),sources:r.sources.map(({id,kind,title,url,retrievedAt})=>({id,kind,title,url,retrievedAt})),references:r.references.filter(x=>ctx.records[x.id])};
}
function markerBlock(source,begin,end,expected,body){
 const start=source.indexOf(begin),stop=source.indexOf(end);
 if(expected){
  ensure(start>=0&&stop>=start&&source.lastIndexOf(begin)===start&&source.lastIndexOf(end)===stop,'Managed marker missing or duplicated');
  const old=source.slice(start,stop+end.length);
  ensure(hash(old)===expected,'Managed block edited manually');
  const next=begin+'\n'+body.trimEnd()+'\n'+end;
  return {content:source.slice(0,start)+next+source.slice(stop+end.length),hash:hash(next)};
 }
 ensure(start<0&&stop<0,'Unowned marker collision');
 const next=begin+'\n'+body.trimEnd()+'\n'+end;
 return {content:source+(source.endsWith('\n')?'':'\n')+'\n'+next+'\n',hash:hash(next)};
}
function navBlock(source,cat,expected,body){
 const begin='      # B06 BEGIN '+cat,end='      # B06 END '+cat;
 if(expected)return markerBlock(source,begin,end,expected,body);
 ensure(!source.includes(begin)&&!source.includes(end),'Unowned nav marker');
 const title=cfg.categoryTitles[cat],lines=source.split('\n'),i=lines.findIndex(x=>x==='  - '+title+':'||x==='  - '+title+': '+cat+'/index.md');
 ensure(i>=0,'Category nav anchor not found: '+cat);
 if(lines[i].endsWith('/index.md'))lines.splice(i,1,'  - '+title+':','      - '+cat+'/index.md');
 let j=i+1;while(j<lines.length&&!/^  - |^[A-Za-z_][^ ]*:/.test(lines[j]))j++;
 const b=begin+'\n'+body.trimEnd()+'\n'+end;
 lines.splice(j,0,b);
 return {content:lines.join('\n'),hash:hash(b)};
}
function fields(){
 const manifest=text('data/category-fields.psv').trim().split('\n');
 const result=Object.fromEntries(manifest.map(l=>{const [k,,req,opt]=l.split('|');return [k,[req,opt].filter(Boolean).join(' ').trim().split(/\s+/).filter(Boolean).map(x=>x.split(':')[0])];}));
 ensure(keys.length===40&&keys.every(k=>cfg.routes[k]&&result[k]?.every(f=>cfg.labels[f])&&Array.isArray(cfg.summaryFields[k])&&cfg.summaryFields[k].every(f=>result[k].includes(f))),'Missing routes or Japanese field labels');
 return result;
}
function plan(selection){
 const before=repoHashes(), {data,report}=datasets(), old=read(join(ROOT,manifestPath)),index=new Map(data.flatMap(d=>d.records.map(r=>[r.id,{record:r,type:d.datasetType}])));
 ensure(old.schemaVersion===1&&old.records&&old.files&&old.blocks,'Invalid publication manifest');
 ensure(selection&&Array.isArray(selection.ids)&&new Set(selection.ids).size===selection.ids.length&&selection.ids.every(id=>typeof id==='string'&&index.has(id)),'Select unique existing approved record IDs');
 ensure(selection.bindings&&typeof selection.bindings==='object'&&!Array.isArray(selection.bindings)&&Object.keys(selection.bindings).every(id=>selection.ids.includes(id)),'Invalid article bindings');
 ensure(typeof selection.reason==='string'&&selection.reason.trim()&&typeof selection.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(selection.date)&&!isNaN(Date.parse(selection.date))&&new Date(selection.date).toISOString().slice(0,10)===selection.date,'Publication reason/date required');
 ensure(Number.isInteger(selection.maxFiles)&&selection.maxFiles>=1,'Approved change-count limit required');
 for(const [p,h] of Object.entries(old.files))ensure(safePath(p)&&p.startsWith('docs/')&&before[p]===h,'Generated file edited or missing: '+p);
 const records={},bound=new Set();
 for(const id of sorted(selection.ids)){
  const {record:r,type:k}=index.get(id);safeWynnBuilder(r);
  const p=Object.hasOwn(selection.bindings,id)?selection.bindings[id]:'docs/'+cfg.routes[k]+'/records/'+k+'/'+id.split(':')[1]+'.md';
  ensure(safePath(p)&&p.startsWith('docs/'+cfg.routes[k]+'/')&&p.endsWith('.md'),'Invalid article path');
  if(Object.hasOwn(selection.bindings,id)){
   ensure(before[p]&&!old.files[p]&&!p.includes('/records/')&&p!=='docs/'+cfg.routes[k]+'/index.md'&&!sensitive(r,k),'Unsafe/manual article binding (spoiler or category index)');
   ensure(!bound.has(p),'One record per bound article');bound.add(p);
  }
  ensure(!Object.values(records).includes(p),'Duplicate article path');
  records[id]=p;
 }
 for(const [id,p] of Object.entries(old.records))ensure(records[id]===p,'Deletion or article move requires separate migration approval: '+id);
 const recordMeta={};
 for(const id of Object.keys(records)){
  const r=index.get(id).record;
  const links=[...referencesIn(r)].sort().map(target=>records[target]?[target,records[target],name(index.get(target).record)]:[target,null]);
  const fingerprint=digest({record:r,links});
  recordMeta[id]={fingerprint,date:old.recordMeta?.[id]?.fingerprint===fingerprint?old.recordMeta[id].date:selection.date};
 }
 const ctx={index,records,fields:fields(),date:selection.date,recordMeta};
 const newManifest={schemaVersion:1,records,files:{},blocks:{},recordMeta};
 const outputs={};
 const ownFile=(p,s)=>{ensure(!before[p]||Object.hasOwn(old.files,p),'Unowned file collision: '+p);outputs[p]=s;newManifest.files[p]=hash(s);};
 const managed=(p,key,body)=>{ensure(before[p]&&safePath(p),'Existing article missing');const begin='<!-- B06 BEGIN '+key+' -->',end='<!-- B06 END '+key+' -->';const b=markerBlock(outputs[p]??text(p),begin,end,old.blocks[p+'#'+key],body);outputs[p]=b.content;newManifest.blocks[p+'#'+key]=b.hash;};
 const categories={};
 for(const k of keys){
  const rows=Object.keys(records).filter(id=>index.get(id).type===k).map(id=>index.get(id)).sort((a,b)=>{
   const x=a.record.facts.requiredLevel,y=b.record.facts.requiredLevel;
   return (x?.state==='known'?x.value:Infinity)-(y?.state==='known'?y.value:Infinity)||name(a.record).localeCompare(name(b.record),'ja')||a.record.id.localeCompare(b.record.id);
  });
  if(!rows.length)continue;
  const cat=cfg.routes[k],p='docs/'+cat+'/records/'+k+'/index.md';
  ownFile(p,listPage(k,rows,p,ctx));
  (categories[cat]??=[]).push({k,p,rows});
  for(const {record:r} of rows){const dest=records[r.id];if(bound.has(dest))managed(dest,'record',detail(r,k,dest,ctx,true));else ownFile(dest,detail(r,k,dest,ctx));}
 }
 let nav=text('mkdocs.yml');
 for(const [cat,groups] of Object.entries(categories)){
  const lines=['      - 承認済みデータ一覧:'];
  for(const {k,p,rows} of groups){
   lines.push('          - '+JSON.stringify(titles[k])+':','              - '+p.slice(5));
   for(const {record:r} of rows)if(!bound.has(records[r.id]))lines.push('              - '+JSON.stringify(name(r))+': '+records[r.id].slice(5));
  }
  const b=navBlock(nav,cat,old.blocks['mkdocs.yml#'+cat],lines.join('\n'));nav=b.content;newManifest.blocks['mkdocs.yml#'+cat]=b.hash;
  if(cat!=='classes'){
   const p='docs/'+cat+'/index.md';
   const body='## 承認済みデータ一覧\n\n'+groups.map(g=>'### ['+md(titles[g.k])+']('+relLink(p,g.p)+')\n\n'+summaryTable(g.k,g.rows,p,ctx)).join('\n');
   managed(p,'catalogue',body);
  }
 }
 if(Object.keys(records).length)ownFile(asset,json({schemaVersion:1,records:Object.keys(records).map(id=>{const x=index.get(id);return publicRecord(x.record,x.type,ctx);})}));
 if(nav!==text('mkdocs.yml'))outputs['mkdocs.yml']=nav;
 for(const k of Object.keys(old.files))ensure(Object.hasOwn(newManifest.files,k),'Generated-file deletion requires separate approval: '+k);
 for(const k of Object.keys(old.blocks))ensure(Object.hasOwn(newManifest.blocks,k),'Managed-block deletion requires separate approval: '+k);
 if(canonical({...old,recordMeta:old.recordMeta??{}})!==canonical(newManifest))outputs[manifestPath]=json(newManifest);
 const changes=sorted(Object.keys(outputs)).filter(p=>hash(outputs[p])!==before[p]).map(p=>{
  const prev=before[p]?text(p):'',next=outputs[p],a=prev.split('\n'),b=next.split('\n');
  let start=0,end=0;while(start<Math.min(a.length,b.length)&&a[start]===b[start])start++;
  while(end<Math.min(a.length,b.length)-start&&a[a.length-1-end]===b[b.length-1-end])end++;
  return {path:p,kind:before[p]?'modified':'added',beforeHash:before[p]??null,afterHash:hash(next),diff:{startLine:start+1,before:a.slice(start,a.length-end),after:b.slice(start,b.length-end)},content:next};
 });
 ensure(changes.length<=selection.maxFiles,'Change count exceeds approved limit');
 ensure(canonical(before)===canonical(repoHashes()),'Repository content changed while planning');
 return {schemaVersion:1,selection,sourceDigest:digest(data),baseDigest:digest(before),records:Object.keys(records).length,types:keys.length,warnings:report.warnings??[],changes,searchExcluded:Object.keys(records).filter(id=>sensitive(index.get(id).record,index.get(id).type)).map(id=>records[id])};
}
function stage(saved,approval,destination){
 ensure(saved.schemaVersion===1&&typeof approval?.evidence==='string'&&approval.evidence.trim(),'Publication approval evidence required');
 ensure(approval.planDigest===digest(saved),'Approval does not match plan');
 const fresh=plan(saved.selection);
 ensure(canonical(fresh)===canonical(saved),'Stale or modified publication plan');
 const dest=outside(destination,false);ensure(!existsSync(dest),'Stage destination already exists');
 const tmp=mkdtempSync(join(dirname(dest),'.wiki-b06-'));
 try{
  cpSync(join(ROOT,'docs'),join(tmp,'docs'),{recursive:true});
  cpSync(join(ROOT,'mkdocs.yml'),join(tmp,'mkdocs.yml'));
  mkdirSync(join(tmp,'management'));cpSync(join(ROOT,manifestPath),join(tmp,manifestPath));
  for(const c of fresh.changes){ensure(safePath(c.path),'Unsafe change path');const path=join(tmp,c.path);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,c.content,'utf8');ensure(hash(readFileSync(path))===c.afterHash,'Stage write verification failed');}
  const result=spawnSync(process.env.WIKI_PYTHON||'python',['-m','mkdocs','build','--strict','--config-file',join(tmp,'mkdocs.yml'),'--site-dir',join(tmp,'site')],{cwd:tmp,encoding:'utf8',timeout:180000,maxBuffer:16*1024*1024});
  ensure(!result.error&&result.status===0,'Strict MkDocs build failed: '+(result.stderr||result.stdout||result.error?.message||''));
  const search=read(join(tmp,'site/search/search_index.json')).docs;
  for(const p of fresh.searchExcluded){const url=p.slice(5,-3)+'/';ensure(!search.some(d=>d.location===url||d.location.startsWith(url+'#')),'Spoiler page indexed: '+p);}
  ensure(digest(repoHashes())===fresh.baseDigest,'Repository changed during staging');
  writeFileSync(join(tmp,'publication-report.json'),json({planDigest:digest(fresh),changes:fresh.changes.map(({content,diff,...c})=>c),strictBuild:true,spoilerSearchChecked:fresh.searchExcluded.length,recordCount:fresh.records}));
  renameSync(tmp,dest);
  return {ok:true,strictBuild:true,records:fresh.records,changedFiles:fresh.changes.length,stage:dest};
 }finally{if(existsSync(tmp))rmSync(tmp,{recursive:true,force:true});}
}
function main(){
 const [cmd,...args]=process.argv.slice(2);
 if(cmd==='plan'&&args.length===1){const p=plan(read(outside(args[0])));console.log(json({plan:p,planDigest:digest(p)}));}
 else if(cmd==='stage'&&args.length===3){const wrapper=read(outside(args[0])),approval=read(outside(args[1]));ensure(wrapper.planDigest===digest(wrapper.plan),'Plan file corrupted');console.log(json(stage(wrapper.plan,approval,args[2])));}
 else throw Error('Usage: plan <external-selection.json> | stage <external-plan.json> <external-approval.json> <external-new-dir>');
}
export {plan as planPublication};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{main();}catch(e){console.error(e.message);process.exitCode=1;}}
