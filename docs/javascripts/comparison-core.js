/* C-02: comparison without implicit conversions or fabricated ratings. */
(function(root){
"use strict";
const S=typeof module==="object"&&module.exports?require("./search-core.js"):root.WikiSearch;
const MAX=4,own=(o,k)=>Object.hasOwn(o,k),obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const str=x=>typeof x==="string"&&x.trim()?x.trim():null;
const knownText=x=>{const t=str(x);return t&&!/^(?:未確認|未評価|未記入|未登録|登録準備中|対象外|不明|なし|[-—]+)$/u.test(t)?t:null;};
const finite=x=>typeof x==="number"&&Number.isFinite(x)?x:null;
const score=x=>Number.isInteger(x)&&x>=1&&x<=5?x:null;
const stars=x=>score(x)===null?"未評価":"★".repeat(x)+"☆".repeat(5-x);
const fmt=x=>x.toLocaleString("ja-JP",{maximumFractionDigits:6});
const stateLabel={unknown:"未確認",unregistered:"未登録",not_applicable:"対象外",withheld:"詳細非掲載",unrated:"未評価",invalid:"形式不正"};
const difficulty=k=>/難易度|依存度|必要装備の水準|必要道具・設備の水準|必要費用の評価|時間的負担|要求水準|difficulty/i.test(k);
const missing=(state="unknown",reason="",rating=false)=>({state,value:null,unit:null,basis:null,eligible:false,reason,rating});
function rank(rows,get,ascending=false){
 const candidates=rows.map((row,i)=>({row,i,value:finite(get(row))})).filter(x=>x.value!==null);
 candidates.sort((a,b)=>S.compareNumber(a.value,b.value,!ascending)||S.collator.compare(String(a.row.name??""),String(b.row.name??""))||(String(a.row.id??a.i)<String(b.row.id??b.i)?-1:String(a.row.id??a.i)>String(b.row.id??b.i)?1:0));
 let prev=null,place=0;
 return candidates.map((x,i)=>{if(i===0||x.value!==prev)place=i+1;prev=x.value;return {...x,rank:place};});
}
function difference(a,b){
 const x=finite(a),y=finite(b);if(x===null||y===null)return null;
 const delta=y-x;if(!Number.isFinite(delta))return null;
 const p=x>0?delta/x*100:null;
 return {delta,percent:p!==null&&Number.isFinite(p)?p:null};
}
function select(ids,id,checked,allowed){
 const safe=[...new Set(ids)].filter(x=>allowed.includes(x)).slice(0,MAX);
 if(!checked)return safe.filter(x=>x!==id);
 return safe.includes(id)||safe.length>=MAX||!allowed.includes(id)?safe:[...safe,id];
}
function legacyUnit(key,units){
 const explicit=obj(units)&&own(units,key);
 const declared=explicit?knownText(units[key]):null;
 // Existing template requires the unit in the metric key. A suffix is explicit, not inferred.
 const match=String(key).match(/[（(]([^()（）]+)[）)]\s*$/u);
 if(match&&/^(?:E|EB|LE|E\/h|E\/時|XP|XP\/h|XP\/時|HP|DPS|%|秒|分|時間|個|個\/時|回|回\/時|pt|SP|AP|Lv|レベル|ブロック|ブロック\/秒|無単位)$/u.test(match[1].trim()))return explicit&&declared!==match[1].trim()?null:match[1].trim();
 const suffix=String(key).match(/(?:^|[\s：:])(XP\/h|E\/h|HP|DPS|XP\/時|E\/時|個\/時|回\/時)$/u);
 return suffix?(explicit&&declared!==suffix[1]?null:suffix[1]):declared;
}
function legacyNumber(r,key,group){
 const value=finite(r.values[key]);
 const unit=legacyUnit(key,r.units);
 if(value===null||!unit)return null;
 // A declared unit conflict invalidates this metric within the whole condition group.
 const units=new Set(group.filter(x=>finite(x.values[key])!==null).map(x=>legacyUnit(key,x.units)));
 return units.size===1&&!units.has(null)?value:null;
}
function legacyRating(r,key){
 return knownText(r.condition)&&knownText(r.source)?score(r.ratings[key]):null;
}
// Only intrinsic, same-version, official data can be ranked without extra editorial context.
// No contextual efficiency, price, DPS, drop rate or opinion is inferred to be comparable.
const intrinsic={
 weapons:["requiredLevel","powderSlots"],armour:["requiredLevel","powderSlots","health"],accessories:["requiredLevel","powderSlots","health"],
 "other-items":["requiredLevel"],"tomes-aspects":["requiredLevel","tier"],powders:["tier"],
 "gathering-tools":["requiredLevel","tier","durability"],"materials-ingredients":["requiredLevel","tier"],
 mobs:["level","health"],"crafting-recipes":["requiredLevel"],professions:["maxLevel"]
};
const contexts={
 weapons:["weaponType","classes"],armour:["slot","classes"],accessories:["slot","classes"],"other-items":["itemType"],
 "tomes-aspects":["itemType","classes"],powders:["element"],"gathering-tools":["profession","toolType"],"materials-ingredients":["materialType","professions"],
 "crafting-recipes":["profession","outputType"],professions:["professionType"],
 "mythic-items":["item"],"item-sets":["members","activationConditions"],"crafted-items":["itemType","profession","recipe"],"market-prices":["item","priceType","conditions","observedAt"],"regions-towns":["placeType","province"],"transportation":["transportType","regions"],"loot-chests":["chestType","region"]
};
const labels={requiredLevel:"必要レベル",recommendedLevel:"推奨レベル",level:"レベル",maxLevel:"最大レベル",powderSlots:"Powderスロット",health:"HP",xp:"経験値",emeralds:"エメラルド",tier:"Tier（等級）",durability:"耐久度",outputCount:"完成個数",xpPerHour:"経験値/時",goldPerHour:"収益/時",durationMinutes:"所要時間",dropRate:"ドロップ率",baseDps:"基礎DPS",meleeDps:"通常攻撃DPS",medianPrice:"中央値",meanPrice:"平均価格",sampleCount:"標本数",cost:"費用",entryCost:"参加費用",difficulty:"難易度",soloRating:"ソロ適性",partyRating:"PT適性"};
const containers={metrics:"性能",ratings:"評価",contentRatings:"コンテンツ評価",damage:"ダメージ",identifications:"鑑定",skillRequirements:"必要SP",elementalDefense:"属性防御",spellDamage:"スペルダメージ",skillPoints:"SP",skillBonuses:"SP補正",effects:"効果",bonuses:"ボーナス"};
const ratingKeys=new Set(["difficulty","soloRating","partyRating"]);
const basisLabels={official:"公式",measured:"実測",estimated:"推定",derived:"計算",manual:"手動登録"};
const factOf=(r,k)=>own(r.facts,k)?r.facts[k]:null;
function canonical(v){
 if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";
 if(obj(v))return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
 return JSON.stringify(v);
}
function context(r,index){
 const version=r.gameVersion?.status==="known"?str(r.gameVersion.value):null;
 if(!version||r.lifecycle!=="current"||r.verificationStatus==="unverified"||r.spoilerExcluded)return null;
 const parts=[];
 for(const key of contexts[r.datasetType]??[]){
  const f=factOf(r,key);
  if(f?.state!=="known"||f.value===null)return null;
  const verify=v=>Array.isArray(v)?v.length>0&&v.every(verify):typeof v==="string"?!!str(v):obj(v)&&typeof v.id==="string"&&index.has(v.id)&&index.get(v.id).datasetType===v.datasetType&&!index.get(v.id).spoilerExcluded;
  if(!verify(f.value))return null;
  parts.push([key,Array.isArray(f.value)?[...f.value].sort((a,b)=>canonical(a)<canonical(b)?-1:canonical(a)>canonical(b)?1:0):f.value]);
 }
 return {version,parts,key:canonical([r.datasetType,version,parts])};
}
function sourceText(f,r){
 const ids=Array.isArray(f.sourceIds)?f.sourceIds:[];
 const sources=Array.isArray(r.sources)?r.sources:[];
 const found=ids.map(id=>sources.find(s=>s.id===id));
 if(!ids.length||found.some(s=>!s||!str(s.title)))return null;
 return found.map(s=>s.title).join("／");
}
function fromFact(f,r,key,group){
 const rating=ratingKeys.has(key)||key.startsWith("ratings.")||key.startsWith("contentRatings.");
 if(!f)return missing(r.spoilerExcluded?"withheld":"unregistered","",rating);
 if(f.state!=="known")return missing(stateLabel[f.state]?f.state:"invalid","",rating);
 if(rating&&score(f.value)===null)return missing("invalid","★1～5の整数が必要",true);
 const v=finite(f.value);
 if(v===null)return missing("invalid","数値の型が不正");
 const unit=rating?"★（5段階）":str(f.unit);
 const source=sourceText(f,r),basis=str(f.basis),date=str(f.verifiedOn);
 const eligible=!!(!rating&&group&&intrinsic[r.datasetType]?.includes(key)&&unit&&basis==="official"&&source&&date&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&r.verificationStatus==="verified");
 return {state:"known",value:v,unit,basis,source,date,rating,eligible,reason:eligible?"":rating?"評価理由・比較条件の明示が必要":!unit?"単位未確認":!group?"同一条件・現行版を確認できない":"比較条件・根拠の追加確認が必要"};
}
function metricKeys(r){
 if(r.spoilerExcluded)return [];
 const keys=[];
 for(const [k,f] of Object.entries(r.facts)){
  if(!obj(f))continue;
  if(["integer","number"].includes(f.valueType))keys.push(k);
  if(own(containers,k)&&f.state==="known"&&obj(f.value))for(const [sub,v] of Object.entries(f.value))if(obj(v)&&["integer","number"].includes(v.valueType)&&sub&&!sub.includes("\u0000"))keys.push(k+"."+sub);
 }
 return keys;
}
function metricLabel(k){const i=k.indexOf(".");return i<0?labels[k]??k:(containers[k.slice(0,i)]??k.slice(0,i))+"："+k.slice(i+1);}
function metric(r,k,group){
 const i=k.indexOf("."),outer=factOf(r,i<0?k:k.slice(0,i));
 const f=i<0?outer:outer?.state==="known"&&obj(outer.value)&&own(outer.value,k.slice(i+1))?outer.value[k.slice(i+1)]:null;
 return fromFact(f,r,k,group);
}
function signature(m,g){return m.eligible&&g?canonical([g.key,m.unit,m.basis]):null;}
function partition(rows,key,groups){
 const all=new Map();
 for(const r of rows){const g=groups.get(r.id),m=metric(r,key,g),sig=signature(m,g);if(sig===null)continue;if(!all.has(sig))all.set(sig,{signature:sig,unit:m.unit,basis:m.basis,group:g,rows:[]});all.get(sig).rows.push(r);}
 return [...all.values()];
}
function publicRecords(raw){
 const normalized=S.loadProjection(raw);
 // Source metadata is needed to show evidence; C-01 intentionally projects only search fields.
 const byId=new Map(raw.records.map(r=>[r.id,r]));
 return normalized.map(r=>({...r,name:S.nameLabel(r.names),sources:r.spoilerExcluded?[]:Array.isArray(byId.get(r.id).sources)?byId.get(r.id).sources.filter(s=>obj(s)&&str(s.id)&&str(s.title)).map(s=>({id:s.id,title:s.title})):[]}));
}
function cell(m){return m.state!=="known"?(m.rating&&["unknown","unregistered"].includes(m.state)?"未評価（"+stateLabel[m.state]+"）":stateLabel[m.state]??"未確認"): (m.rating?stars(m.value):fmt(m.value)+(m.unit?" "+m.unit:"（単位未確認）"))+(m.basis?"（"+(basisLabels[m.basis]??m.basis)+"）":"");}
const api={MAX,score,stars,finite,fmt,knownText,difficulty,rank,difference,select,legacyUnit,legacyNumber,legacyRating,publicRecords,context,metricKeys,metricLabel,metric,signature,partition,cell,stateLabel,basisLabels};
if(typeof module==="object"&&module.exports)module.exports=api;else root.WikiCompare=Object.freeze(api);
})(typeof globalThis!=="undefined"?globalThis:this);
