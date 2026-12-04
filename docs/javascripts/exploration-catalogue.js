/* Exploration catalogue: spoiler-safe registered metadata only. */
function initExplorationCatalogue(){
 const make=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
 const norm=WikiSearch.normalize,tags=WikiSearch.tags;
 const num=WikiSearch.integer;
 const cmp=WikiSearch.collator;
 document.querySelectorAll(".exploration-catalogue").forEach(root=>{
  const body=root.querySelector("tbody");if(root.dataset.ready||!body)return;root.dataset.ready="1";
  const rows=Array.from(body.rows),cell=(r,i)=>r.cells[i]?.textContent.trim()||"";
  const controls=make("div");controls.className="quest-controls";
  function field(t,e){e.setAttribute("aria-label",t);const l=make("label"),s=make("span",t);l.append(s,e);controls.append(l);return e;}
  function input(t,type){const e=make("input");e.type=type;if(type==="number"){e.min="0";e.step="1";}return field(t,e);}
  function select(t,opts){const e=make("select");opts.forEach(([v,s])=>{const o=make("option",s);o.value=v;e.append(o);});return field(t,e);}
  const q=input("名称（日英）","search"),lo=input("必要レベル下限","number"),hi=input("必要レベル上限","number");
  const facets=[[2,"分類"],[3,"地域"],[5,"目的"]].map(([i,t])=>[i,select(t,[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,i))))].sort(cmp.compare).map(x=>[x,x])])]);
  const town=root.dataset.kind==="town";
  const facility=town?select("必要な施設",[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,9))))].sort(cmp.compare).map(x=>[x,x])]):null;
  const npc=town?input("施設・NPC名（日英）","search"):null;
  const travel=root.dataset.kind==="travel";
  const departure=travel?input("出発地（日英）","search"):null,destination=travel?input("目的地（日英）","search"):null;
  const discovery=root.dataset.kind==="discovery",chest=root.dataset.kind==="chest",lootrunEffect=root.dataset.kind==="lootrun-effect";
  if(lootrunEffect)facets.push([9,select("効果・目的",[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,9))))].sort(cmp.compare).map(x=>[x,x])])]);
  const effectQuery=lootrunEffect?input("効果・達成条件","search"):null;
  if(chest){for(const [i,t] of [[9,"Tier"],[10,"報酬分類"]])facets.push([i,select(t,[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,i))))].sort(cmp.compare).map(x=>[x,x])])]);}
  const eventArea=["event","special-area"].includes(root.dataset.kind),route=root.dataset.kind==="route";
  if(route)facets.push([9,select("報酬分類",[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,9))))].sort(cmp.compare).map(x=>[x,x])])]);
  const timeMax=route?input("推定所要時間上限（分）","number"):null;
  if(timeMax)timeMax.step="any";
  const minutes=r=>{const s=r.cells[10]?.dataset.minutes;return s!==undefined&&s.trim()!==""&&Number.isFinite(Number(s))&&Number(s)>0?Number(s):null;};
  if(eventArea){for(const [i,t] of [[9,"開催・解放条件"],[10,"報酬分類"],[11,"開催区分"]])facets.push([i,select(t,[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,i))))].sort(cmp.compare).map(x=>[x,x])])]);}
  const reward=discovery?select("報酬分類",[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,9))))].sort(cmp.compare).map(x=>[x,x])]):null;
  const xpMin=discovery?input("初回XP下限","number"):null,xpMax=discovery?input("初回XP上限","number"):null;
  const sort=select("並べ替え",[["asc","必要レベル：低い順"],["desc","必要レベル：高い順"],["name","名称順"],["region","地域順"],["rating","おすすめ度：高い順"],...(discovery?[["xp","初回XP：高い順"],["difficulty","攻略難易度：低い順"],["priority","攻略優先度：高い順"]]:[]),...(eventArea?[["difficulty","攻略・探索難易度：低い順"],["priority","攻略優先度：高い順"]]:[]),...(route?[["minutes","所要時間：短い順"],["difficulty","探索難易度：低い順"]]:[])]);
  const reset=make("button","絞り込みを解除");reset.type="button";reset.className="md-button";controls.append(reset);
  const status=make("p");status.setAttribute("role","status");root.prepend(controls,status);
  const xp=r=>num(r.cells[10]?.dataset.xp),grade=(r,i,k)=>{const x=num(r.cells[i]?.dataset[k]);return x!==null&&x>=1&&x<=5?x:null;};
  if(discovery){
   const ids=rows.map(r=>r.dataset.discoveryId||""),eligible=rows.filter((r,i)=>WikiStorage.validId(ids[i])&&ids.indexOf(ids[i])===ids.lastIndexOf(ids[i])&&r.dataset.discoveryRegion&&r.cells.length>=14);
   const S=WikiStorage,key=S.discoveryKey;let done=new Set(),saved=true;
   try{done=new Set(S.read(localStorage,key));}catch{saved=false;}
   const panel=make("div"),total=make("p"),regional=make("div"),note=make("p"),resetFound=make("button","発見済みチェックをリセット");total.setAttribute("role","status");resetFound.type="button";resetFound.className="md-button";panel.append(total,regional,note,resetFound);root.prepend(panel);
   const checks=eligible.map(r=>{const id=r.dataset.discoveryId,cb=make("input");cb.type="checkbox";cb.setAttribute("aria-label",cell(r,1)+" を発見済みにする");r.cells[13].append(cb);cb.addEventListener("change",()=>{const on=cb.checked;update(old=>on?[...new Set([...old,id])]:old.filter(x=>x!==id));});return {id,cb,region:r.dataset.discoveryRegion};});
   let pending=Promise.resolve();function update(fn){pending=pending.then(async()=>{if(saved){try{let next;const result=await S.transact(localStorage,[[key,old=>{next=fn(old);return next;}]]);if(!result.ok)throw result;done=new Set(next);renderProgress();return;}catch{saved=false;}}done=new Set(fn([...done]));renderProgress();});}function reload(){if(!saved)return;try{done=new Set(S.read(localStorage,key));}catch{saved=false;}renderProgress();}window.addEventListener("storage",e=>{if(e.key===key||e.key===null)reload();});window.addEventListener("wynnwiki-progress",e=>{if(e.detail.keys.includes(key))reload();});
   function renderProgress(){const fmt=a=>a.length?`${a.filter(x=>done.has(x.id)).length} / ${a.length}（${(100*a.filter(x=>done.has(x.id)).length/a.length).toFixed(1)}%）`:"未算出（登録なし）";checks.forEach(x=>x.cb.checked=done.has(x.id));total.textContent="全体の発見達成率："+fmt(checks);regional.replaceChildren();const regions=[...new Set(checks.map(x=>x.region))].sort(cmp.compare);regions.forEach(region=>regional.append(make("p",region+"："+fmt(checks.filter(x=>x.region===region)))));note.textContent=(saved?"このブラウザに保存します。":"保存不可：このページ内のみ保持します。")+" ゲーム内進捗とは同期しません。"+(eligible.length<rows.length?" ID・所属地域の不足や重複がある行は集計対象外です。":"");}
   resetFound.disabled=!eligible.length;resetFound.addEventListener("click",()=>{if(!window.confirm("発見済みチェックをリセットしますか？"))return;const scope=new Set(eligible.map(r=>r.dataset.discoveryId));update(old=>old.filter(id=>!scope.has(id)));});renderProgress();
  }
  function refresh(){
   const l=num(lo.value),h=num(hi.value),invalid=[lo,hi].some(e=>e.validity.badInput||(e.value!==""&&(!e.checkValidity()||num(e.value)===null)))||(l!==null&&h!==null&&l>h);
   const name=r=>r.cells[1]?.dataset.yomi||cell(r,1),rating=r=>{const v=num(r.cells[6]?.dataset.rating);return v!==null&&v>=1&&v<=5?v:null;};
   rows.sort((a,b)=>{const tie=cmp.compare(name(a),name(b));if(sort.value==="name")return tie;if(sort.value==="region")return cmp.compare(cell(a,3),cell(b,3))||tie;const score=r=>sort.value==="rating"?rating(r):sort.value==="xp"?xp(r):sort.value==="minutes"?minutes(r):sort.value==="difficulty"?grade(r,eventArea?13:11,"difficulty"):sort.value==="priority"?grade(r,eventArea?14:12,"priority"):num(cell(r,0));const x=score(a),y=score(b);if(x===null||y===null)return x===y?tie:x===null?1:-1;return (["asc","difficulty","minutes"].includes(sort.value)?x-y:y-x)||tie;});
   const xl=xpMin?num(xpMin.value):null,xh=xpMax?num(xpMax.value):null,xInvalid=discovery&&([xpMin,xpMax].some(e=>e.validity.badInput||(e.value!==""&&(!e.checkValidity()||num(e.value)===null)))||(xl!==null&&xh!==null&&xl>xh));
   const maxTime=timeMax&&timeMax.value!==""?Number(timeMax.value):null,timeInvalid=timeMax!==null&&(timeMax.validity.badInput||(maxTime!==null&&(!timeMax.checkValidity()||!Number.isFinite(maxTime)||maxTime<0)));
   let count=0;rows.forEach(r=>{const lv=num(cell(r,0));r.hidden=invalid||!WikiSearch.matchRow(r,[1],q.value)||(l!==null&&(lv===null||lv<l))||(h!==null&&(lv===null||lv>h))||!WikiSearch.matchFacets(r,facets,cell)||(facility!==null&&facility.value!==""&&!tags(cell(r,9)).includes(facility.value))||(npc!==null&&!norm(cell(r,9)+" "+cell(r,10)).includes(norm(npc.value)));if(travel&&(!norm(cell(r,9)).includes(norm(departure.value))||!norm(cell(r,10)).includes(norm(destination.value))))r.hidden=true;if(discovery&&(xInvalid||(reward.value&&!tags(cell(r,9)).includes(reward.value))||(xl!==null&&(xp(r)===null||xp(r)<xl))||(xh!==null&&(xp(r)===null||xp(r)>xh))))r.hidden=true;if(lootrunEffect&&!norm(cell(r,9)+" "+cell(r,10)).includes(norm(effectQuery.value)))r.hidden=true;if(route&&(timeInvalid||(maxTime!==null&&(minutes(r)===null||minutes(r)>maxTime))))r.hidden=true;if(!r.hidden)count++;body.append(r);});
   status.textContent=timeInvalid?"所要時間の範囲を確認してください。":invalid||xInvalid?"必要レベル・XPの範囲を確認してください。":WikiSearch.countText(count,rows.length,"確認済み探索データは登録準備中です。");
  }
  controls.addEventListener("input",refresh);controls.addEventListener("change",refresh);reset.addEventListener("click",()=>{q.value=lo.value=hi.value="";if(facility)facility.value="";if(npc)npc.value="";if(departure)departure.value="";if(destination)destination.value="";if(reward)reward.value="";if(effectQuery)effectQuery.value="";if(timeMax)timeMax.value="";if(xpMin)xpMin.value="";if(xpMax)xpMax.value="";facets.forEach(([,s])=>s.value="");sort.value="asc";refresh();});refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initExplorationCatalogue);else initExplorationCatalogue();
