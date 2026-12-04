/* Public comparison of B-06 data; contextual measurements remain unranked until supported. */
(function(){
"use strict";
const S=window.WikiSearch,C=window.WikiCompare,script=document.currentScript;
if(!S||!C||!script?.src)return;
const base=new URL("../",new URL(".",script.src)),url=new URL("assets/data/b06-records.json",base);
let request;
function load(){if(!request)request=fetch(url.href,{credentials:"same-origin",cache:"no-cache"}).then(async r=>{if(r.status===404)return {kind:"missing",rows:[]};if(!r.ok)throw Error("HTTP");return {kind:"ready",rows:C.publicRecords(await r.json())};}).catch(()=>{request=null;return {kind:"error",rows:[]};});return request;}
function init(){document.querySelectorAll("[data-wiki-compare]").forEach(root=>{
 if(root.dataset.compareReady)return;root.dataset.compareReady="1";
 const el=(t,v)=>{const e=document.createElement(t);if(v!==undefined)e.textContent=v;return e;};
 const controls=el("div"),status=el("p"),choices=el("div"),output=el("div"),ranking=el("div");controls.className="quest-controls";status.setAttribute("role","status");status.setAttribute("aria-live","polite");output.className="equipment-table-scroll";
 root.append(controls,status,choices,output,ranking);
 function field(label,e){e.setAttribute("aria-label",label);const l=el("label",label);l.append(e);controls.append(l);return e;}
 const type=field("データ種別",el("select")),group=field("比較条件（同一種別・ゲーム版）",el("select")),metric=field("ランキング指標",el("select")),direction=field("順位の方向",el("select"));
 const query=field("比較対象検索",el("input"));query.type="search";
 function opts(s,values,keep=true){const old=s.value;s.replaceChildren();for(const [v,l] of values){const o=el("option",l);o.value=v;s.append(o);}if(keep&&values.some(([v])=>v===old))s.value=old;}
 opts(direction,[["desc","高い順"],["asc","低い順"]]);
 const reset=el("button","選択を解除"),retry=el("button","再読み込み");for(const b of [reset,retry]){b.type="button";b.className="md-button";controls.append(b);}retry.hidden=true;
 let rows=[],index=new Map(),groups=new Map(),selected=[],kind="loading";
 const active=()=>rows.filter(r=>r.datasetType===type.value);
 const groupKey=r=>groups.get(r.id)?.key??"isolated:"+r.id;
 const same=()=>active().filter(r=>groupKey(r)===group.value);
 function refLabel(v){if(Array.isArray(v))return v.map(refLabel).join("、");return typeof v==="object"?index.get(v.id)?.name??"関連情報未確認":String(v);}
 function groupLabel(r){const g=groups.get(r.id);return g?g.version+(g.parts.length?"／"+g.parts.map(([k,v])=>k+"="+refLabel(v)).join("／"):"／同一種別"):"比較条件未確認（単独表示）："+r.name;}
 function populateGroups(){const seen=new Map();for(const r of active())if(!seen.has(groupKey(r)))seen.set(groupKey(r),groupLabel(r));opts(group,[...seen]);}
 function populateMetrics(){const keys=[...new Set(same().flatMap(C.metricKeys))].sort(S.collator.compare);opts(metric,keys.map(k=>[k,C.metricLabel(k)]));}
 function link(r){const a=el("a",r.name);a.href=S.articleURL(r.article,base.href,r.datasetType);return a;}
 function render(){
  choices.replaceChildren();output.replaceChildren();ranking.replaceChildren();
  if(kind!=="ready"){status.textContent=kind==="loading"?"公開用データを読み込み中です。":kind==="missing"?"公開用JSONが未生成または見つかりません。":"公開データの取得・形式確認に失敗しました。";return;}
  if(!rows.length){status.textContent="0 件（公開済みデータは未登録）";return;}
  const candidates=same(),allowed=candidates.map(r=>r.id);selected=selected.filter(id=>allowed.includes(id));
  const chosen=selected.map(id=>index.get(id)),filtered=S.search(candidates,{query:query.value}).rows;
  status.textContent="同一条件 "+candidates.length+"件／検索 "+filtered.length+"件／選択 "+chosen.length+"/"+C.MAX+" 件。比較対象外の値は順位・差分を算出しません。";
  for(const r of filtered){const l=el("label"),cb=el("input");cb.type="checkbox";cb.checked=selected.includes(r.id);cb.disabled=!cb.checked&&selected.length>=C.MAX;cb.addEventListener("change",()=>{selected=C.select(selected,r.id,cb.checked,allowed);render();});l.append(cb,document.createTextNode(" "),link(r),document.createTextNode("　"));choices.append(l);}
  if(!filtered.length)choices.append(el("p","該当する比較対象なし"));
  if(chosen.length){
   const t=el("table"),head=el("thead"),hr=el("tr"),body=el("tbody");const th=el("th","比較項目");th.scope="col";hr.append(th);
   for(const r of chosen){const h=el("th");h.scope="col";h.append(link(r));hr.append(h);}head.append(hr);t.append(head,body);
   function line(label,values){const tr=el("tr"),h=el("th",label);h.scope="row";tr.append(h,...values.map(v=>el("td",v)));body.append(tr);}
   line("比較条件",chosen.map(groupLabel));
   line("対応ゲーム版・確認状態",chosen.map(r=>(r.gameVersion?.status==="known"?r.gameVersion.value:"未確認")+"／"+S.verificationLabels[r.verificationStatus]+"／"+S.lifecycleLabels[r.lifecycle]));
   const keys=[...new Set(chosen.flatMap(C.metricKeys))].sort(S.collator.compare);
   for(const k of keys){
    const vals=chosen.map(r=>C.metric(r,k,groups.get(r.id))),first=vals[0],sig=C.signature(first,groups.get(chosen[0].id));
    line(C.metricLabel(k),vals.map((v,i)=>{
     const d=i>0&&sig!==null&&sig===C.signature(v,groups.get(chosen[i].id))?C.difference(first.value,v.value):null;
     return C.cell(v)+(d?"／差 "+(d.delta>0?"+":"")+C.fmt(d.delta)+(d.percent===null?"":"／"+C.fmt(d.percent)+"%"):"")+(v.state==="known"&&!v.eligible?"／順位対象外："+v.reason:"")+(v.source?"／出典："+v.source:"")+(v.date?"／確認日："+v.date:"");
    }));
   }
   if(!keys.length)line("数値・評価",chosen.map(r=>r.spoilerExcluded?"詳細非掲載":"比較用情報未登録"));
   output.append(t);
  }
  if(metric.value){
   const key=metric.value;ranking.append(el("h3",C.metricLabel(key)+" の指標順位"+(C.difficulty(key)?"（高いほど困難・要求水準が高い）":"")));
   const partitions=C.partition(candidates,key,groups);
   for(const p of partitions){ranking.append(el("p",p.unit+"／"+(C.basisLabels[p.basis]??p.basis)+"／"+p.group.version));const ol=el("ol");for(const x of C.rank(p.rows,r=>C.metric(r,key,groups.get(r.id)).value,direction.value==="asc")){const li=el("li");li.value=x.rank;li.append(link(x.row),document.createTextNode("　"+C.fmt(x.value)+" "+p.unit));ol.append(li);}ranking.append(ol);}
   const ranked=partitions.reduce((n,p)=>n+p.rows.length,0);ranking.append(el("p",ranked?"順位対象 "+ranked+" 件／対象外 "+(candidates.length-ranked)+" 件（異なる単位・根拠は別集計）":"同一条件・単位・根拠を満たす順位対象なし。評価理由や計測条件が不足する項目は順位を付けません。"));
  }
 }
 type.addEventListener("change",()=>{selected=[];query.value="";populateGroups();populateMetrics();render();});group.addEventListener("change",()=>{selected=[];query.value="";populateMetrics();render();});
 metric.addEventListener("change",render);direction.addEventListener("change",render);query.addEventListener("input",render);reset.addEventListener("click",()=>{selected=[];query.value="";render();});
 async function start(){kind="loading";for(const e of [type,group,metric,direction,query,reset])e.disabled=true;retry.hidden=true;render();const data=await load();if(!root.isConnected)return;const scope=(root.dataset.wikiCompareType||"").split(",").filter(Boolean);kind=scope.some(k=>!Object.hasOwn(S.config.types,k))?"error":data.kind;rows=scope.length?data.rows.filter(r=>scope.includes(r.datasetType)):data.rows;index=new Map(data.rows.map(r=>[r.id,r]));groups=new Map(rows.map(r=>[r.id,C.context(r,index)]));selected=[];opts(type,[...new Set(rows.map(r=>r.datasetType))].map(k=>[k,S.config.types[k]]).sort((a,b)=>S.collator.compare(a[1],b[1])));populateGroups();populateMetrics();for(const e of [type,group,metric,direction,query,reset])e.disabled=kind!=="ready"||!rows.length;retry.hidden=kind==="ready";render();}
 retry.addEventListener("click",()=>{request=null;start();});start();
 });}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
if(typeof document$!=="undefined"&&document$?.subscribe)document$.subscribe(init);
})();
