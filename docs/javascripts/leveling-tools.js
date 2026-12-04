/* D-03: reference arithmetic and approved spot catalogue. No game XP tables or boosts inferred. */
(function(root){
"use strict";
const node=typeof module==="object"&&module.exports;
const C=node?require("./calculation-core.js"):root.WikiCalc,S=node?require("./search-core.js"):root.WikiSearch,K=node?require("./copy-core.js"):root.WikiCopy;
const known=(r,k)=>r?.facts?.[k]?.state==="known"?r.facts[k].value:null;
function remaining(start,target){return C.integer(start)&&C.integer(target)&&target>=start?target-start:null;}
function rate(xp,active,extra){
 if(!C.integer(xp)||!C.nonnegative(active)||!C.nonnegative(extra)||active<=0)return null;
 const total=C.finite(active+extra);return total!==null?C.finite((xp/total)*60):null;
}
function minutes(xp,efficiency){
 if(!C.integer(xp))return null;
 if(xp===0)return 0;
 return C.nonnegative(efficiency)&&efficiency>0?C.finite(xp/efficiency*60):null;
}
function plan(rows){
 if(!Array.isArray(rows)||!rows.length)return {xp:null,minutes:null};
 let xp=0,time=0,valid=true,last=null;
 for(const r of rows){const n=remaining(r.start,r.target),m=minutes(n,r.rate);if(n===null||last!==null&&r.start!==last)return {xp:null,minutes:null};
 xp=C.safe(xp+n);if(xp===null)return {xp:null,minutes:null};last=r.target;
 if(m===null)valid=false;else if(valid){time=C.finite(time+m);if(time===null)valid=false;}}
 return {xp,minutes:valid?time:null};
}
function compare(rows,condition,confirmed,target){
 const mapped=rows.map(r=>({...r,value:["実測","推定"].includes(r.kind)?rate(r.xp,r.active,r.extra):null}));
 const ok=confirmed===true&&typeof condition==="string"&&condition.trim().length>0&&mapped.length>1&&mapped.every(r=>r.value!==null&&r.kind===mapped[0].kind);
 if(!ok)return {eligible:false,rows:mapped.map(r=>({...r,rank:null,time:minutes(target,r.value)}))};
 const sorted=mapped.slice().sort((a,b)=>b.value-a.value);let last=null,rank=0;
 return {eligible:true,rows:sorted.map((r,i)=>{if(i===0||r.value!==last)rank=i+1;last=r.value;return {...r,rank,time:minutes(target,r.value)};})};
}
function band(r){const b=known(r,"levelBand");return b&&C.integer(b.min)&&C.integer(b.max)&&b.min<=b.max?b:null;}
function spots(rows,q="",lo=null,hi=null){
 if(lo!==null&&!C.integer(lo)||hi!==null&&!C.integer(hi)||lo!==null&&hi!==null&&lo>hi)return [];
 return rows.filter(r=>{if(r.datasetType!=="leveling-spots"||r.spoilerExcluded||!S.matchesTerms([r.names.english,r.names.japanese,r.names.reading,...(r.names.aliases||[]),r.id],q))return false;
 const b=band(r);return (lo===null&&hi===null)||!!b&&(lo===null||b.max>=lo)&&(hi===null||b.min<=hi);});
}
function coordinate(r){
 const f=r?.facts?.location,v=known(r,"location");
 // Require explicit source and date on the fact, not just a valid-looking coordinate.
 if(r?.spoilerExcluded||r?.verificationStatus!=="verified"||r?.lifecycle!=="current"||r?.gameVersion?.status!=="known"||!K.evidence(r.gameVersion.value)||!v||!f)return null;
 if(!["official","measured","manual"].includes(f.basis)||!Array.isArray(f.sourceIds)||!f.sourceIds.some(id=>r.sources?.some(s=>s.id===id&&K.evidence(s.title)))||!K.evidence(f.verifiedOn))return null;
 return K.xyz(v.x,v.y,v.z);
}
const api={remaining,rate,minutes,plan,compare,band,spots,coordinate};
if(node){module.exports=api;return;}
const script=document.currentScript;if(!script?.src||!C||!S||!K)return;
const base=new URL("../",new URL(".",script.src)),url=new URL("assets/data/b06-records.json",base);
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function field(parent,title,type="number",step="1"){const l=el("label",title),e=el("input");e.type=type;e.setAttribute("aria-label",title);if(type==="number"){e.min="0";e.step=step;}l.append(e);parent.append(l);return e;}
function button(parent,text){const b=el("button",text);b.type="button";b.className="md-button";parent.append(b);return b;}
function status(parent){const s=el("p");s.setAttribute("role","status");parent.append(s);return s;}
function panel(parent){const p=el("div");p.className="quest-controls leveling-tool-controls";parent.append(p);return p;}
function initCalc(box){
 const p=panel(box),s=status(box),rows=[],result=el("div");box.append(result);
 const add=button(p,"区間を追加"),reset=button(p,"計算をリセット");
 function render(){const r=rows.map(x=>({start:C.read(x.start),target:C.read(x.target),rate:rate(C.read(x.xp),C.read(x.active),C.read(x.extra))}));const total=plan(r);result.replaceChildren();r.forEach((x,i)=>result.append(el("p","区間"+(i+1)+"：残りXP "+C.format(remaining(x.start,x.target))+"／XP/h "+C.format(x.rate)+"／推定時間（分） "+C.format(minutes(remaining(x.start,x.target),x.rate)))));
 s.textContent="合計必要XP： "+C.format(total.xp)+"／推定育成時間（分）： "+C.format(total.minutes)+"。未入力・不連続な区間・無効な値は未算出。";
 add.disabled=rows.length>=10;
 }
 function append(){const row=panel(result.parentElement),i=rows.length+1;row.classList.add("leveling-interval");row.prepend(el("p","区間 "+i));const x={row,start:field(row,"区間"+i+" 開始累積XP"),target:field(row,"区間"+i+" 目標累積XP"),xp:field(row,"区間"+i+" 獲得XP（1人）"),active:field(row,"区間"+i+" 行動時間（分）","number","any"),extra:field(row,"区間"+i+" 追加時間（分）","number","any")};rows.push(x);row.addEventListener("input",render);render();}
 add.addEventListener("click",append);reset.addEventListener("click",()=>{rows.forEach(r=>r.row.remove());rows.length=0;append();});append();
}
function initComparison(box){
 const p=panel(box),condition=field(p,"共通計測条件","text"),confirm=field(p,"同等条件を確認","checkbox"),target=field(p,"共通の残りXP"),rows=[];
 for(const name of ["A","B"]){const r=panel(box);r.prepend(el("p","方法 "+name));const kind=el("select");kind.setAttribute("aria-label",name+" 計測区分");for(const t of ["未確認","実測","推定"]){const o=el("option",t);o.value=t;kind.append(o);}const l=el("label",name+" 計測区分");l.append(kind);r.append(l);rows.push({name,kind,xp:field(r,name+" 獲得XP（1人）"),active:field(r,name+" 行動時間（分）","number","any"),extra:field(r,name+" 追加時間（分）","number","any")});}
 const reset=button(p,"比較をリセット"),s=status(box),result=el("div");box.append(result);
 function render(){const r=compare(rows.map(x=>({name:x.name,kind:x.kind.value,xp:C.read(x.xp),active:C.read(x.active),extra:C.read(x.extra)})),condition.value,confirm.checked,C.read(target));s.textContent=r.eligible?"同等条件の参考順位（入力値のみ）":"順位対象外：同等条件・同じ計測区分・全入力を確認してください。";
 result.replaceChildren();for(const x of r.rows)result.append(el("p",x.name+"："+(x.rank===null?"順位なし":x.rank+"位")+"／"+x.kind+"／"+C.format(x.value)+" XP/h／目標までの推定時間 "+C.format(x.time)+" 分"));
 if(r.eligible&&root.WikiCharts){result.append(root.WikiCharts.bars("経験値効率","XP/h",r.rows.map(x=>({name:x.name,value:x.value}))));if(r.rows.every(x=>x.time!==null))result.append(root.WikiCharts.bars("目標までの推定時間","分",r.rows.map(x=>({name:x.name,value:x.time}))));}}
 box.addEventListener("input",render);box.addEventListener("change",render);reset.addEventListener("click",()=>{condition.value=target.value="";confirm.checked=false;rows.forEach(x=>{x.kind.value="未確認";x.xp.value=x.active.value=x.extra.value="";});render();});render();
}
async function initSpots(box){
 const p=panel(box),q=field(p,"狩場名称（日英）","search"),lo=field(p,"推奨レベル下限"),hi=field(p,"推奨レベル上限"),reset=button(p,"狩場検索をリセット"),retry=button(p,"再読み込み"),s=status(box),result=el("div");box.append(result);
 let rows=[],state="loading";
 function render(){result.replaceChildren();if(state!=="ready"){s.textContent=state==="loading"?"公開狩場データを読み込み中":state==="missing"?"公開用データ未生成・登録準備中":"公開データ取得・形式確認に失敗しました";return;}
 const l=C.read(lo),h=C.read(hi);if((lo.value!==""&&l===null)||(hi.value!==""&&h===null)||l!==null&&h!==null&&l>h||lo.validity.badInput||hi.validity.badInput){s.textContent="レベル範囲を確認してください";return;}
 const total=spots(rows),selected=spots(rows,q.value,l,h);s.textContent=selected.length+" / "+total.length+" 件"+(!total.length?"（公開済みデータは未登録）":!selected.length?"（該当なし）":"");
 for(const r of selected.slice(0,50)){const d=el("details"),a=el("a","個別記事");a.href=S.articleURL(r.article,base.href,r.datasetType);const b=band(r),c=coordinate(r);d.append(el("summary",S.nameLabel(r.names)),el("p",b?"推奨Lv "+b.min+"～"+b.max:"推奨レベル未確認"),el("p",S.verificationLabels[r.verificationStatus]+"／"+S.lifecycleLabels[r.lifecycle]+"／"+(r.gameVersion?.status==="known"?r.gameVersion.value:"対応版未確認")),a,el("p",c===null?"座標未確認・コピー対象外":"X Y Z："+c));if(c!==null){const b=button(d,"座標をコピー"),msg=el("span");d.append(msg);K.bind(b,msg,()=>coordinate(r),"coordinate");}result.append(d);}
 if(selected.length>50)result.append(el("p","先頭50件を表示。検索条件を絞ってください。"));
 }
 async function start(){state="loading";retry.hidden=true;render();try{const r=await fetch(url.href,{credentials:"same-origin",cache:"no-cache"});if(r.status===404)state="missing";else if(!r.ok)throw Error("HTTP");else{rows=root.WikiCompare.publicRecords(await r.json());state="ready";}}catch{state="error";}retry.hidden=state==="ready";render();}
 p.addEventListener("input",render);reset.addEventListener("click",()=>{q.value=lo.value=hi.value="";render();});retry.addEventListener("click",start);start();
}
function init(){for(const [selector,fn] of [["[data-leveling-calculator]",initCalc],["[data-leveling-reference-comparison]",initComparison],["[data-leveling-spots]",initSpots]])for(const box of document.querySelectorAll(selector)){if(box.dataset.ready)continue;box.dataset.ready="1";fn(box);}}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
if(typeof document$!=="undefined"&&document$?.subscribe)document$.subscribe(init);
})(typeof globalThis!=="undefined"?globalThis:this);
