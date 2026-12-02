/* Guild references: search verified editorial rows; copy commands without execution. */
function initGuildReference(){
 const make=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
 const norm=s=>String(s??"").normalize("NFKC").toLowerCase().trim();
 document.querySelectorAll(".guild-reference").forEach(root=>{
  if(root.dataset.ready)return;const tbody=root.querySelector("tbody");if(!tbody)return;root.dataset.ready="1";
  const rows=Array.from(tbody.rows),texts=new Map(rows.map(r=>[r,norm(r.textContent)]));
  const controls=make("div");controls.className="quest-controls";
  const benefits=root.dataset.kind==="benefits",territory=root.dataset.kind==="territory",defense=root.dataset.kind==="defense",warGuide=root.dataset.kind==="war-guide",towerAttack=root.dataset.kind==="tower-attack",warBuild=root.dataset.kind==="war-build",guildRaid=root.dataset.kind==="guild-raid",reward=root.dataset.kind==="guild-reward",contribution=root.dataset.kind==="guild-contribution",guildLevel=root.dataset.kind==="guild-level",resource=root.dataset.kind==="guild-resource";
  const label=make("label",benefits?"メリット・適用条件の検索":territory?"領土・接続先の検索":defense?"防衛レベル・設定の検索":warGuide?"攻略・職業・条件の検索":towerAttack?"攻撃・対処方法の検索":warBuild?"ビルド名・条件の検索":guildRaid?"レイド・報酬・参加条件の検索":reward?"報酬名・条件の検索":contribution?"貢献方法・条件の検索":guildLevel?"レベル・解放要素の検索":resource?"資源名・用途の検索":root.dataset.kind==="commands"?"コマンド・用途・使用条件の検索":"用語・意味（日英）の検索");
  const search=make("input");search.type="search";label.append(search);controls.append(label);
  const tags=(r,i)=>(r.cells[i]?.textContent||"").split("、").map(x=>x.trim()).filter(Boolean);
  const facets=(benefits?[[1,"目的"],[2,"区分"]]:territory?[[1,"地域"],[2,"領土の種類"]]:defense?[[1,"比較条件"]]:warGuide?[[1,"防衛レベル"],[2,"職業・役割"]]:towerAttack?[[1,"防衛設定"],[2,"攻撃の種類"]]:warBuild?[[1,"職業"],[2,"アーキタイプ"],[3,"役割"],[4,"防衛レベル"],[5,"Mythic使用"]]:guildRaid?[[2,"報酬分類"]]:reward?[[1,"報酬の種類"],[2,"獲得条件"],[3,"コンテンツ"]]:contribution?[[1,"貢献目的"],[2,"コンテンツ"]]:resource?[[1,"資源の種類"]]:[]).map(([i,t])=>{const l=make("label",t),s=make("select");for(const v of ["",...[...new Set(rows.flatMap(r=>tags(r,i)))].sort((a,b)=>a.localeCompare(b,"ja"))]){const o=make("option",v||"すべて");o.value=v;s.append(o);}l.append(s);controls.append(l);return [i,s];});
  let budget=null,group=null,sort=null,raidLevel=null,raidDifficulty=null;
  const numeric=s=>typeof s==="string"&&s.trim()!==""&&Number.isFinite(Number(s))&&Number(s)>=0?Number(s):null;
  if(warBuild){
   const b=make("label","必要予算上限（E）");budget=make("input");budget.type="number";budget.min="0";budget.step="any";b.append(budget);controls.append(b);
   const addSelect=(label,options)=>{const l=make("label",label),s=make("select");for(const [v,t] of options){const o=make("option",t);o.value=v;s.append(o);}l.append(s);controls.append(l);return s;};
   group=addSelect("比較条件",[["","すべて"],...[...new Set(rows.map(r=>r.dataset.group).filter(Boolean))].sort().map(v=>[v,v])]);
   sort=addSelect("並べ替え",[["name","登録順"],["dps","DPS：高い順"],["ehp","EHP：高い順"],["rating","おすすめ度：高い順"]]);
  }
  if(guildRaid||reward||contribution){
   const l=make("label","必要レベル上限");raidLevel=make("input");raidLevel.type="number";raidLevel.min="0";raidLevel.step="1";l.append(raidLevel);controls.append(l);
   if(guildRaid){const d=make("label","攻略難易度");raidDifficulty=make("select");for(const v of ["","1","2","3","4","5"]){const o=make("option",v||"すべて");o.value=v;raidDifficulty.append(o);}d.append(raidDifficulty);controls.append(d);}
  }
  const reset=make("button","検索を解除");reset.type="button";reset.className="md-button";controls.append(reset);
  const status=make("p");status.setAttribute("role","status");root.prepend(controls,status);
  if(root.dataset.kind==="commands")rows.forEach(row=>{
   const code=row.cells[0]?.querySelector("code.guild-command"),value=code?.textContent.trim();
   if(!value||!value.startsWith("/")||/[\r\n]/.test(value))return;
   const b=make("button","コマンドをコピー");b.type="button";b.className="md-button";b.setAttribute("aria-label",value+" をコピー");
   const msg=make("span");msg.setAttribute("role","status");
   b.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(value);msg.textContent=" コピーしました。引数・使用条件を確認してください。";}catch{msg.textContent=" コピーできません。構文を選択してコピーしてください。";}});
   code.after(b,msg);
  });
  function refresh(){const q=norm(search.value);let n=0;const cap=budget?numeric(budget.value):null,invalid=budget&&budget.value!==""&&(cap===null||!budget.checkValidity()),lv=raidLevel?numeric(raidLevel.value):null,invalidLevel=raidLevel&&raidLevel.value!==""&&(lv===null||!Number.isInteger(lv)||!raidLevel.checkValidity());
   if(warBuild){sort.disabled=!group.value;if(sort.disabled)sort.value="name";const key=sort.value,score=r=>{const v=numeric(r.dataset[key]);return key==="rating"&&(v===null||!Number.isInteger(v)||v<1||v>5)?null:v;};const ordered=[...rows];if(key!=="name")ordered.sort((a,b)=>{const x=score(a),y=score(b);return x===null||y===null?(x===y?0:x===null?1:-1):y-x;});ordered.forEach(r=>tbody.append(r));}
   rows.forEach(r=>{const cost=warBuild?numeric(r.cells[6]?.dataset.budget):null;r.hidden=!!invalid||!texts.get(r).includes(q)||!facets.every(([i,s])=>!s.value||tags(r,i).includes(s.value))||(warBuild&&((group.value&&r.dataset.group!==group.value)||(cap!==null&&(cost===null||cost>cap))));if(guildRaid||reward||contribution){const need=numeric(r.cells[guildRaid?1:reward?4:3]?.dataset.level),difficulty=numeric(r.cells[3]?.dataset.difficulty);if(invalidLevel||(lv!==null&&(need===null||!Number.isInteger(need)||need>lv))||(raidDifficulty?.value&&difficulty!==Number(raidDifficulty.value)))r.hidden=true;}if(!r.hidden)n++;});status.textContent=invalidLevel?"必要レベル上限を確認してください。":invalid?"予算上限を確認してください。":rows.length?n+" / "+rows.length+" 件":"確認済みデータは登録準備中です。";}
  search.addEventListener("input",refresh);facets.forEach(([,s])=>s.addEventListener("change",refresh));if(warBuild){budget.addEventListener("input",refresh);group.addEventListener("change",refresh);sort.addEventListener("change",refresh);}if(raidLevel){raidLevel.addEventListener("input",refresh);raidDifficulty?.addEventListener("change",refresh);}reset.addEventListener("click",()=>{search.value="";if(raidLevel){raidLevel.value="";if(raidDifficulty)raidDifficulty.value="";}facets.forEach(([,s])=>s.value="");if(warBuild){budget.value="";group.value="";sort.value="name";}refresh();});refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initGuildReference);else initGuildReference();
