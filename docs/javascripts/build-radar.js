/* Render basic-performance radar charts from the rating table. */
function initBuildRadars() {
  const ns = "http://www.w3.org/2000/svg";
  const names = ["火力","耐久力","継戦能力","マナ効率","移動速度","回復・支援能力"];
  document.querySelectorAll(".build-radar").forEach(root => {
    if (root.querySelector("svg.build-radar-chart")) return;
    const rows = Array.from(root.querySelectorAll("tbody tr"));
    const scores = names.map(name => {
      const row = rows.find(r => r.cells[0]?.textContent.trim() === name);
      const match = row?.cells[1]?.textContent.trim().match(/^★([1-5])$/);
      return match ? Number(match[1]) : null;
    });
    if (scores.some(v => v === null)) return;
    const make = (tag,attrs,parent) => {
      const e = document.createElementNS(ns,tag);
      Object.entries(attrs).forEach(([k,v]) => e.setAttribute(k,String(v)));
      parent.appendChild(e);
      return e;
    };
    const svg = document.createElementNS(ns,"svg");
    svg.setAttribute("class","build-radar-chart");
    svg.setAttribute("viewBox","0 0 380 290");
    svg.setAttribute("role","img");
    svg.setAttribute("aria-label",names.map((n,i)=>n+" "+scores[i]+"/5").join("、"));
    const pos = (i,r) => [190+r*Math.cos(i*Math.PI/3-Math.PI/2),140+r*Math.sin(i*Math.PI/3-Math.PI/2)];
    const polygon = vals => vals.map((v,i)=>pos(i,18*v).join(",")).join(" ");
    for (let n=1;n<=5;n++) make("polygon",{points:polygon(Array(6).fill(n)),fill:"none",stroke:"currentColor","stroke-opacity":.25},svg);
    names.forEach((name,i)=>{
      const [x,y]=pos(i,90);
      make("line",{x1:190,y1:140,x2:x,y2:y,stroke:"currentColor","stroke-opacity":.25},svg);
      const [tx,ty]=pos(i,125);
      const label=make("text",{x:tx,y:ty+4,"text-anchor":"middle","font-size":12,fill:"currentColor"},svg);
      label.textContent=name;
    });
    make("polygon",{points:polygon(scores),fill:"#319568","fill-opacity":.22,stroke:"#319568","stroke-width":2.5},svg);
    scores.forEach((v,i)=>{const [cx,cy]=pos(i,18*v);make("circle",{cx,cy,r:3,fill:"#319568"},svg);});
    root.prepend(svg);
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",initBuildRadars);
else initBuildRadars();
