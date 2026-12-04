/* C-01: site-wide search of approved B-06 projection, independent of legacy tables. */
(function(){
"use strict";
const S=window.WikiSearch;
const script=document.currentScript;
if(!S||!script?.src)return;
const base=new URL("../",new URL(".",script.src));
const url=new URL("assets/data/b06-records.json",base);
const pageSize=50;
let request;
function load(){
 if(!request)request=fetch(url.href,{credentials:"same-origin",cache:"no-cache"}).then(async r=>{
  if(r.status===404)return {kind:"missing",records:[]};
  if(!r.ok)throw Error("HTTP "+r.status);
  return {kind:"ready",records:S.loadProjection(await r.json())};
 }).catch(()=>{request=null;return {kind:"error",records:[]};});
 return request;
}
function init(){
 document.querySelectorAll("[data-wiki-search]").forEach(root=>{
  if(root.dataset.searchReady)return;root.dataset.searchReady="1";
  const el=(t,v)=>{const n=document.createElement(t);if(v!==undefined)n.textContent=v;return n;};
  const controls=el("div"),status=el("p","公開用データを読み込み中です。"),results=el("div"),paging=el("div");
  controls.className="quest-controls";status.setAttribute("role","status");status.setAttribute("aria-live","polite");results.className="gathering-table-scroll";
  root.append(controls,status,results,paging);
  function field(label,node){node.setAttribute("aria-label",label);const l=el("label"),s=el("span",label);l.append(s,node);controls.append(l);return node;}
  const q=el("input");q.type="search";q.placeholder="英語名・日本語名・読み・別名・ID";field("名称・固有ID",q);
  function numberField(t){const e=el("input");e.type="number";e.min="0";e.step="1";return field(t,e);}
  const lo=numberField("必要／登録レベル下限"),hi=numberField("必要／登録レベル上限");
  const selects={};
  function select(t,values){const e=el("select");for(const [v,l] of values){const o=el("option",l);o.value=v;e.append(o);}return field(t,e);}
  for(const [k,label] of Object.entries(S.facetLabels))selects[k]=select(label,[["","すべて"]]);
  const sort=select("並べ替え",[["en","英語名 昇順"],["en-desc","英語名 降順"],["ja","日本語名・読み 昇順"],["ja-desc","日本語名・読み 降順"],["level","レベル 昇順"],["level-desc","レベル 降順"]]);
  const reset=el("button","検索条件をリセット");reset.type="button";reset.className="md-button";controls.append(reset);
  const retry=el("button","再読み込み");retry.type="button";retry.className="md-button";retry.hidden=true;controls.append(retry);
  const prev=el("button","前へ"),next=el("button","次へ"),pageLabel=el("span");for(const b of [prev,next]){b.type="button";b.className="md-button";}paging.append(prev,pageLabel,next);paging.hidden=true;
  const scope=(root.dataset.wikiSearchType||"").split(",").filter(Boolean);
  let records=[],referenceRecords=[],kind="loading",page=0;
  const controlsList=[q,lo,hi,...Object.values(selects),sort,reset];
  function fill(){for(const [k,s] of Object.entries(selects)){const old=s.value;s.replaceChildren();for(const v of [{value:"",label:"すべて"},...S.options(records,k,referenceRecords)]){const o=el("option",v.label);o.value=v.value;s.append(o);}if([...s.options].some(o=>o.value===old))s.value=old;s.disabled=kind!=="ready"||s.options.length===1;}}
  function render(){
   results.replaceChildren();paging.hidden=true;
   if(kind!=="ready"){status.textContent=kind==="loading"?"公開用データを読み込み中です。":kind==="missing"?"公開用JSONが未生成または見つかりません。登録準備中の場合があります。": "公開用データの読み込み・形式確認に失敗しました。再読み込みしてください。";return;}
   const invalid=[lo,hi].some(e=>e.validity.badInput||!e.checkValidity());
   const out=S.search(records,{query:q.value,minLevel:lo.value===""?null:lo.value,maxLevel:hi.value===""?null:hi.value,filters:Object.fromEntries(Object.entries(selects).map(([k,s])=>[k,s.value])),sort:sort.value},referenceRecords);
   if(invalid||out.invalid){status.textContent="レベルの数値・範囲を確認してください。";return;}
   status.textContent=out.total?out.count+" / "+out.total+" 件"+(out.count===0?"（該当なし）":""):"0 / 0 件（公開済みデータは未登録）";
   if(!out.count)return;
   const pages=Math.ceil(out.count/pageSize);page=Math.max(0,Math.min(page,pages-1));
   const table=el("table"),head=el("thead"),hr=el("tr"),body=el("tbody");for(const t of ["名称（日英）","種類","必要／登録Lv","確認状態","情報区分","対応ゲーム版"]){const th=el("th",t);th.scope="col";hr.append(th);}head.append(hr);table.append(head,body);
   for(const r of out.rows.slice(page*pageSize,(page+1)*pageSize)){
    const tr=el("tr"),td=el("td"),a=el("a",S.nameLabel(r.names));a.href=S.articleURL(r.article,base.href,r.datasetType);td.append(a);
    const lv=S.level(r),game=r.gameVersion?.status==="known"&&typeof r.gameVersion.value==="string"?r.gameVersion.value:r.gameVersion?.status==="not_applicable"?"対象外":"不明（未確認）";
    tr.append(td,el("td",S.config.types[r.datasetType]),el("td",lv.value===null?S.stateLabels[lv.state]:String(lv.value)),el("td",S.verificationLabels[r.verificationStatus]),el("td",S.lifecycleLabels[r.lifecycle]),el("td",game));body.append(tr);
   }
   results.append(table);paging.hidden=pages<=1;prev.disabled=page===0;next.disabled=page===pages-1;pageLabel.textContent=" "+(page+1)+" / "+pages+" ページ ";
  }
  function refresh(){page=0;render();}
  // Text/number inputs already refresh on input; refreshing on blur destroys a clicked result link.
  controls.addEventListener("input",refresh);controls.addEventListener("change",event=>{if(event.target.tagName==="SELECT")refresh();});
  reset.addEventListener("click",()=>{q.value=lo.value=hi.value="";Object.values(selects).forEach(s=>s.value="");sort.value="en";refresh();});
  prev.addEventListener("click",()=>{page--;render();});next.addEventListener("click",()=>{page++;render();});
  async function start(){kind="loading";controlsList.forEach(e=>e.disabled=true);retry.hidden=true;render();const data=await load();if(!root.isConnected)return;kind=scope.some(k=>!Object.hasOwn(S.config.types,k))?"error":data.kind;referenceRecords=data.records;records=scope.length?data.records.filter(r=>scope.includes(r.datasetType)):data.records;if(root.dataset.wikiSearchProfessionOnly==="true"){const index=new Map(data.records.map(r=>[r.id,r]));records=records.filter(r=>r.datasetType==="experience"&&!r.spoilerExcluded&&r.facts.profession?.state==="known"&&r.facts.profession.value?.datasetType==="professions"&&index.get(r.facts.profession.value.id)?.datasetType==="professions");}if(root.dataset.wikiSearchGuildRewardOnly==="true"){const index=new Map(data.records.map(r=>[r.id,r]));records=records.filter(r=>S.guildReward(r,index));}controlsList.forEach(e=>e.disabled=kind!=="ready");retry.hidden=kind==="ready";fill();refresh();}
  retry.addEventListener("click",()=>{request=null;start();});start();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
if(typeof document$!=="undefined"&&document$?.subscribe)document$.subscribe(init);
})();
