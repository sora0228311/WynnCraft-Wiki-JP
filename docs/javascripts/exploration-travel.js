/* Travel estimates based on entered measured values; no game defaults. */
function explorationTravelEstimate(v){
 const nonneg=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0,integer=x=>Number.isSafeInteger(x)&&x>=0;
 const count=integer(v.count)&&v.count>0?v.count:null;
 const finite=x=>Number.isFinite(x)?x:null;
 const trip=v.mode==="measured"?(nonneg(v.measured)?v.measured:null):v.mode==="distance"&&nonneg(v.distance)&&nonneg(v.speed)&&v.speed>0&&nonneg(v.extra)?finite(v.distance/v.speed+v.extra):null;
 return {trip,totalSeconds:trip!==null&&count!==null?finite(trip*count):null,cost:count!==null&&integer(v.initial)&&integer(v.fee)&&integer(v.initial+v.fee*count)?v.initial+v.fee*count:null,items:count!==null&&integer(v.items)&&integer(v.items*count)?v.items*count:null};
}
function initExplorationTravel(){
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const fmt=n=>n===null?"未算出":n.toLocaleString("ja-JP",{maximumFractionDigits:2});
 document.querySelectorAll(".exploration-travel-calculator").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";const inputs={},labels={};
  const mode=make("select"),ml=make("label","所要時間の計算方式");[["measured","1回の実測時間"],["distance","実経路距離・平均速度"]].forEach(([v,t])=>{const o=make("option",t);o.value=v;mode.append(o);});ml.append(mode);panel.append(ml);
  const fields=[["count","利用回数",1,"1"],["measured","1回の実測所要時間（秒）",0,"any"],["distance","実経路距離（ブロック）",0,"any"],["speed","実測平均速度（ブロック/秒）",0,"any"],["extra","1回の追加時間（秒）",0,"any"],["initial","初期費用（E）",0,"1"],["fee","1回の利用費用（E）",0,"1"],["items","同一アイテムの1回消費個数",0,"1"]];
  fields.forEach(([k,t,min,step])=>{const l=make("label",t),e=make("input");e.type="number";e.min=String(min);e.step=step;e.placeholder="未入力";l.append(e);panel.append(l);inputs[k]=e;labels[k]=l;});
  const status=make("p");status.setAttribute("role","status");const out=make("div");root.append(panel,status,out);
  function refresh(){
   ["distance","speed","extra","measured"].forEach(k=>{const hidden=mode.value==="measured"?k!=="measured":k==="measured";labels[k].hidden=hidden;inputs[k].disabled=hidden;});
   const v=Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,e.value.trim()!==""&&e.checkValidity()?Number(e.value):null]));v.mode=mode.value;
   const r=explorationTravelEstimate(v);status.textContent="同一経路・条件の参考値です。ゲーム内の制限や移動速度補正は自動判定しません。";
   const table=make("table");[["1回の所要時間（秒）",r.trip],["合計所要時間（分）",r.totalSeconds===null?null:r.totalSeconds/60],["合計費用（E）",r.cost],["同一消費アイテムの合計個数",r.items]].forEach(([k,n])=>{const tr=make("tr"),th=make("th",k);th.scope="row";tr.append(th,make("td",fmt(n)));table.append(tr);});out.replaceChildren(table);
  }
  panel.addEventListener("input",refresh);mode.addEventListener("change",refresh);refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initExplorationTravel);else initExplorationTravel();
