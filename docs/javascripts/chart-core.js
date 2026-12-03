/* C-03: chart geometry and strict numeric/rating contracts. */
(function(root){
"use strict";
const C=typeof module==="object"&&module.exports?require("./comparison-core.js"):root.WikiCompare;
const finite=C.finite;
function ratingVector(axes,get){
 if(!Array.isArray(axes)||axes.length!==6||new Set(axes).size!==6)return null;
 const values=axes.map(a=>C.score(get(a)));
 return values.every(v=>v!==null)?values:null;
}
function tableVector(axes,rows){
 return ratingVector(axes,a=>{const matches=rows.filter(r=>r[0]===a);if(matches.length!==1)return null;const m=String(matches[0][1]??"").trim().match(/^★([1-5])$/);return m?Number(m[1]):null;});
}
function parseNonnegative(raw){
 if(typeof raw!=="string")return null;
 const s=raw.trim();
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s))return null;
 const n=Number(s.replace(/,/g,""));return Number.isFinite(n)?n:null;
}
function levelingValue(raw,kind){
 return ["実測","推定"].includes(kind)?parseNonnegative(raw):null;
}
function signedScale(values){
 const vs=values.map(finite).filter(v=>v!==null);
 if(!vs.length)return null;
 const low=vs.reduce((a,b)=>Math.min(a,b),0),high=vs.reduce((a,b)=>Math.max(a,b),0),m=Math.max(Math.abs(low),Math.abs(high));
 if(m===0)return {low,high,zero:.5,position:v=>finite(v)===0?.5:null,ticks:[{value:0,position:.5}]};
 // Scale before subtracting, avoiding overflow for [-MAX_VALUE, +MAX_VALUE].
 const a=low/m,b=high/m,span=b-a;
 const position=v=>finite(v)===null||v<low||v>high?null:Math.max(0,Math.min(1,(v/m-a)/span));
 const ticks=[...new Set([low,0,high])].map(value=>({value,position:position(value)}));
 return {low,high,zero:position(0),position,ticks};
}
function numberLabel(n){
 if(finite(n)===null)return "未確認";
 if(n!==0&&(Math.abs(n)>=1e9||Math.abs(n)<1e-6))return n.toExponential(3);
 return n.toLocaleString("ja-JP",{maximumFractionDigits:6});
}
const ns="http://www.w3.org/2000/svg";
function el(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
function svgEl(tag,attrs,text){const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(text!==undefined)e.textContent=text;return e;}
const seriesStyle=i=>({stroke:"var(--wiki-chart-series-"+(i+1)+")",dash:["none","8 3","2 3","9 3 2 3"][i]??"none"});
function note(text){const p=el("p",text);p.className="wiki-chart-note";return p;}
function radar(axes,series,excluded=[],direction="高いほど評価が高い"){
 const wrap=el("div");wrap.className="wiki-chart-frame";
 if(!series.length){wrap.append(note("レーダー：6軸すべての評価が揃っていないため描画しません。"));return wrap;}
 const title=el("p","レーダーチャート（★1～5）／"+direction);title.className="wiki-chart-title";wrap.append(title);
 const svg=svgEl("svg",{class:"wiki-radar-chart",viewBox:"0 0 320 290",role:"img","aria-label":series.map(s=>s.name+"："+axes.map((a,i)=>a+" "+s.values[i]+"/5").join("、")).join("；")});
 const xy=(i,v)=>[160+Math.cos(-Math.PI/2+i*Math.PI/3)*105*v/5,145+Math.sin(-Math.PI/2+i*Math.PI/3)*105*v/5];
 const polygon=values=>values.map((v,i)=>xy(i,v).join(",")).join(" ");
 for(let i=1;i<=5;i++){svg.append(svgEl("polygon",{class:"wiki-chart-grid",points:polygon(Array(6).fill(i)),fill:"none",stroke:"currentColor","stroke-opacity":.36}));}
 axes.forEach((a,i)=>{const [x,y]=xy(i,5),[tx,ty]=xy(i,5.8);svg.append(svgEl("line",{x1:160,y1:145,x2:x,y2:y,stroke:"currentColor","stroke-opacity":.32}));svg.append(svgEl("text",{x:tx,y:ty+4,fill:"currentColor","font-size":13,"text-anchor":"middle",class:"wiki-chart-axis"},String(i+1)));});
 for(let i=1;i<=5;i++){const [,y]=xy(0,i);svg.append(svgEl("text",{x:167,y:y+10,fill:"currentColor","font-size":10,class:"wiki-chart-tick"},String(i)));}
 series.forEach((s,i)=>{const style=seriesStyle(s.index??i);svg.append(svgEl("polygon",{class:"wiki-chart-series",points:polygon(s.values),fill:"none",stroke:style.stroke,"stroke-width":2.5,"stroke-dasharray":style.dash}));s.values.forEach((v,j)=>{const [cx,cy]=xy(j,v);svg.append(svgEl("circle",{cx,cy,r:2.5,fill:style.stroke}));});});
 wrap.append(svg);
 const keys=el("ol");keys.className="wiki-chart-axis-list";axes.forEach(a=>keys.append(el("li",a)));wrap.append(keys);
 const legend=el("div");legend.className="wiki-chart-legend";
 series.forEach((s,i)=>{const line=el("p"),sw=el("span",["━━","┄┄","····","━·━"][s.index??i]??"━━");sw.className="wiki-chart-swatch";sw.style.color=seriesStyle(s.index??i).stroke;line.append(sw,document.createTextNode(" "+s.name+"："+s.values.map(v=>"★"+v).join("／")));legend.append(line);});
 wrap.append(legend);if(excluded.length)wrap.append(note("未描画（6軸未評価・欠落・不正値）："+excluded.join("、")));return wrap;
}
function bars(key,unit,rows){
 const wrap=el("div");wrap.className="wiki-chart-frame";
 const scale=signedScale(rows.map(r=>r.value));
 if(!scale||!unit){wrap.append(note("棒グラフ：比較可能な同一単位の数値なし"));return wrap;}
 wrap.append(el("p",key+"／"+unit+"（0基準）"));
 const H=rows.length*30+35,svg=svgEl("svg",{class:"wiki-signed-bars",viewBox:"0 0 360 "+H,role:"img","aria-label":key+"（"+unit+"）："+rows.map(r=>r.name+" "+numberLabel(r.value)).join("、")});
 const x=p=>34+p*290,zero=x(scale.zero);
 scale.ticks.forEach(t=>svg.append(svgEl("line",{x1:x(t.position),y1:4,x2:x(t.position),y2:rows.length*30+5,stroke:"currentColor","stroke-opacity":t.value===0?.65:.25})));
 rows.forEach((r,i)=>{const y=i*30+8,style=seriesStyle(i);svg.append(svgEl("text",{x:8,y:y+13,fill:"currentColor","font-size":12},String(i+1)));const p=scale.position(r.value);
  if(p===null){svg.append(svgEl("text",{x:42,y:y+13,fill:"currentColor","font-size":11,class:"wiki-bar-missing"},"未確認・比較対象外"));return;}
  const end=x(p);
  if(r.value===0)svg.append(svgEl("circle",{class:"wiki-bar-zero",cx:zero,cy:y+8,r:4,fill:style.stroke}));
  else svg.append(svgEl("rect",{class:"wiki-bar-value",x:Math.min(end,zero),y,width:Math.abs(end-zero),height:16,fill:style.stroke}));
 });
 wrap.append(svg);
 const ticks=el("p","目盛り："+scale.ticks.map(t=>numberLabel(t.value)+" "+unit).join(" ／ "));ticks.className="wiki-chart-ticks";wrap.append(ticks);
 const list=el("ol");list.className="wiki-chart-legend";rows.forEach(r=>list.append(el("li",r.name+"： "+(r.value===null?"未確認・比較対象外":numberLabel(r.value)+" "+unit))));wrap.append(list);
 return wrap;
}
const api={ratingVector,tableVector,parseNonnegative,levelingValue,signedScale,numberLabel,radar,bars,note};
if(typeof module==="object"&&module.exports)module.exports=api;else root.WikiCharts=Object.freeze(api);
})(typeof globalThis!=="undefined"?globalThis:this);
