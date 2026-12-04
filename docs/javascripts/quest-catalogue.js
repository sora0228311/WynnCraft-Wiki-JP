/* Quest catalogue: filters and sorting for registered, verified entries. */
/* D-04: only the exact five-symbol rating format is eligible. */
function questPriority(raw){
  if(typeof raw!=="string"||!/^(?:★{1,5}☆{0,4})$/.test(raw)||raw.length!==5)return null;
  return (raw.match(/★/g)||[]).length;
}
function questLevelOrder(a,b,desc=false){return a===null||b===null?a===b?0:a===null?1:-1:desc?b-a:a-b;}
function initQuestCatalogue() {
  const norm=WikiSearch.normalize;
  const tags=WikiSearch.tags;
  const collator = WikiSearch.collator;
  const number=WikiSearch.integer;
  document.querySelectorAll(".quest-catalogue").forEach(root => {
    if (root.dataset.ready) return;
    const table = root.querySelector("table"), body = table?.tBodies[0];
    if (!body) return;
    root.dataset.ready="1";
    const rows = Array.from(body.rows);
    const cell = (r,i) => r.cells[i]?.textContent.trim() || "";
    rows.forEach(r=>{const priority=cell(r,12);if((questPriority(priority)??0)>=4){const mark=document.createElement("span");mark.className="quest-important";mark.textContent="★ 重要";r.cells[1]?.append(" ",mark);}});
    const controls = document.createElement("div");
    controls.className="quest-controls";
    const add = (name,control) => {
      const label=document.createElement("label");
      const title=document.createElement("span");
      title.textContent=name;
      control.setAttribute("aria-label",name);label.append(title,control);
      controls.append(label);
      return control;
    };
    const query = document.createElement("input");
    query.type="search"; query.placeholder="英語名・日本語名";
    add("クエスト名",query);
    const min=document.createElement("input"), max=document.createElement("input");
    for (const field of [min,max]) {field.type="number";field.min="1";field.step="1";}
    min.placeholder="指定なし";max.placeholder="指定なし";
    add("必要レベル（下限）",min);add("必要レベル（上限）",max);
    const option=(select,value,label)=>{
      const el=document.createElement("option");el.value=value;el.textContent=label;select.append(el);
    };
    const facets=[[3,"地域・街"],[4,"シリーズ"],[5,"種類"],[6,"目的・報酬分類"],[7,"報酬"],[8,"難易度"],[9,"推定攻略時間"],[10,"攻略人数"],[11,"前提クエスト"],[12,"攻略優先度"]];
    const filters=facets.map(([i,name])=>{
      const select=document.createElement("select");
      option(select,"","すべて");
      const values=[...new Set(rows.flatMap(r=>tags(cell(r,i))))].sort(collator.compare);
      values.forEach(v=>option(select,v,v));
      add(name,select);
      return [i,select];
    });
    const sort=document.createElement("select");
    [["level","必要レベル：低い順"],["level-desc","必要レベル：高い順"],["en","英語名：A–Z"],["ja","日本語名：五十音順"],["region","地域・街順"],["series","シリーズ順"],["type","種類順"],["priority","攻略優先度：高い順"]].forEach(([v,l])=>option(sort,v,l));
    add("並べ替え",sort);
    const reset=document.createElement("button");reset.type="button";reset.className="md-button";reset.textContent="絞り込みを解除";controls.append(reset);
    const count=document.createElement("p");count.setAttribute("role","status");
    root.prepend(controls,count);
    function refresh(){
      const needle=norm(query.value), lo=min.value===""?null:Number(min.value), hi=max.value===""?null:Number(max.value);
      const invalid=WikiSearch.invalidRange(min,max);
      const order=sort.value;
      const textKey=r=>order==="ja"?(r.cells[2]?.dataset.yomi || ""):cell(r,({en:1,region:3,series:4,type:5})[order]??1);
      rows.sort((a,b)=>{
        if(order==="priority"){
          const score=r=>questPriority(cell(r,12));
          return questLevelOrder(score(a),score(b),true)||questLevelOrder(number(cell(a,0)),number(cell(b,0)))||collator.compare(cell(a,1),cell(b,1));
        }
        if(order==="level"||order==="level-desc"){
          const x=number(cell(a,0)),y=number(cell(b,0));
          if(x===null||y===null) return x===y?collator.compare(cell(a,1),cell(b,1)):x===null?1:-1;
          return (order==="level-desc"?y-x:x-y)||collator.compare(cell(a,1),cell(b,1));
        }
        return WikiSearch.compareText(textKey(a),textKey(b))||collator.compare(cell(a,1),cell(b,1));
      });
      let visible=0;
      rows.forEach(r=>{
        const lv=number(cell(r,0));
        const ok=!invalid&&(!needle||WikiSearch.matchRow(r,[1,2],needle))
          &&(lo===null||(lv!==null&&lv>=lo))&&(hi===null||(lv!==null&&lv<=hi))
          &&WikiSearch.matchFacets(r,filters,cell);
        r.hidden=!ok;if(ok)visible++;body.append(r);
      });
      count.textContent=invalid?"必要レベルの範囲を確認してください。":WikiSearch.countText(visible,rows.length,"クエスト情報は登録準備中です。");
    }
    controls.addEventListener("input",refresh);
    controls.addEventListener("change",refresh);
    reset.addEventListener("click",()=>{query.value="";min.value="";max.value="";filters.forEach(([,s])=>s.value="");sort.value="level";refresh();});
    refresh();
  });
}
if(typeof module==="object"&&module.exports)module.exports={questPriority,questLevelOrder};
if(typeof document!=="undefined"){
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initQuestCatalogue);
 else initQuestCatalogue();
}
