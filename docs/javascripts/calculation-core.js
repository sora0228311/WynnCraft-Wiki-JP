/* C-04: shared numeric input and reference arithmetic, not game formulas. */
(function(root){
"use strict";
const finite=n=>typeof n==="number"&&Number.isFinite(n)?n:null;
const nonnegative=n=>finite(n)!==null&&n>=0;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const safe=n=>Number.isSafeInteger(n)?n:null;
function parse(raw,{int=false,min=-Infinity,max=Infinity}={}){
 if(typeof raw!=="string")return null;
 const s=raw.trim();
 if(!/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s))return null;
 const n=Number(s);
 if(!Number.isFinite(n)||(int&&!Number.isSafeInteger(n))||n<min||n>max)return null;
 if(n===0&&/[1-9]/.test(s.split(/[eE]/)[0]))return null;
 // Reject integer-field text that rounded to an integer, e.g. 1.0000000000000001.
 if(int){
  const [m,ex="0"]=s.toLowerCase().split("e"),[whole,frac=""]=m.replace("-","").split(".");
  const digits=(whole+frac).replace(/^0+/,""),shift=Number(ex)-frac.length;
  if(digits&&(shift<0&&(-shift>digits.length||!/^0+$/.test(digits.slice(shift)))))return null;
  if(digits&&(!Number.isFinite(shift)||shift>16))return null;
 }
 return n===0?0:n;
}
function read(el,{int=el?.step==="1"}={}){
 if(!el||el.disabled||typeof el.checkValidity!=="function"||!el.checkValidity())return null;
 const min=el.min===""||el.min==null?-Infinity:Number(el.min),max=el.max===""||el.max==null?Infinity:Number(el.max);
 return parse(el.value,{int,min,max});
}
function digits(raw){return typeof raw==="string"&&/^\d+$/.test(raw.trim())?parse(raw,{int:true,min:0}):null;}
function format(n,places=2){
 if(finite(n)===null)return "未算出";
 if(n!==0&&Math.abs(n)<Math.pow(10,-places)/2)return n.toExponential(Math.min(places,6));
 if(Math.abs(n)>Number.MAX_SAFE_INTEGER)return n.toExponential(Math.min(places,6));
 return n.toLocaleString("ja-JP",{maximumFractionDigits:places});
}
function divide(a,b){return finite(a)===null||finite(b)===null||b===0?null:finite(a/b);}
function perHour(x,minutes){return finite(x)===null||!nonnegative(minutes)||minutes===0?null:finite(x*60/minutes);}
function powderPlan(quantity,stages){
 if(!integer(quantity)||quantity<1||!Array.isArray(stages))return null;
 let count=quantity,cost=0;
 for(let i=stages.length-1;i>=0;i--){
  const {ratio,fee}=stages[i];
  if(!integer(ratio)||ratio<1||!integer(fee))return null;
  cost=safe(cost+count*fee);count=safe(count*ratio);
  if(count===null||cost===null)return null;
 }
 return {count,cost};
}
function currencyPlan(quantity,unit){
 if(!integer(quantity)||![1,64,4096].includes(unit))return null;
 const e=safe(quantity*unit);if(e===null)return null;
 return {e,le:Math.floor(e/4096),eb:Math.floor(e%4096/64),remainder:e%64};
}
function craftedPlan(count,fee,rows){
 if(!integer(count)||count<1||!Array.isArray(rows)||!rows.length)return null;
 let overflow=false,total=integer(fee)?safe(count*fee):null,missing=!integer(fee);
 if(integer(fee)&&total===null)overflow=true;
 const details=rows.map(({need,price})=>{
  const valid=integer(need)&&need>0,quantity=valid?safe(count*need):null;
  if(valid&&quantity===null)overflow=true;
  if(!valid||!integer(price))missing=true;
  if(quantity===null||!integer(price)){total=null;return {quantity,overflow:valid&&quantity===null};}
  const part=safe(quantity*price);if(part===null){overflow=true;total=null;}
  else if(total!==null){total=safe(total+part);if(total===null)overflow=true;}
  return {quantity,overflow:valid&&quantity===null};
 });
 return {details,total:overflow||missing?null:total,overflow,missing};
}
const api={finite,nonnegative,integer,safe,parse,read,digits,format,divide,perHour,powderPlan,currencyPlan,craftedPlan};
if(typeof module==="object"&&module.exports)module.exports=api;else root.WikiCalc=Object.freeze(api);
})(typeof globalThis!=="undefined"?globalThis:this);
