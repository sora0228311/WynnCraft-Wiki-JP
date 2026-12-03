/* C-07: copy editor-confirmed text only; never execute commands. */
(function(root){
"use strict";
const horizontalLimit=30000000;
function marked(status){return status===undefined||status==="verified"||status==="confirmed";}
function evidence(s){return typeof s==="string"&&s.trim().length>0&&!/^(?:未確認|未記入|不明|登録準備中|unknown|unverified|pending|n\/a|[-—]+)$/i.test(s.trim());}
function horizontal(n){return Number.isSafeInteger(n)&&Math.abs(n)<=horizontalLimit;}
function xyz(x,y,z){return horizontal(x)&&Number.isSafeInteger(y)&&horizontal(z)?[x,y,z].join(" "):null;}
function coordinate(raw,status){
 if(!marked(status)||typeof raw!=="string"||raw.length>256)return null;
 const m=raw.trim().match(/^(-?\d+)[ \t]+(-?\d+)[ \t]+(-?\d+)$/);
 if(!m||xyz(...m.slice(1).map(Number))===null)return null;
 // Preserve the visible integer tokens, normalize horizontal separators only.
 return m.slice(1).join(" ");
}
function command(raw,status,source){
 if(!marked(status)||!evidence(source)||typeof raw!=="string"||raw.length>4096||/[\x00-\x1f\x7f-\x9f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(raw))return null;
 const s=raw.trim();
 // Only a single slash-prefixed command syntax; placeholders are preserved.
 return /^\/[A-Za-z0-9_][A-Za-z0-9_:-]*(?: .+)?$/u.test(s)?s:null;
}
function mapCoordinate(r){
 if(!r||!marked(r.verificationStatus)||![r.source,r.checkedAt,r.gameVersion].every(evidence))return null;
 return xyz(r.x,r.y,r.z);
}
function sourceStatus(node){
 for(let e=node;e;e=e.parentElement){if(e.hasAttribute?.("data-verification")){const s=e.getAttribute("data-verification");if(!marked(s))return s;}}
 return undefined;
}
async function write(value,clipboard){
 if(typeof value!=="string"||!value)return {ok:false,reason:"invalid"};
 try{
  const target=clipboard===undefined?root.navigator?.clipboard:clipboard;
  if(!target||typeof target.writeText!=="function")return {ok:false,reason:"unavailable"};
  await target.writeText(value);return {ok:true};
 }catch{return {ok:false,reason:"denied"};}
}
function bind(button,status,getValue,kind){
 const coord=kind==="coordinate";
 status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 button.addEventListener("click",async()=>{
  if(button.disabled)return;
  const value=getValue();
  if(value===null){status.textContent="確認済みの"+(coord?"座標":"コマンド")+"がありません。コピーしていません。";return;}
  button.disabled=true;status.textContent="";
  try{
   const r=await write(value);
   status.textContent=r.ok?(coord?"コピーしました":"コピーしました。引数・使用条件を確認してください。"):(coord?"コピーできませんでした。表示座標を選択してコピーしてください。":"コピーできません。構文を選択してコピーしてください。");
  }finally{button.disabled=false;}
 });
}
const api={horizontalLimit,marked,evidence,horizontal,xyz,coordinate,command,mapCoordinate,sourceStatus,write,bind};
if(typeof module==="object"&&module.exports)module.exports=api;else root.WikiCopy=Object.freeze(api);
})(typeof globalThis!=="undefined"?globalThis:this);
