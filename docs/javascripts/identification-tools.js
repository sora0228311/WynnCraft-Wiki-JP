/* Range-based Wiki roll estimates; not an exact Wynntils implementation. */
function wikiRollPercent(worst,best,value){
  if(![worst,best,value].every(Number.isFinite))return null;
  if(value<Math.min(worst,best)||value>Math.max(worst,best))return null;
  if(best===worst)return null;
  const span=best-worst,offset=value-worst;
  if(!Number.isFinite(span)||!Number.isFinite(offset))return null;
  const percent=offset/span*100;
  return Number.isFinite(percent)?percent:null;
}
function initIdentificationTools(){
  document.querySelectorAll(".id-stat-catalogue").forEach(root=>{
    if(root.dataset.ready)return;
    const rows=Array.from(root.querySelectorAll("tbody tr"));
    const query=document.createElement("input");query.type="search";query.placeholder="英語名・日本語名";query.setAttribute("aria-label","ステータス検索");
    const filter=document.createElement("select");filter.setAttribute("aria-label","ステータスの種類");
    const option=(v,t)=>{const o=document.createElement("option");o.value=v;o.textContent=t;filter.append(o);};
    option("","すべての種類");[...new Set(rows.map(r=>r.cells[2]?.textContent.trim()).filter(Boolean))].sort().forEach(v=>option(v,v));
    const controls=document.createElement("div");controls.className="id-controls";controls.append(query,filter);const reset=document.createElement("button");reset.type="button";reset.className="md-button";reset.textContent="絞り込みを解除";controls.append(reset);
    const count=document.createElement("p");count.setAttribute("role","status");root.prepend(controls,count);root.dataset.ready="1";
    const norm=WikiSearch.normalize;
    const refresh=()=>{let n=0;rows.forEach(r=>{const name=[r.cells[0]?.textContent||"",r.cells[1]?.textContent||""].join(" ");r.hidden=!(WikiSearch.matchRow(r,[0,1],query.value)&&(!filter.value||r.cells[2]?.textContent.trim()===filter.value));if(!r.hidden)n++;});count.textContent=WikiSearch.countText(n,rows.length,"ステータス情報は登録準備中です。");};
    query.addEventListener("input",refresh);filter.addEventListener("change",refresh);reset.addEventListener("click",()=>{query.value=filter.value="";refresh();});refresh();
  });
  document.querySelectorAll(".id-roll-calculator").forEach(root=>{
    if(root.dataset.ready)return;root.dataset.ready="1";
    const list=document.createElement("div"),summary=document.createElement("p");summary.setAttribute("role","status");
    const add=document.createElement("button");add.type="button";add.className="md-button";add.textContent="ステータスを追加";
    root.append(list,add,summary);
    const rows=[];
    function read(el){return el.value.trim()===""?NaN:Number(el.value);}
    function refresh(){
      let invalid=false,values=[];
      rows.forEach(r=>{
        const a=read(r.inputs[0]),b=read(r.inputs[1]),v=read(r.inputs[2]);
        const p=wikiRollPercent(a,b,v);
        if(![a,b,v].every(Number.isFinite)){r.result.textContent="未入力";invalid=true;}
        else if(v<Math.min(a,b)||v>Math.max(a,b)){r.result.textContent="範囲外";invalid=true;}
        else if(a===b){r.result.textContent="固定値（集計対象外）";}
        else if(p!==null){r.result.textContent=p.toFixed(1)+"%";values.push(p);}
        else{invalid=true;r.result.textContent="計算不可";}
        r.meter.hidden=p===null;r.meter.value=p??0;
      });
      summary.textContent=invalid?"総合鑑定率（参考値）：すべての行を確認してください。":values.length?"総合鑑定率（参考値）： "+(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1)+"%（"+values.length+"項目）":"総合鑑定率（参考値）：集計対象なし";
    }
    function addRow(){
      const row=document.createElement("div");row.className="id-roll-row";
      const name=document.createElement("input");name.placeholder="ステータス名（任意）";name.setAttribute("aria-label","ステータス名");
      row.append(name);
      const inputs=["最低品質の値","最高品質の値","実際の鑑定値"].map(label=>{
        const wrap=document.createElement("label");wrap.textContent=label;
        const el=document.createElement("input");el.type="number";el.step="any";wrap.append(el);row.append(wrap);el.addEventListener("input",refresh);return el;
      });
      const result=document.createElement("span"),meter=document.createElement("progress");meter.max=100;meter.setAttribute("aria-label","個別鑑定率（参考値）");
      const remove=document.createElement("button");remove.type="button";remove.textContent="削除";remove.className="md-button";
      const r={row,inputs,result,meter};rows.push(r);row.append(result,meter,remove);list.append(row);
      remove.addEventListener("click",()=>{rows.splice(rows.indexOf(r),1);row.remove();refresh();});refresh();
    }
    add.addEventListener("click",addRow);addRow();
  });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initIdentificationTools);else initIdentificationTools();
