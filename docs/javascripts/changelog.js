/* C-11: enhance the original rendered changelog, preserve nodes and anchors. */
(function(){
"use strict";
const C=window.WikiChangelog;
if(!C)return;
function init(){
 for(const root of document.querySelectorAll("[data-wiki-changelog]")){
  if(root.dataset.ready)return;root.dataset.ready="1";
  const el=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
  // The marker is immediately before the first release heading. Stop at the policy section.
  const sections=[];
  function headingText(h){const clone=h.cloneNode(true);clone.querySelectorAll(".headerlink").forEach(n=>n.remove());return clone.textContent.trim();}
  let cursor=root.nextElementSibling;
  while(cursor){
   if(cursor.tagName!=="H2"){cursor=cursor.nextElementSibling;continue;}
   if(headingText(cursor)==="バージョンの付け方")break;
   const h=cursor,nodes=[h];cursor=h.nextElementSibling;
   while(cursor&&cursor.tagName!=="H2"){nodes.push(cursor);cursor=cursor.nextElementSibling;}
   const meta=nodes.filter(n=>n.hasAttribute("data-changelog-kind")||n.hasAttribute("data-changelog-category"));
   const body=nodes.slice(1).filter(n=>!meta.includes(n)).map(n=>n.tagName==="UL"||n.tagName==="OL"?Array.from(n.children).map(li=>li.textContent).join("\n"):n.textContent).join("\n");
   sections.push({title:headingText(h),body,kind:meta.length===1?meta[0].dataset.changelogKind:null,category:meta.length===1?meta[0].dataset.changelogCategory:null,nodes});
  }
  const data=C.prepare(sections),controls=el("div"),status=el("p"),warning=el("p"),list=el("div");
  controls.className="quest-controls changelog-controls";status.setAttribute("role","status");status.setAttribute("aria-live","polite");list.className="changelog-results";warning.className="changelog-warning";
  root.append(controls,status,warning,list);
  function field(t,e){const label=el("label",t);e.setAttribute("aria-label",t);label.append(e);controls.append(label);return e;}
  function input(t,type="search"){const e=el("input");e.type=type;return field(t,e);}
  function select(t,values){const e=el("select");for(const [v,l] of values){const o=el("option",l);o.value=v;e.append(o);}return field(t,e);}
  const q=input("更新内容・キーワード"),v=input("Wikiバージョン"),from=input("更新日（開始）","date"),to=input("更新日（終了）","date");
  v.placeholder="例：0.115 または 0.115.0";
  const kind=select("更新分類",[["","すべて"],...C.kinds.map(s=>[s,s]),["unknown","詳細分類未記録"]]);
  const category=select("カテゴリー",[["","すべて"],...C.categories.map(s=>[s,s]),["unknown","未記録"]]);
  const task=select("制作工程ID",[["","すべて"],...[...new Set(data.rows.flatMap(r=>r.tasks))].sort().map(s=>[s,s])]);
  const phase=select("公開区分",[["","すべて"],["pre","制作段階"],["release","正式公開以降"]]);
  const tier=select("バージョン更新区分",[["","すべて"],["major","メジャー"],["minor","マイナー"],["patch","パッチ"],["unknown","未判定"]]);
  const sort=select("並べ替え",[["date-desc","更新日：新しい順"],["date-asc","更新日：古い順"],["version-desc","バージョン：降順"],["version-asc","バージョン：昇順"]]);
  function button(t,fn){const b=el("button",t);b.type="button";b.className="md-button";b.addEventListener("click",fn);controls.append(b);return b;}
  button("検索条件リセット",reset);
  const wrappers=new Map();
  for(const r of data.rows){
   const entry=el("section");entry.className="changelog-entry";entry.dataset.version=r.version;entry.dataset.date=r.date;
   const nodes=sections[r.index].nodes,head=nodes[0];entry.append(head);
   const meta=el("p","更新分類："+(r.kind==="unknown"?"未記録":r.kind)+" ／ カテゴリー："+(r.category==="unknown"?"未記録":r.category));meta.className="changelog-meta";entry.append(meta);
   // Preserve full original content, including existing links, in a native details control.
   const details=el("details"),summary=el("summary","更新内容を表示・非表示");details.open=true;details.append(summary,...nodes.slice(1));entry.append(details);
   wrappers.set(r.index,entry);list.append(entry);
  }
  warning.textContent=data.bad.length?"形式不正・重複の履歴 "+data.bad.length+" 件は検索対象外です。原文を下に保持しています。":"";
  function render(){
   const result=C.query(data.rows,{q:q.value,version:v.value.trim(),from:from.value,to:to.value,kind:kind.value,category:category.value,task:task.value,phase:phase.value,tier:tier.value,sort:sort.value});
   const invalid=result.invalid||from.validity.badInput||to.validity.badInput;
   const matching=new Set(invalid?[]:result.rows.map(r=>r.index));
   for(const [i,e] of wrappers)e.hidden=!matching.has(i);
   if(!invalid)for(const r of result.rows)list.append(wrappers.get(r.index));
   status.textContent=invalid?"バージョン形式・日付範囲を確認してください。":result.rows.length+" / "+data.rows.length+" 件"+(result.rows.length?"":"（該当なし）");
  }
  function reset(){for(const e of [q,v,from,to,kind,category,task,phase,tier])e.value="";sort.value="date-desc";render();}
  controls.addEventListener("input",e=>{if(e.target.tagName==="INPUT")render();});
  controls.addEventListener("change",e=>{if(e.target.tagName==="SELECT"||e.target.type==="date")render();});
  button("表示中の詳細をすべて閉じる",()=>{for(const e of wrappers.values())if(!e.hidden)e.querySelector("details").open=false;});
  button("表示中の詳細をすべて開く",()=>{for(const e of wrappers.values())if(!e.hidden)e.querySelector("details").open=true;});
  function revealHash(){
   if(!root.isConnected||!location.hash)return;
   let id;try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}
   const target=document.getElementById(id),entry=target?.closest(".changelog-entry");
   if(!entry||!root.contains(entry))return;
   if(entry.hidden)reset();
   entry.querySelector("details").open=true;
   requestAnimationFrame(()=>target.scrollIntoView({block:"start"}));
  }
  window.addEventListener("hashchange",revealHash);render();revealHash();
 }
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
if(typeof document$!=="undefined"&&document$?.subscribe)document$.subscribe(init);
})();
