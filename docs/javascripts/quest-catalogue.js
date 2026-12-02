/* Quest catalogue: filters and sorting for registered, verified entries. */
function initQuestCatalogue() {
  const norm = s => String(s || "").normalize("NFKC").toLocaleLowerCase("ja").trim();
  const tags = s => String(s || "").split("、").map(v=>v.trim()).filter(Boolean);
  const collator = new Intl.Collator("ja",{numeric:true,sensitivity:"base"});
  const number = s => /^\d+$/.test(String(s).trim()) ? Number(s) : null;
  document.querySelectorAll(".quest-catalogue").forEach(root => {
    if (root.dataset.ready) return;
    const table = root.querySelector("table"), body = table?.tBodies[0];
    if (!body) return;
    root.dataset.ready="1";
    const rows = Array.from(body.rows);
    const cell = (r,i) => r.cells[i]?.textContent.trim() || "";
    rows.forEach(r=>{const priority=cell(r,12);if(/^★★★★[★☆]$/.test(priority)){const mark=document.createElement("span");mark.className="quest-important";mark.textContent="★ 重要";r.cells[1]?.append(" ",mark);}});
    const controls = document.createElement("div");
    controls.className="quest-controls";
    const add = (name,control) => {
      const label=document.createElement("label");
      const title=document.createElement("span");
      title.textContent=name;
      label.append(title,control);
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
      const order=sort.value;
      const textKey=r=>order==="ja"?(r.cells[2]?.dataset.yomi || cell(r,2)):cell(r,({en:1,region:3,series:4,type:5})[order]??1);
      rows.sort((a,b)=>{
        if(order==="priority"){
          const score=r=>(cell(r,12).match(/★/g)||[]).length;
          return score(b)-score(a)||(number(cell(a,0))??Infinity)-(number(cell(b,0))??Infinity)||collator.compare(cell(a,1),cell(b,1));
        }
        if(order==="level"||order==="level-desc"){
          const x=number(cell(a,0)),y=number(cell(b,0));
          if(x===null||y===null) return x===y?collator.compare(cell(a,1),cell(b,1)):x===null?1:-1;
          return (order==="level-desc"?y-x:x-y)||collator.compare(cell(a,1),cell(b,1));
        }
        return collator.compare(textKey(a),textKey(b))||collator.compare(cell(a,1),cell(b,1));
      });
      let visible=0;
      rows.forEach(r=>{
        const lv=number(cell(r,0));
        const ok=(!needle||norm(cell(r,1)+" "+cell(r,2)+" "+(r.cells[2]?.dataset.yomi||"")).includes(needle))
          &&(lo===null||(lv!==null&&lv>=lo))&&(hi===null||(lv!==null&&lv<=hi))
          &&filters.every(([i,s])=>!s.value||tags(cell(r,i)).includes(s.value));
        r.hidden=!ok;if(ok)visible++;body.append(r);
      });
      count.textContent=rows.length?visible+" / "+rows.length+" 件":"クエスト情報は登録準備中です。";
    }
    controls.addEventListener("input",refresh);
    controls.addEventListener("change",refresh);
    reset.addEventListener("click",()=>{query.value="";min.value="";max.value="";filters.forEach(([,s])=>s.value="");sort.value="level";refresh();});
    refresh();
  });
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",initQuestCatalogue);
else initQuestCatalogue();
