/* Item catalogue: verified data only, combined filters. */
function initItemCatalogue(){
  const collator=new Intl.Collator("ja",{numeric:true,sensitivity:"base"});
  const norm=s=>String(s||"").normalize("NFKC").toLowerCase().trim();
  const tags=s=>String(s||"").split("、").map(v=>v.trim()).filter(Boolean);
  const num=s=>s!==""&&s!==null&&s!==undefined&&Number.isFinite(Number(s))?Number(s):null;
  const data=(cell,attr)=>{try{const v=JSON.parse(cell?.dataset[attr]||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return {};}};
  document.querySelectorAll(".item-catalogue").forEach(root=>{
    if(root.dataset.ready)return;
    const body=root.querySelector("table")?.tBodies[0];if(!body)return;
    root.dataset.ready="1";
    const rows=Array.from(body.rows), cell=(r,i)=>r.cells[i]?.textContent.trim()||"";
    const req=r=>data(r.cells[8],"requirements"), ids=r=>data(r.cells[9],"identifications");
    const controls=document.createElement("div");controls.className="quest-controls item-controls";
    function add(label,el){const l=document.createElement("label"),t=document.createElement("span");t.textContent=label;l.append(t,el);controls.append(l);return el;}
    function input(label,type,placeholder){const el=document.createElement("input");el.type=type;el.placeholder=placeholder;if(type==="number")el.step="any";return add(label,el);}
    function select(label,options){const el=document.createElement("select");options.forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;el.append(o);});return add(label,el);}
    const query=input("アイテム名","search","英語名・日本語名");
    const lo=input("必要レベル（下限）","number","指定なし"),hi=input("必要レベル（上限）","number","指定なし");lo.min=hi.min="0";lo.step=hi.step="1";
    const facets=[[3,"装備・アイテム種類"],[4,"レアリティ"],[5,"職業"],[6,"属性"],[7,"攻撃速度"],[10,"入手方法"],[11,"用途"]];
    const filters=facets.map(([i,label])=>[i,select(label,[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,i))))].sort(collator.compare).map(x=>[x,x])])]);
    const skills=[["str","Strength（筋力）"],["dex","Dexterity（器用さ）"],["int","Intelligence（知力）"],["def","Defence（防御）"],["agi","Agility（敏捷性）"]];
    const skillFilters=skills.map(([key,name])=>{const el=input(name+"の必要値上限","number","指定なし");el.min="0";el.step="1";return [key,el];});
    const statKeys=[...new Set(rows.flatMap(r=>Object.keys(ids(r))))].sort(collator.compare);
    const stat=select("鑑定ステータス",[["","すべて"],...statKeys.map(x=>[x,x])]);
    const statMin=input("鑑定値の上限がこの値以上","number","指定なし");statMin.disabled=true;
    const sort=select("並べ替え",[["lv","必要レベル：低い順"],["lv-desc","必要レベル：高い順"],["en","英語名：A–Z"],["ja","日本語名：五十音順"],["type","種類順"],["rarity","レアリティ名順"],["stat","選択した鑑定値の上限：高い順"]]);
    const reset=document.createElement("button");reset.type="button";reset.className="md-button";reset.textContent="絞り込みを解除";controls.append(reset);
    const count=document.createElement("p");count.setAttribute("role","status");root.prepend(controls,count);
    function compareNumeric(a,b,desc=false){if(a===null||b===null)return a===b?0:a===null?1:-1;return desc?b-a:a-b;}
    function refresh(){
      statMin.disabled=!stat.value;
      const needle=norm(query.value),min=num(lo.value),max=num(hi.value),threshold=num(statMin.value);
      const statValue=r=>stat.value&&Object.hasOwn(ids(r),stat.value)?num(ids(r)[stat.value]):null;
      rows.sort((a,b)=>{
        let cmp=0;
        if(sort.value==="lv"||sort.value==="lv-desc")cmp=compareNumeric(num(cell(a,0)),num(cell(b,0)),sort.value==="lv-desc");
        else if(sort.value==="stat")cmp=compareNumeric(statValue(a),statValue(b),true);
        else if(sort.value==="ja")cmp=collator.compare(a.cells[2]?.dataset.yomi||cell(a,2),b.cells[2]?.dataset.yomi||cell(b,2));
        else {const i=({en:1,type:3,rarity:4})[sort.value]??1;cmp=collator.compare(cell(a,i),cell(b,i));}
        return cmp||collator.compare(cell(a,1),cell(b,1));
      });
      let visible=0;
      rows.forEach(r=>{
        const lv=num(cell(r,0)), requirements=req(r), value=statValue(r);
        const ok=(!needle||norm(cell(r,1)+" "+cell(r,2)+" "+(r.cells[2]?.dataset.yomi||"")).includes(needle))
          &&(min===null||(lv!==null&&lv>=min))&&(max===null||(lv!==null&&lv<=max))
          &&filters.every(([i,s])=>!s.value||tags(cell(r,i)).includes(s.value))
          &&skillFilters.every(([key,el])=>{const limit=num(el.value),v=Object.hasOwn(requirements,key)?num(requirements[key]):null;return limit===null||(v!==null&&v<=limit);})
          &&(!stat.value||(value!==null&&(threshold===null||value>=threshold)));
        r.hidden=!ok;if(ok)visible++;body.append(r);
      });
      count.textContent=rows.length?visible+" / "+rows.length+" 件":"アイテム情報は登録準備中です。";
    }
    controls.addEventListener("input",refresh);controls.addEventListener("change",refresh);
    reset.addEventListener("click",()=>{query.value=lo.value=hi.value=statMin.value="";filters.forEach(([,s])=>s.value="");skillFilters.forEach(([,s])=>s.value="");stat.value="";sort.value="lv";refresh();});
    refresh();
  });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initItemCatalogue);else initItemCatalogue();
