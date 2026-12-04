/* D-06: conservative attendance filtering and comparable input-based rates. */
(function(root){
"use strict";
const C=typeof module==="object"&&module.exports?require("./calculation-core.js"):root.WikiCalc;
function partyMatches(p,min,max,unlimited){
 if(p===null)return true;
 if(!C.integer(p)||p<1||!C.integer(min)||min<1||p<min)return false;
 if(max===null)return unlimited===true;
 return C.integer(max)&&max>=min&&unlimited!==true&&p<=max;
}
function metrics(v){
 if(!v||!C.integer(v.attempts)||v.attempts<1||!C.integer(v.successes)||v.successes>v.attempts||!C.nonnegative(v.minutes)||v.minutes<=0)return null;
 const cost=[v.entry,v.consumables,v.other].every(C.integer)?C.safe(v.entry+v.consumables+v.other):null;
 const net=cost!==null&&C.integer(v.revenue)?C.safe(v.revenue-cost):null;
 return {successRate:C.finite(v.successes/v.attempts*100),clears:C.perHour(v.successes,v.minutes),xp:C.integer(v.xp)?C.perHour(v.xp,v.minutes):null,net:net===null?null:C.perHour(net,v.minutes)};
}
function compare(a,b,context,confirmed){
 if(confirmed!==true||!context||typeof context.conditions!=="string"||!context.conditions.trim()||!["measured","estimated"].includes(a?.basis)||a.basis!==b?.basis)return null;
 const x=metrics(a),y=metrics(b);if(!x||!y)return null;
 return {a:x,b:y,difference:Object.fromEntries(Object.keys(x).map(k=>[k,x[k]===null||y[k]===null?null:C.finite(y[k]-x[k])]))};
}
const api={partyMatches,metrics,compare};if(typeof module==="object"&&module.exports){module.exports=api;return;}root.WikiEndgame=Object.freeze(api);
function init(){
 const make=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
 document.querySelectorAll(".d06-run-comparison").forEach(el=>{
  if(el.dataset.ready)return;el.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";el.append(panel);
  function field(parent,label,type,min=0){const l=make("label",label),i=make("input");i.type=type;i.setAttribute("aria-label",label);if(type==="number"){i.min=String(min);i.step="1";}l.append(i);parent.append(l);return i;}
  const conditions=field(panel,"共通測定条件","text");
  const check=field(panel,"同条件・通常報酬のみと確認","checkbox");
  const fields=[["attempts","試行数",1],["successes","成功数",0],["minutes","全試行時間（分）",0],["xp","通常報酬の個人Combat XP",0],["revenue","実収入（E）",0],["entry","入場費（E）",0],["consumables","消耗品費（E）",0],["other","その他費用（E）",0]];
  function section(name){const p=make("fieldset");p.className="crafted-fields";p.append(make("legend",name));el.append(p);const b=make("select");b.setAttribute("aria-label",name+" 根拠");for(const [v,t] of [["","未選択"],["measured","実測"],["estimated","推定"]]){const o=make("option",t);o.value=v;b.append(o);}p.append(b);const inputs=Object.fromEntries(fields.map(([key,label,min])=>[key,field(p,name+" "+label,"number",min)]));inputs.minutes.step="any";return ()=>({basis:b.value,...Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,C.read(i)]))});}
  const a=section("A"),b=section("B"),out=make("p");out.setAttribute("role","status");el.append(out);
  function refresh(){const r=compare(a(),b(),{conditions:conditions.value},check.checked);if(!r){out.textContent="比較未算出：共通条件・根拠・全試行数・成功数・時間を確認してください。";return;}const labels={successRate:"成功率差（ポイント）",clears:"成功周回差（回/時）",xp:"個人Combat XP差（XP/時）",net:"純利益差（E/時）"};out.textContent="参考比較 B−A："+Object.entries(r.difference).map(([k,v])=>labels[k]+" "+C.format(v)).join("／");}
  el.addEventListener("input",refresh);el.addEventListener("change",refresh);refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
if(typeof document$!=="undefined"&&document$?.subscribe)document$.subscribe(init);
})(globalThis);
