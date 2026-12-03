/* C-03: one explicitly authored same-condition table; no guessed measurement basis. */
function initLevelingCharts(){
 document.querySelectorAll(".leveling-comparison").forEach(root=>{
  if(root.dataset.chartReady)return;root.dataset.chartReady="1";
  const rows=Array.from(root.querySelectorAll("tbody tr"));
  const groups=new Set(rows.map(r=>r.dataset.comparisonGroup).filter(Boolean));
  if(groups.size>1||(groups.size===1&&rows.some(r=>!r.dataset.comparisonGroup))){root.append(WikiCharts.note("棒グラフ：比較条件が混在しているため描画しません。"));return;}
  for(const [column,heading,unit] of [[2,"経験値効率","XP/h"],[3,"目標レベルまでの推定時間","分"]]){
   const data=rows.map(r=>({name:r.cells[1]?.textContent.trim(),kind:r.cells[4]?.textContent.trim(),value:WikiCharts.levelingValue(r.cells[column]?.textContent,r.cells[4]?.textContent.trim())})).filter(r=>WikiCompare.knownText(r.name));
   const valid=data.filter(r=>r.value!==null);
   if(!valid.length){root.append(WikiCharts.note(heading+"：確認済みの数値なし"));continue;}
   const chart=document.createElement("div");chart.className="leveling-chart";
   const title=document.createElement("p");title.className="leveling-chart-title";title.textContent=heading+"（"+unit+"、0基準）";chart.append(title);
   const max=valid.reduce((m,r)=>Math.max(m,r.value),0),ticks=document.createElement("p");ticks.className="wiki-chart-ticks";ticks.textContent="目盛り：0"+(max>0?" ～ "+WikiCharts.numberLabel(max):"")+" "+unit;chart.append(ticks);
   valid.forEach(r=>{
    const row=document.createElement("div");row.className="leveling-chart-row";
    const label=document.createElement("div");label.className="leveling-chart-label";label.textContent=r.name+"："+WikiCharts.numberLabel(r.value)+" "+unit+(column===3?"（推定／元データ："+r.kind+"）":"（"+r.kind+"）");
    const track=document.createElement("div");track.className="leveling-chart-track";track.setAttribute("aria-hidden","true");
    const bar=document.createElement("div");bar.className="leveling-chart-bar";bar.style.width=(max===0?0:r.value/max*100)+"%";track.append(bar);
    row.append(label,track);chart.append(row);
   });
   if(valid.length<data.length)chart.append(WikiCharts.note("未描画（未確認・不正値・計測区分未確認）："+data.filter(r=>r.value===null).map(r=>r.name).join("、")));
   root.append(chart);
  }
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initLevelingCharts);else initLevelingCharts();
