/* C-10: pure validation, coordinate layout and stable progress target rules. */
(function(root){
"use strict";
const node=typeof module==="object"&&module.exports;
const S=node?require("./storage-core.js"):root.WikiStorage;
const C=node?require("./copy-core.js"):root.WikiCopy;
const K=node?require("./checklist-core.js"):root.WikiChecklist;
const maxRecords=2000;
const text=v=>typeof v==="string"&&v.trim()!==""&&v.length<=2048&&!/[\x00-\x1f\x7f]/.test(v);
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const confirmed=r=>C.marked(r.verificationStatus)&&[r.source,r.gameVersion].every(v=>text(v)&&C.evidence(v))&&date(r.checkedAt);
const coords=r=>confirmed(r)&&C.horizontal(r.x)&&C.horizontal(r.z);
const height=r=>coords(r)&&Number.isSafeInteger(r.y)?r.y:null;
const level=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const order=r=>S.validId(r.route)&&Number.isSafeInteger(r.order)&&r.order>0;
function records(raw){
 if(!Array.isArray(raw)||raw.length>maxRecords)return null;
 const counts=new Map();
 for(const r of raw)if(r&&S.validId(r.id))counts.set(r.id,(counts.get(r.id)||0)+1);
 return raw.filter(r=>r&&typeof r==="object"&&!Array.isArray(r)&&S.validId(r.id)&&counts.get(r.id)===1&&[r.name,r.type,r.region,r.source,r.gameVersion].every(text)&&date(r.checkedAt)&&(r.spoiler===undefined||typeof r.spoiler==="boolean"));
}
function target(r){
 if(!confirmed(r))return null;
 const p=r.progress;
 if(!p||typeof p!=="object"||Array.isArray(p))return null;
 if(p.kind==="manual")return {key:S.manualKey,ids:[r.id],edit:true};
 if(p.kind==="discovery"&&S.validId(p.id))return {key:S.discoveryKey,ids:[p.id],edit:true};
 if(p.kind==="quest"&&S.validKey(p.key)&&p.key.startsWith("wynnwiki:quest:")&&Array.isArray(p.steps)&&p.steps.length>0&&p.steps.length<=S.limits.ids&&p.steps.every(K.validId)&&new Set(p.steps).size===p.steps.length){
  const m=p.key.match(/^wynnwiki:quest:(\/[^:]+):([^:]+):([^:]+)$/);
  if(m&&K.key(m[1],m[2],m[3])===p.key)return {key:p.key,ids:[...p.steps].sort(),edit:false};
 }
 return null;
}
function targets(rows){
 const counts=new Map(),out=new Map();
 const sig=p=>p.edit?JSON.stringify([p.key,p.ids]):p.key;
 for(const r of rows){const p=target(r);if(p){const k=sig(p);counts.set(k,(counts.get(k)||0)+1);out.set(r.id,p);}}
 for(const [id,p] of out)if(counts.get(sig(p))!==1)out.delete(id);
 return out;
}
function edges(all,visible){
 const counts=new Map(),byRoute=new Map(),seen=new Set(visible.map(r=>r.id));
 for(const r of all)if(order(r)){
  if(!byRoute.has(r.route))byRoute.set(r.route,new Map());
  const m=byRoute.get(r.route),key=JSON.stringify([r.route,r.order]);
  counts.set(key,(counts.get(key)||0)+1);m.set(r.order,r);
 }
 const out=[];
 for(const [route,m] of byRoute)for(const [n,a] of m){
  const b=m.get(n+1);
  if(b&&counts.get(JSON.stringify([route,n]))===1&&counts.get(JSON.stringify([route,n+1]))===1&&seen.has(a.id)&&seen.has(b.id)&&coords(a)&&coords(b))out.push([a,b]);
 }
 return out;
}
function layout(pts,zoom=1,dx=0,dz=0){
 if(!pts.length)return null;
 let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;
 for(const r of pts){xmin=Math.min(xmin,r.x);xmax=Math.max(xmax,r.x);zmin=Math.min(zmin,r.z);zmax=Math.max(zmax,r.z);}
 const scale=Math.min(640/Math.max(1,xmax-xmin),360/Math.max(1,zmax-zmin))*zoom;
 return r=>[360+(r.x-(xmin+xmax)/2)*scale-dx,220+(r.z-(zmin+zmax)/2)*scale-dz];
}
const clampPan=v=>Math.max(-12000,Math.min(12000,Number.isFinite(v)?v:0));
const api={maxRecords,confirmed,coords,height,level,order,records,target,targets,edges,layout,clampPan};
if(node)module.exports=api;else root.WikiExploration=Object.freeze(api);
})(typeof globalThis!=="undefined"?globalThis:this);
