/* D-05: explicit user-supplied Emerald amounts; never a game formula. */
(function(root){
"use strict";
const C=typeof module==="object"&&module.exports?require("./calculation-core.js"):root.WikiCalc;
function sumFees(fees){
 if(!Array.isArray(fees)||!fees.length||fees.length>100||fees.some(n=>!C.integer(n)))return null;
 let total=0;for(const n of fees){total=C.safe(total+n);if(total===null)return null;}return total;
}
function tradePlan(quantity,buy,sell,fee,other){
 if(![quantity,buy,sell,fee,other].every(C.integer)||quantity===0)return null;
 const purchase=C.safe(quantity*buy),gross=C.safe(quantity*sell);
 if(purchase===null||gross===null)return null;
 const total=C.safe(purchase+fee+other);if(total===null)return null;
 const net=C.safe(gross-total);if(net===null)return null;
 return {purchase,gross,total,net};
}
if(typeof module==="object"&&module.exports){module.exports={sumFees,tradePlan};return;}
function init(){
 const make=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
 function field(parent,label,min=0){const l=make("label",label),e=make("input");e.type="number";e.min=String(min);e.step="1";e.placeholder="未入力";l.append(e);parent.append(l);return e;}
 function status(parent){const e=make("p");e.setAttribute("role","status");e.setAttribute("aria-live","polite");parent.append(e);return e;}
 function button(parent,label,fn){const b=make("button",label);b.type="button";b.className="md-button";b.addEventListener("click",fn);parent.append(b);return b;}
 document.querySelectorAll(".d05-reroll-calculator").forEach(el=>{
  if(el.dataset.ready)return;el.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";el.append(panel);const out=status(el);let inputs=[];
  function refresh(){const n=sumFees(inputs.map(e=>C.read(e)));out.textContent=n===null?"未算出：全費用を有効な整数で入力してください。":"参考合計："+C.format(n,0)+" E";}
  function add(){if(inputs.length>=100)return;inputs.push(field(panel,"第"+(inputs.length+1)+"回の再鑑定費用（E）"));refresh();}
  button(el,"再鑑定回を追加",add);button(el,"最後の回を削除",()=>{if(inputs.length>1){inputs.pop().parentElement.remove();refresh();}});
  panel.addEventListener("input",refresh);add();
 });
 document.querySelectorAll(".d05-trade-calculator").forEach(el=>{
  if(el.dataset.ready)return;el.dataset.ready="1";const panel=make("div");panel.className="crafted-fields";el.append(panel);
  const inputs=[field(panel,"売却個数",1),field(panel,"購入単価（E）"),field(panel,"売却単価（E）"),field(panel,"手数料合計（E）"),field(panel,"追加費用合計（E）")],out=status(el);
  function refresh(){const v=tradePlan(...inputs.map(e=>C.read(e)));out.textContent=v===null?"未算出：全項目を有効な整数で入力してください。": "参考購入額："+C.format(v.purchase,0)+" E／参考売却額："+C.format(v.gross,0)+" E／費用合計："+C.format(v.total,0)+" E／参考純利益："+C.format(v.net,0)+" E";}
  panel.addEventListener("input",refresh);refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
if(typeof document$!=="undefined"&&document$?.subscribe)document$.subscribe(init);
})(globalThis);
