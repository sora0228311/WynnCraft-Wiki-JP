/* C-03: preserve the table; never turn an unrated axis into zero. */
function initBuildRadars(){
 const axes=["火力","耐久力","継戦能力","マナ効率","移動速度","回復・支援能力"];
 document.querySelectorAll(".build-radar").forEach(root=>{
  if(root.dataset.chartReady)return;root.dataset.chartReady="1";
  const rows=Array.from(root.querySelectorAll("tbody tr")).map(r=>[r.cells[0]?.textContent.trim(),r.cells[1]?.textContent.trim()]);
  const values=WikiCharts.tableVector(axes,rows);
  const frame=WikiCharts.radar(axes,values?[{name:"基本性能",values}]:[]);
  frame.querySelector("svg")?.classList.add("build-radar-chart");root.prepend(frame);
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initBuildRadars);else initBuildRadars();
