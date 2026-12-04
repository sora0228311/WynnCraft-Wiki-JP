/* D-09 input-based estimates only; no game formula or new persistence. */
(function(root){
"use strict";
const C=typeof module==="object"&&module.exports?require("./calculation-core.js"):root.WikiCalc;
function plan(v){
 if(!v)return null;
 const remaining=C.integer(v.current)&&C.integer(v.goal)?Math.max(0,v.goal-v.current):null;
 const donation=C.integer(v.personal)&&C.nonnegative(v.rate)&&v.rate<=100?C.finite(v.personal*(v.rate/100)):null;
 const retained=donation===null?null:C.finite(v.personal-donation);
 const hours=remaining===null?null:remaining===0?0:C.nonnegative(v.guildRate)&&v.guildRate>0?C.finite(remaining/v.guildRate):null;
 return {remaining,donation,retained,hours};
}
function metrics(v){
 if(!v||!C.nonnegative(v.minutes)||v.minutes<=0)return null;
 const per=x=>C.integer(x)?C.perHour(x,v.minutes):null;
 const net=C.integer(v.revenue)&&C.integer(v.cost)?C.safe(v.revenue-v.cost):null;
 return {guildXP:per(v.guildXP),personalXP:per(v.personalXP),resource:per(v.resource),revenue:per(v.revenue),cost:per(v.cost),net:net===null?null:C.perHour(net,v.minutes)};
}
function compare(a,b,context,confirmed){
 if(confirmed!==true||!context||typeof context.conditions!=="string"||!context.conditions.trim()||typeof context.resource!=="string"||!context.resource.trim()||!["measured","estimated"].includes(a?.basis)||a.basis!==b?.basis)return null;
 const x=metrics(a),y=metrics(b);if(!x||!y)return null;
 return {a:x,b:y,difference:Object.fromEntries(Object.keys(x).map(k=>[k,x[k]===null||y[k]===null?null:C.finite(y[k]-x[k])]))};
}
const api={plan,metrics,compare};if(typeof module==="object"&&module.exports){module.exports=api;return;}root.WikiGuildCalculations=Object.freeze(api);
function init(){
 const make=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
 function field(parent,label,type="number",step="1"){const l=make("label",label),i=make("input");i.type=type;i.setAttribute("aria-label",label);if(type==="number"){i.min="0";i.step=step;}l.append(i);parent.append(l);return i;}
 function output(el){const o=make("p");o.setAttribute("role","status");el.append(o);return o;}
 document.querySelectorAll(".d09-guild-plan").forEach(el=>{
  if(el.dataset.ready)return;el.dataset.ready="1";const panel=make("div");panel.className="crafted-fields";el.append(panel);
  const inputs=Object.fromEntries([["personal","配分前の個人XP"],["rate","仮定の寄付率（%）","any"],["current","現在の累計ギルドXP"],["goal","目標の累計ギルドXP"],["guildRate","入力したギルドXP/時","any"]].map(([k,l,s])=>[k,field(panel,l,"number",s||"1")]));inputs.rate.max="100";
  const out=output(el);
  function refresh(){const r=plan(Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,C.read(i)])));out.textContent="参考値：寄付相当XP "+C.format(r.donation)+"／個人残存相当XP "+C.format(r.retained)+"／残り必要ギルドXP "+C.format(r.remaining)+"／目標までの時間（h） "+C.format(r.hours);}
  el.addEventListener("input",refresh);refresh();
 });
 document.querySelectorAll(".d09-guild-comparison").forEach(el=>{
  if(el.dataset.ready)return;el.dataset.ready="1";const panel=make("div");panel.className="crafted-fields";el.append(panel);
  const conditions=field(panel,"共通測定条件","text"),resource=field(panel,"共通資源名・単位","text"),check=field(panel,"同一条件・受取先を確認","checkbox");
  const fields=[["minutes","全測定時間（分）","any"],["guildXP","ギルドXP合計"],["personalXP","個人Combat XP合計"],["resource","共通資源獲得数"],["revenue","個人実収入（E）"],["cost","個人費用合計（E）"]];
  function section(name){const p=make("fieldset");p.className="crafted-fields";p.append(make("legend",name));el.append(p);const l=make("label",name+" 根拠"),s=make("select");s.setAttribute("aria-label",name+" 根拠");for(const [v,t] of [["","未選択"],["measured","実測"],["estimated","推定"]]){const o=make("option",t);o.value=v;s.append(o);}l.append(s);p.append(l);const inputs=Object.fromEntries(fields.map(([k,label,step])=>[k,field(p,name+" "+label,"number",step||"1")]));return ()=>({basis:s.value,...Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,C.read(i)]))});}
  const a=section("A"),b=section("B"),out=output(el);
  function refresh(){const r=compare(a(),b(),{conditions:conditions.value,resource:resource.value},check.checked);if(!r){out.textContent="比較未算出：共通条件・資源名と単位・根拠・測定時間を確認してください。";return;}const labels={guildXP:"ギルドXP差（XP/時）",personalXP:"個人Combat XP差（XP/時）",resource:"資源獲得数差（指定単位/時）",revenue:"個人実収入差（E/時）",cost:"個人費用差（E/時）",net:"個人純利益差（E/時）"};out.textContent="参考比較 B−A："+Object.entries(r.difference).map(([k,v])=>labels[k]+" "+C.format(v)).join("／");}
  el.addEventListener("input",refresh);el.addEventListener("change",refresh);refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
if(typeof document$!=="undefined"&&document$?.subscribe)document$.subscribe(init);
})(globalThis);
