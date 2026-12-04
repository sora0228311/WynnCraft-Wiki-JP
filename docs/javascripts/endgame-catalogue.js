/* Search verified combat content; no assumptions about availability or requirements. */
function initEndgameCatalogue(){
 const norm=WikiSearch.normalize;
 const tags=WikiSearch.tags;
 const num=WikiSearch.integer;
 const collator=WikiSearch.collator;
 document.querySelectorAll(".endgame-catalogue").forEach(root=>{
  if(root.dataset.ready)return;
  const body=root.querySelector("tbody");if(!body)return;root.dataset.ready="1";
  const rows=Array.from(body.rows),cell=(r,i)=>r.cells[i]?.textContent.trim()||"";
  const controls=document.createElement("div");controls.className="quest-controls";
  function add(name,el){el.setAttribute("aria-label",name);const label=document.createElement("label"),title=document.createElement("span");title.textContent=name;label.append(title,el);controls.append(label);return el;}
  function input(name,type,min=0){const el=document.createElement("input");el.type=type;if(type==="number"){el.min=String(min);el.step="1";}el.placeholder=type==="search"?"英語名・日本語名":"指定なし";return add(name,el);}
  function select(name,options){const el=document.createElement("select");options.forEach(([v,t])=>{const op=document.createElement("option");op.value=v;op.textContent=t;el.append(op);});return add(name,el);}
  const query=input("コンテンツ名","search"),lo=input("必要レベル下限","number"),hi=input("必要レベル上限","number"),players=input("攻略予定人数","number",1);
  const facets=[[3,"種類"],[4,"推奨レベル帯"],[5,"地域"],[6,"難易度"],[8,"推定攻略時間"],[9,"解放条件"],[10,"必要アイテム"],[11,"報酬"],[12,"攻略目的"]];
  const filters=facets.map(([i,name])=>[i,select(name,[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,i))))].sort(collator.compare).map(x=>[x,x])])]);
  const sort=select("並べ替え",[["lv","必要レベル：低い順"],["lv-desc","必要レベル：高い順"],["en","英語名：A–Z"],["ja","日本語名：五十音順"],["type","種類順"],["region","地域順"],["time","推定攻略時間：短い順"],["difficulty","難易度：低い順"]]);
  const reset=document.createElement("button");reset.type="button";reset.className="md-button";reset.textContent="絞り込みを解除";controls.append(reset);
  const count=document.createElement("p");count.setAttribute("role","status");root.prepend(controls,count);
  function compare(a,b,desc=false){if(a===null||b===null)return a===b?0:a===null?1:-1;return desc?b-a:a-b;}
  function refresh(){
   const l=num(lo.value),h=num(hi.value),p=num(players.value),q=norm(query.value);
   const invalid=[lo,hi,players].some(el=>el.validity.badInput||(el.value!==""&&(!el.checkValidity()||num(el.value)===null)))||(l!==null&&h!==null&&l>h);
   rows.sort((a,b)=>{
    let c=0;
    if(sort.value==="lv"||sort.value==="lv-desc")c=compare(num(cell(a,0)),num(cell(b,0)),sort.value==="lv-desc");
    else if(sort.value==="time")c=compare(num(a.cells[8]?.dataset.minutes),num(b.cells[8]?.dataset.minutes));
    else if(sort.value==="difficulty")c=compare(num(a.cells[6]?.dataset.difficulty),num(b.cells[6]?.dataset.difficulty));
    else if(sort.value==="ja")c=collator.compare(a.cells[2]?.dataset.yomi||cell(a,2),b.cells[2]?.dataset.yomi||cell(b,2));
    else{const i=({en:1,type:3,region:5})[sort.value]??1;c=collator.compare(cell(a,i),cell(b,i));}
    return c||collator.compare(cell(a,1),cell(b,1));
   });
   let n=0;rows.forEach(r=>{
    const lv=num(cell(r,0)),min=num(r.cells[7]?.dataset.minPlayers),max=num(r.cells[7]?.dataset.maxPlayers),unlimited=r.cells[7]?.dataset.noMax==="true";
    const fits=WikiEndgame.partyMatches(p,min,max,unlimited);
    r.hidden=invalid||!WikiSearch.matchRow(r,[1,2],q)||!(l===null||lv!==null&&lv>=l)||!(h===null||lv!==null&&lv<=h)||!fits||!WikiSearch.matchFacets(r,filters,cell);
    if(!r.hidden)n++;body.append(r);
   });
   count.textContent=invalid?"検索条件の数値を確認してください。":WikiSearch.countText(n,rows.length,"コンテンツ情報は登録準備中です。");
  }
  controls.addEventListener("input",refresh);controls.addEventListener("change",refresh);
  reset.addEventListener("click",()=>{query.value=lo.value=hi.value=players.value="";filters.forEach(([,s])=>s.value="");sort.value="lv";refresh();});refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initEndgameCatalogue);else initEndgameCatalogue();
