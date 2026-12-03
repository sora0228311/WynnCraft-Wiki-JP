/* C-06: local-only progress backup and cooperative storage transactions. */
(function(root){
"use strict";
const manualKey="wynnwiki:exploration:manual:v1",discoveryKey="wynnwiki:discovery:found:v1";
const limits=Object.freeze({bytes:2000000,keys:2000,ids:10000,idLength:256,keyLength:1024});
const bytes=s=>new TextEncoder().encode(s).length;
const validId=x=>typeof x==="string"&&x.length>0&&x.length<=limits.idLength&&!/[\x00-\x1f]/.test(x);
// Preserve the original v1 backup key grammar, including earlier revision names.
const validKey=k=>typeof k==="string"&&k.length<=limits.keyLength&&(k===manualKey||k===discoveryKey||(/^wynnwiki:quest:\/[^\x00-\x1f]+:[^:\x00-\x1f]+:[^:\x00-\x1f]+$/.test(k)));
const validArray=a=>Array.isArray(a)&&a.length<=limits.ids&&a.every(validId);
const fail=code=>Object.assign(new Error(code),{code});
function decode(raw){
 if(raw===null)return [];
 if(typeof raw!=="string"||bytes(raw)>limits.bytes)throw fail("size");
 let a;try{a=JSON.parse(raw);}catch{throw fail("corrupt");}
 if(!validArray(a))throw fail("corrupt");
 return [...new Set(a)];
}
function read(storage,k){if(!validKey(k))throw fail("key");return decode(storage.getItem(k));}
function validateBackup(text){
 if(typeof text!=="string"||bytes(text)>limits.bytes)throw fail("size");
 let v;try{v=JSON.parse(text);}catch{throw fail("format");}
 if(!v||v.format!=="wynnwiki-progress"||v.version!==1||!v.entries||typeof v.entries!=="object"||Array.isArray(v.entries)||Object.keys(v).some(k=>!["format","version","entries"].includes(k)))throw fail("format");
 const pairs=Object.entries(v.entries);
 if(pairs.length>limits.keys||pairs.some(([k,a])=>!validKey(k)||!validArray(a)))throw fail("format");
 return pairs.map(([k,a])=>[k,[...new Set(a)]]);
}
function exportBackup(storage){
 const keys=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(validKey(k))keys.push(k);}
 const unique=[...new Set(keys)].sort();if(unique.length>limits.keys)throw fail("size");
 const entries=Object.fromEntries(unique.map(k=>[k,read(storage,k)]));
 const text=JSON.stringify({format:"wynnwiki-progress",version:1,entries},null,2);
 validateBackup(text);return text;
}
// Preflight every target, then commit with a conditional rollback. No journal is
// stored in localStorage: browser quota may be the very reason a write fails.
function plan(storage,operations){
 if(!Array.isArray(operations)||operations.length>limits.keys)throw fail("size");
 const seen=new Set(),rows=[];
 for(const [key,transform] of operations){
  if(!validKey(key)||seen.has(key)||typeof transform!=="function")throw fail("key");seen.add(key);
  const before=storage.getItem(key),old=decode(before),next=transform([...old]);
  if(!validArray(next))throw fail("size");
  const ids=[...new Set(next)],after=JSON.stringify(ids);
  if(bytes(after)>limits.bytes)throw fail("size");
  if(JSON.stringify(old)!==after)rows.push({key,before,after});
 }
 if(bytes(JSON.stringify(rows.map(r=>[r.key,r.after])))>limits.bytes)throw fail("size");
 return rows;
}
function commit(storage,rows){
 const changed=[];
 try{
  for(const r of rows)if(storage.getItem(r.key)!==r.before)throw fail("conflict");
  for(const r of rows){
   if(storage.getItem(r.key)!==r.before)throw fail("conflict");
   storage.setItem(r.key,r.after);changed.push(r);
   if(storage.getItem(r.key)!==r.after)throw fail("conflict");
  }
  return {ok:true,keys:changed.map(r=>r.key)};
 }catch(error){
  const unresolved=[];
  for(const r of changed.reverse()){
   try{
    // Never roll back over an uncooperative external writer.
    if(storage.getItem(r.key)!==r.after){unresolved.push(r.key);continue;}
    if(r.before===null)storage.removeItem(r.key);else storage.setItem(r.key,r.before);
    if(storage.getItem(r.key)!==r.before)unresolved.push(r.key);
   }catch{unresolved.push(r.key);}
  }
  return {ok:false,code:error.code||"write",rolledBack:unresolved.length===0,unresolved};
 }
}
const lockName="wynnwiki-progress-v1";
function lock(fn){
 // Web Locks coordinates all current Wiki progress writers. The fallback is
 // optimistic only; localStorage has no atomic multi-key transaction.
 const locks=root.navigator?.locks;
 return locks&&typeof locks.request==="function"?locks.request(lockName,fn):Promise.resolve().then(fn);
}
function announce(keys){if(keys.length&&typeof root.dispatchEvent==="function")root.dispatchEvent(new root.CustomEvent("wynnwiki-progress",{detail:{keys}}));}
async function transact(storage,operations){
 return lock(()=>{
  const rows=plan(storage,operations),r=commit(storage,rows);
  announce(r.ok?r.keys:r.unresolved);
  return r;
 });
}
function mergeOperations(pairs){return pairs.map(([k,a])=>[k,old=>[...new Set([...old,...a])]]);}
function message(error){
 if(error?.rolledBack===false)return "保存に失敗し、一部の巻き戻しもできませんでした。操作を停止し、保存状態を確認してください。";
 if(error?.code==="format"||error?.code==="key")return "バックアップの形式・バージョン・保存キーを確認してください。変更していません。";
 if(error?.code==="size")return "データの容量・件数上限を超えています。変更していません。";
 if(error?.code==="corrupt")return "既存の保存形式が不正です。元の保存データを変更していません。";
 if(error?.code==="conflict")return "別の変更を検出しました。再読み込みして確認してください。";
 return "保存権限・空き容量を確認してください。書き込み済みの変更は巻き戻しました。";
}
const api={manualKey,discoveryKey,limits,validId,validKey,decode,read,validateBackup,exportBackup,plan,commit,lock,transact,mergeOperations,message};
if(typeof module==="object"&&module.exports)module.exports=api;else root.WikiStorage=Object.freeze(api);
})(typeof globalThis!=="undefined"?globalThis:this);
