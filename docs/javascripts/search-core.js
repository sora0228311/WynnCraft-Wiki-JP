/* C-01: shared search primitives and B-06 public projection. No game data assumptions. */
(function(root){
"use strict";
const config={"routes":{"classes":"classes","archetypes":"classes","abilities":"classes","builds":"classes","weapons":"items","armour":"items","accessories":"items","other-items":"items","mythic-items":"items","item-sets":"items","powders":"items","tomes-aspects":"items","crafted-items":"items","market-prices":"items","leveling-spots":"leveling","experience":"leveling","quests":"quests","mobs":"endgame","bosses":"endgame","dungeons":"endgame","raids":"endgame","rewards-drops":"endgame","professions":"professions","gathering-spots":"professions","materials-ingredients":"professions","crafting-recipes":"professions","gathering-tools":"professions","npcs":"exploration","regions-towns":"exploration","transportation":"exploration","discoveries":"exploration","secret-discoveries":"exploration","loot-chests":"exploration","lootruns":"exploration","world-events":"exploration","guilds":"guilds","guild-wars":"guilds","guild-raids":"guilds","game-changes":"guide","translations":"guide"},"categoryTitles":{"guide":"初心者ガイド","classes":"職業・ビルド","leveling":"レベリング","quests":"クエスト攻略","items":"装備・アイテム","endgame":"ダンジョン・レイド","professions":"生活スキル","exploration":"探索","guilds":"ギルド"},"types":{"classes":"職業","archetypes":"アーキタイプ","abilities":"アビリティ・スキル","weapons":"武器","armour":"防具","accessories":"アクセサリー","other-items":"その他アイテム","mythic-items":"Mythic装備","item-sets":"セット装備","powders":"Powder","tomes-aspects":"Tome・Aspect","crafted-items":"Crafted装備","builds":"ビルド","leveling-spots":"レベリング・狩場","experience":"必要経験値","quests":"クエスト","npcs":"NPC","mobs":"モブ","bosses":"ボス","dungeons":"ダンジョン","raids":"レイド","rewards-drops":"報酬・ドロップ","professions":"生活スキル","gathering-spots":"採集場所","materials-ingredients":"素材・Ingredients","crafting-recipes":"クラフトレシピ","gathering-tools":"採集道具","regions-towns":"地域・街","transportation":"移動手段","discoveries":"Discoveries","secret-discoveries":"Secret Discoveries","loot-chests":"Loot Chest","lootruns":"Lootrun","world-events":"ワールドイベント","guilds":"ギルド関連","guild-wars":"Guild War","guild-raids":"Guild Raid","market-prices":"取引相場","game-changes":"ゲームバージョン・変更履歴","translations":"日英翻訳用語"},"spoilerTypes":["quests","secret-discoveries","discoveries","npcs","bosses","dungeons","raids","lootruns","world-events","guild-wars","guild-raids"]};
const collator=new Intl.Collator("ja",{numeric:true,sensitivity:"base"});
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const string=x=>typeof x==="string"?x:"";
const strings=x=>Array.isArray(x)?x.filter(v=>typeof v==="string"&&v.trim()):[];
const normalize=x=>String(x??"").normalize("NFKC").toLowerCase().replace(/[\u30a1-\u30f6]/gu,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).trim().replace(/\s+/gu," ");
const tags=x=>String(x??"").split("、").map(v=>v.trim()).filter(Boolean);
function number(x){
 if(typeof x==="number")return Number.isFinite(x)?x:null;
 if(typeof x!=="string"||!x.trim()||!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(x.trim()))return null;
 const n=Number(x);return Number.isFinite(n)?n:null;
}
function integer(x){if(typeof x==="string"&&!/^\d+$/.test(x.trim()))return null;const n=number(x);return Number.isSafeInteger(n)&&n>=0?n:null;}
function compareNumber(a,b,desc=false){return a===null||b===null?a===b?0:a===null?1:-1:desc?b-a:a-b;}
function compareText(a,b,desc=false){const x=string(a).trim(),y=string(b).trim();return !x||!y?!x&&!y?0:!x?1:-1:(desc?-1:1)*collator.compare(x,y);}
function countText(n,total,empty="確認済みデータは登録準備中です。"){return total?n+" / "+total+" 件":empty;}
function aliases(el){try{return strings(JSON.parse(el?.dataset?.aliases||"[]"));}catch{return [];}}
function rowText(row,fields){
 const cells=fields.map(i=>row.cells[i]).filter(Boolean);
 return [...cells.flatMap(c=>[c.textContent,c.dataset.yomi,c.dataset.recordId,...aliases(c)]),row.dataset.yomi,row.dataset.recordId,row.dataset.discoveryId,...aliases(row)].filter(x=>typeof x==="string").join(" ");
}
function matchRow(row,fields,q){return normalize(rowText(row,fields)).includes(normalize(q));}
function matchFacets(row,filters,cell){return filters.every(([i,s])=>!s.value||tags(cell(row,i)).includes(s.value));}
function invalidRange(lo,hi){const a=lo.value===""?null:integer(lo.value),b=hi.value===""?null:integer(hi.value);return [lo,hi].some(e=>e.validity?.badInput||!e.checkValidity()||(e.value!==""&&integer(e.value)===null))||(a!==null&&b!==null&&a>b);}
function matchesTerms(values,q){const hay=values.map(normalize).join(" ");return normalize(q).split(" ").filter(Boolean).every(t=>hay.includes(t));}
const states=["known","unknown","unregistered","not_applicable"];
const stateLabels={known:"確認値あり",unknown:"未確認",unregistered:"未登録",not_applicable:"対象外",withheld:"詳細非掲載"};
const verificationLabels={verified:"確認済み",partial:"一部確認",unverified:"未確認"};
const lifecycleLabels={current:"現行",obsolete:"旧情報",unknown:"現行性未確認"};
const translationLabels={official:"公式訳",reference:"参考訳",katakana:"カタカナ表記",untranslated:"未翻訳",unknown:"未確認",not_applicable:"対象外"};
const idOK=(id,k)=>typeof id==="string"&&id.startsWith(k+":")&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id.slice(k.length+1));
const owns=(o,k)=>Object.hasOwn(o,k);
function articleOK(p,k){
 return typeof p==="string"&&p.startsWith(config.routes[k]+"/")&&p.endsWith(".md")&&/^[A-Za-z0-9_.\/-]+$/.test(p)&&p.split("/").every(s=>s&&s!=="."&&s!=="..");
}
function articleURL(p,base,k){
 if(!articleOK(p,k))throw Error("記事パス不正");
 const b=new URL(base);if(!["http:","https:"].includes(b.protocol)||!b.pathname.endsWith("/"))throw Error("サイトURL不正");
 const url=new URL(p.endsWith("/index.md")?p.slice(0,-8):p.slice(0,-3)+"/",b);
 if(url.origin!==b.origin||!url.pathname.startsWith(b.pathname))throw Error("外部記事URL");
 return url.href;
}
function nameLabel(n){
 const en=string(n.english)||"英語名未確認";
 const ja=string(n.japanese);
 return en+"（"+(["official","reference","katakana"].includes(n.japaneseStatus)&&ja?ja+(n.japaneseStatus==="official"?"":"・"+translationLabels[n.japaneseStatus]):translationLabels[n.japaneseStatus]||"未確認")+"）";
}
function loadProjection(raw){
 if(!object(raw)||raw.schemaVersion!==1||!Array.isArray(raw.records))throw Error("公開用JSON形式不正");
 const seen=new Set(),articles=new Set(),records=[];
 for(const r of raw.records){
  if(!object(r)||!owns(config.routes,r.datasetType)||!idOK(r.id,r.datasetType)||seen.has(r.id)||!articleOK(r.article,r.datasetType)||articles.has(r.article)||!object(r.names)||!owns(translationLabels,r.names.japaneseStatus)||!owns(verificationLabels,r.verificationStatus)||!owns(lifecycleLabels,r.lifecycle)||!object(r.facts)||!Array.isArray(r.tags)||typeof r.spoilerExcluded!=="boolean")throw Error("不正または重複した公開レコード");
  const translated=["official","reference","katakana"].includes(r.names.japaneseStatus);
  if((r.names.english!==null&&typeof r.names.english!=="string")||(translated?!string(r.names.japanese).trim():r.names.japanese!==null))throw Error("名称形式不正");
  seen.add(r.id);articles.add(r.article);
  const hidden=r.spoilerExcluded||config.spoilerTypes.includes(r.datasetType);
  const facts=Object.create(null);
  if(!hidden)for(const [key,f] of Object.entries(r.facts)){
   if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(key)||!object(f)||!states.includes(f.state)||!owns(f,"value")||(f.state==="known"?f.value===null:f.value!==null))throw Error("公開fact形式不正");
   facts[key]=f;
  }
  records.push({id:r.id,datasetType:r.datasetType,article:r.article,names:{english:r.names.english,japanese:r.names.japanese,japaneseStatus:r.names.japaneseStatus,reading:hidden?null:string(r.names.reading),aliases:hidden?[]:strings(r.names.aliases)},tags:hidden?[]:strings(r.tags),facts,spoilerExcluded:hidden,verificationStatus:r.verificationStatus,lifecycle:r.lifecycle,gameVersion:r.gameVersion});
 }
 return records;
}
const facetFields={
 profession:["profession","professions"],class:["class","classes"],archetype:["archetypes","recommendedArchetypes"],itemKind:["weaponType","slot","itemType","materialType","toolType"],rarity:["rarity"],element:["element"],contentKind:["questType","discoveryType","eventType","raidType","bossType","warType","chestType","transportType","professionType","abilityType","placeType"],region:["region","regions","parentRegion","territory"],province:["province"]
};
const facetLabels={category:"攻略カテゴリー",datasetType:"データ種別",profession:"生活スキル",class:"職業",archetype:"アーキタイプ",itemKind:"アイテム種類",rarity:"レアリティ",element:"属性",contentKind:"コンテンツ種類",region:"地域",province:"地方",tag:"タグ",verification:"確認状態",lifecycle:"情報区分",translation:"訳区分",levelState:"レベルの確認状態"};
const missing=Object.freeze({state:"unregistered",value:null});
function fact(r,k){return owns(r.facts,k)?r.facts[k]:missing;}
function level(r){
 if(r.spoilerExcluded)return {state:"withheld",value:null};
 const f=owns(r.facts,"requiredLevel")?fact(r,"requiredLevel"):fact(r,"level");
 if(f.state!=="known")return {state:f.state,value:null};
 const v=typeof f.value==="number"?integer(f.value):null;
 return v===null?{state:"unknown",value:null}:{state:"known",value:v};
}
function facetValues(r,key,index){
 const make=(value,label)=>({value,label});
 if(key==="category")return [make(config.routes[r.datasetType],config.categoryTitles[config.routes[r.datasetType]])];
 if(key==="datasetType")return [make(r.datasetType,config.types[r.datasetType])];
 if(key==="verification")return [make(r.verificationStatus,verificationLabels[r.verificationStatus])];
 if(key==="lifecycle")return [make(r.lifecycle,lifecycleLabels[r.lifecycle])];
 if(key==="translation")return [make(r.names.japaneseStatus,translationLabels[r.names.japaneseStatus])];
 if(key==="levelState")return [make(level(r).state,stateLabels[level(r).state])];
 if(key==="tag")return r.tags.map(t=>make("v:"+normalize(t),t));
 if(!owns(facetFields,key))return [];
 const out=[];
 const elementNames={neutral:"Neutral（無属性）",earth:"Earth（地）",thunder:"Thunder（雷）",water:"Water（水）",fire:"Fire（火）",air:"Air（風）"};
 function elementTag(v){for(const [key,label] of Object.entries(elementNames)){const ja=label.slice(label.indexOf("（")+1,-1);if([key,normalize(label),normalize(ja)].includes(normalize(v)))return {value:"v:"+key,label};}return null;}
 if(key==="element")for(const t of r.tags){const e=elementTag(t);if(e)out.push(e);}
 if((key==="class"&&r.datasetType==="classes")||(key==="archetype"&&r.datasetType==="archetypes")||(key==="profession"&&r.datasetType==="professions"))out.push(make("id:"+r.id,nameLabel(r.names)));
 function add(v){
  if(Array.isArray(v)){v.forEach(add);return;}
  if(typeof v==="string"&&v.trim())out.push(key==="element"?(elementTag(v)??make("v:"+normalize(v),v)):make("v:"+normalize(v),v));
  else if(object(v)&&typeof v.id==="string"&&index.has(v.id)&&index.get(v.id).datasetType===v.datasetType)out.push(make("id:"+v.id,nameLabel(index.get(v.id).names)));
 }
 for(const k of facetFields[key])if(owns(r.facts,k)){const f=fact(r,k);if(f.state==="known")add(f.value);}
 return out;
}
function guildReward(r,index){
 if(r?.datasetType!=="rewards-drops"||r.spoilerExcluded||r.facts?.sources?.state!=="known"||!Array.isArray(r.facts.sources.value))return false;
 return r.facts.sources.value.some(v=>object(v)&&["guilds","guild-wars","guild-raids"].includes(v.datasetType)&&index.get(v.id)?.datasetType===v.datasetType);
}
function options(records,key,referenceRecords=records){
 const idx=new Map(referenceRecords.map(r=>[r.id,r])),values=new Map();
 for(const r of records)for(const v of facetValues(r,key,idx))if(!values.has(v.value))values.set(v.value,v);
 return [...values.values()].sort((a,b)=>collator.compare(a.label,b.label)||collator.compare(a.value,b.value));
}
function search(records,criteria={},referenceRecords=records){
 const index=new Map(referenceRecords.map(r=>[r.id,r])),lo=criteria.minLevel??null,hi=criteria.maxLevel??null;
 const invalid=(lo!==null&&integer(lo)===null)||(hi!==null&&integer(hi)===null)||(lo!==null&&hi!==null&&Number(lo)>Number(hi));
 const filters=object(criteria.filters)?criteria.filters:{};
 if(invalid)return {rows:[],total:records.length,count:0,invalid:true};
 const rows=records.filter(r=>{
  if(!matchesTerms([r.id,r.names.english,r.names.japanese,r.names.reading,...r.names.aliases,r.datasetType==="guilds"&&fact(r,"guildTag").state==="known"?fact(r,"guildTag").value:""],criteria.query))return false;
  const v=level(r).value;
  if((lo!==null&&(v===null||v<Number(lo)))||(hi!==null&&(v===null||v>Number(hi))))return false;
  return Object.entries(filters).every(([key,selected])=>{
   const a=Array.isArray(selected)?selected:selected?[selected]:[];
   if(!a.length)return true;
   const present=new Set(facetValues(r,key,index).map(x=>x.value));
   return a.some(x=>present.has(x));
  });
 });
 const sort=criteria.sort||"en",desc=sort.endsWith("-desc");
 rows.sort((a,b)=>{
  const cmp=sort.startsWith("level")?compareNumber(level(a).value,level(b).value,desc):sort.startsWith("ja")?compareText(a.names.reading||a.names.japanese,b.names.reading||b.names.japanese,desc):compareText(a.names.english,b.names.english,desc);
  return cmp||compareText(a.names.english,b.names.english)|| (a.id<b.id?-1:a.id>b.id?1:0);
 });
 return {rows,total:records.length,count:rows.length,invalid:false};
}
const api=Object.freeze({normalize,tags,number,integer,compareNumber,compareText,collator,countText,rowText,matchRow,matchFacets,invalidRange,matchesTerms,loadProjection,articleURL,articleOK,search,options,guildReward,level,nameLabel,facetLabels,stateLabels,verificationLabels,lifecycleLabels,config});
if(typeof module==="object"&&module.exports)module.exports=api;
else root.WikiSearch=api;
})(typeof globalThis!=="undefined"?globalThis:this);
