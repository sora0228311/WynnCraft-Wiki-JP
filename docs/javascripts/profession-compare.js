/* D-07: reference arithmetic from entered measurements, not game formulas. */
(function(root){
"use strict";
const C=typeof module==="object"&&module.exports?require("./calculation-core.js"):root.WikiCalc;
function metrics(v){
 if(!v||!C.nonnegative(v.active)||!C.nonnegative(v.extra))return null;
 const time=C.finite(v.active+v.extra);if(time===null||time<=0)return null;
 const per=x=>C.integer(x)?C.perHour(x,time):null;
 const net=C.integer(v.revenue)&&C.integer(v.cost)?C.safe(v.revenue-v.cost):null;
 return {time,actions:per(v.actions),items:per(v.items),xp:per(v.xp),cost:per(v.cost),revenue:per(v.revenue),net:net===null?null:C.perHour(net,time)};
}
function compare(a,b,context,confirmed){
 if(confirmed!==true||typeof context!=="string"||!context.trim()||!["gather","craft"].includes(a?.mode)||a.mode!==b?.mode||!["measured","estimated"].includes(a.basis)||a.basis!==b.basis)return null;
 const x=metrics(a),y=metrics(b);if(!x||!y)return null;
 return {a:x,b:y,difference:Object.fromEntries(Object.keys(x).filter(k=>k!=="time").map(k=>[k,x[k]===null||y[k]===null?null:C.finite(y[k]-x[k])]))};
}
const api={metrics,compare};if(typeof module==="object"&&module.exports){module.exports=api;return;}root.WikiProfessionCompare=Object.freeze(api);
function init(){
 const make=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
 document.querySelectorAll(".d07-profession-comparison").forEach(el=>{
  if(el.dataset.ready)return;el.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";el.append(panel);
  function field(parent,label,type){const l=make("label",label),i=make("input");i.type=type;i.setAttribute("aria-label",label);if(type==="number"){i.min="0";i.step="1";}l.append(i);parent.append(l);return i;}
  function select(parent,label,options){const l=make("label",label),s=make("select");s.setAttribute("aria-label",label);for(const [v,t] of options){const o=make("option",t);o.value=v;s.append(o);}l.append(s);parent.append(l);return s;}
  const conditions=field(panel,"共通測定条件","text"),check=field(panel,"同一条件・収入区分を確認","checkbox");
  const fields=[["active","行動時間（分）"],["extra","追加時間（分）"],["actions","行動回数"],["items","獲得個数"],["xp","生活スキルXP合計"],["revenue","収入合計（E）"],["cost","費用合計（E）"]];
  function section(name){const p=make("fieldset");p.className="crafted-fields";p.append(make("legend",name));el.append(p);const mode=select(p,name+" 対象",[["","未選択"],["gather","採集"],["craft","製作"]]),basis=select(p,name+" 根拠",[["","未選択"],["measured","実測"],["estimated","推定"]]);const inputs=Object.fromEntries(fields.map(([key,label])=>[key,field(p,name+" "+label,"number")]));inputs.active.step=inputs.extra.step="any";return ()=>({mode:mode.value,basis:basis.value,...Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,C.read(i)]))});}
  const a=section("A"),b=section("B"),out=make("p");out.setAttribute("role","status");el.append(out);
  function refresh(){const r=compare(a(),b(),conditions.value,check.checked);if(!r){out.textContent="比較未算出：共通条件・対象・根拠・測定時間を確認してください。";return;}const labels={actions:"行動回数差（回/時）",items:"獲得個数差（個/時）",xp:"XP差（XP/時）",cost:"費用差（E/時）",revenue:"収入差（E/時）",net:"純利益差（E/時）"};out.textContent="参考比較 B−A："+Object.entries(r.difference).map(([k,v])=>labels[k]+" "+C.format(v)).join("／");}
  el.addEventListener("input",refresh);el.addEventListener("change",refresh);refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
if(typeof document$!=="undefined"&&document$?.subscribe)document$.subscribe(init);
})(globalThis);
