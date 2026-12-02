/* Draw comparison bars from verified, explicitly marked tables. */
function initLevelingCharts() {
  document.querySelectorAll(".leveling-comparison").forEach(root => {
    if (root.querySelector(".leveling-chart")) return;
    const rows = Array.from(root.querySelectorAll("tbody tr"));
    const parse = raw => {
      const value = (raw || "").trim().replace(/,/g,"");
      return /^\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value)) ? Number(value) : null;
    };
    for (const [column,heading,unit] of [[2,"経験値効率","XP/h"],[3,"目標レベルまでの推定時間","分"]]) {
      const data = rows.map(r=>({name:r.cells[1]?.textContent.trim(),value:parse(r.cells[column]?.textContent),kind:r.cells[4]?.textContent.trim()})).filter(r=>r.name && r.value!==null);
      if (!data.length) continue;
      const max = Math.max(1,...data.map(r=>r.value));
      const chart = document.createElement("div");
      chart.className="leveling-chart";
      const title = document.createElement("p");
      title.className="leveling-chart-title";
      title.textContent=heading+"（"+unit+"）";
      chart.appendChild(title);
      data.forEach(r=>{
        const row=document.createElement("div");
        row.className="leveling-chart-row";
        const label=document.createElement("div");
        label.className="leveling-chart-label";
        label.textContent=r.name+"："+r.value.toLocaleString("ja-JP")+" "+unit+(column===3?"（推定）":r.kind?"（"+r.kind+"）":"");
        const track=document.createElement("div");
        track.className="leveling-chart-track";
        track.setAttribute("aria-hidden","true");
        const bar=document.createElement("div");
        bar.className="leveling-chart-bar";
        bar.style.width=(r.value/max*100)+"%";
        track.appendChild(bar);
        row.append(label,track);
        chart.appendChild(row);
      });
      root.appendChild(chart);
    }
  });
}
if (document.readyState==="loading") document.addEventListener("DOMContentLoaded",initLevelingCharts);
else initLevelingCharts();
