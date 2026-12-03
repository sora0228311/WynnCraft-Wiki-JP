/* C-05: stable legacy quest storage contract; no migration or game synchronization. */
(function(root){
"use strict";
function validId(v){return typeof v==="string"&&v.length>0&&v.length<=256&&v.trim()===v&&!/[:\x00-\x1f\x7f]/.test(v);}
function validRevision(v){return typeof v==="string"&&/^[1-9]\d*$/.test(v)&&Number.isSafeInteger(Number(v));}
function key(path,id,revision){
 if(typeof path!=="string"||!path.startsWith("/")||/[\x00-\x1f\x7f:]/.test(path)||!validId(id)||!validRevision(revision))return null;
 const k="wynnwiki:quest:"+path+":"+id+":"+revision;
 return k.length<=1024?k:null;
}
function inspect(ids){
 const seen=new Set(),accepted=[],duplicates=[],invalid=[];
 ids.forEach((id,i)=>{if(!validId(id))invalid.push(i);else if(seen.has(id))duplicates.push(i);else{seen.add(id);accepted.push(i);}});
 return {accepted,duplicates,invalid,ids:[...seen]};
}
function decode(raw){
 if(raw===null)return {ok:true,ids:[]};
 if(typeof raw!=="string")return {ok:false,ids:[]};
 try{const a=JSON.parse(raw);if(!Array.isArray(a)||!a.every(validId))return {ok:false,ids:[]};return {ok:true,ids:[...new Set(a)]};}catch{return {ok:false,ids:[]};}
}
function progress(stored,ids){
 const set=new Set(stored),unique=inspect(ids).ids,done=unique.filter(id=>set.has(id));
 return {done,total:unique.length,count:done.length,percent:unique.length?100*done.length/unique.length:null};
}
function change(stored,ids,action,id){
 const valid=inspect(ids).ids,allowed=new Set(valid),next=new Set(stored);
 if(action==="check"&&allowed.has(id))next.add(id);
 else if(action==="uncheck"&&allowed.has(id))next.delete(id);
 else if(action==="all")valid.forEach(v=>next.add(v));
 else if(action==="clear")valid.forEach(v=>next.delete(v));
 else if(action!=="check"&&action!=="uncheck")throw Error("unknown checklist action");
 return [...next];
}
const api={validId,validRevision,key,inspect,decode,progress,change};
if(typeof module==="object"&&module.exports)module.exports=api;else root.WikiChecklist=Object.freeze(api);
})(typeof globalThis!=="undefined"?globalThis:this);
