import {validateIntegrity} from './id-integrity.mjs';
import {validateTranslations,compareTranslationProtection} from './translations.mjs';

function canonical(x){
 if(x===undefined)return "undefined";
 if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";
 if(x!==null&&typeof x==="object")return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";
 return JSON.stringify(x);
}

function same(a,b){return canonical(a)===canonical(b);}

function clone(x){return JSON.parse(JSON.stringify(x));}

function known(r,k){const f=r.facts[k];return f?.state==="known"?f.value:undefined;}

function indexOf(ds){return new Map(ds.flatMap(d=>d.records.map(r=>[r.id,r])));}

function semantic(ds){
 const errors=[],warnings=[],ix=indexOf(ds),mythic=new Set();
 const err=(code,id,path)=>errors.push({code,id,path}),warn=(code,id,path)=>warnings.push({code,id,path});
 const units={requiredLevel:"level",recommendedLevel:"level",maxLevel:"level",level:"level",levelBand:"level",equipmentLevel:"level",abilityPoints:"point",manaCost:"mana",cooldown:"s",duration:"s",respawnSeconds:"s",durationMinutes:"min",xp:"XP",requiredXp:"XP",cumulativeXp:"XP",xpPerMob:"XP",xpPerHour:"XP/h",emeralds:"emerald",entryCost:"emerald",cost:"emerald",upgradeCost:"emerald",applicationCost:"emerald",removalCost:"emerald",repairCost:"emerald",goldPerHour:"emerald/h",priceRange:"emerald",medianPrice:"emerald",meanPrice:"emerald",dropRate:"%",playerCount:"person",memberLimit:"person"};
 for(const d of ds)for(const r of d.records){
  const id=r.id,time=Date.parse(r.updatedAt),day=r.updatedAt.slice(0,10),source=new Map(r.sources.map(s=>[s.id,s]));
  if(Date.parse(r.createdAt)>time||time>Date.parse(d.updatedAt))err("TIME_ORDER",id,"createdAt/updatedAt");
  if(r.verifiedOn>day||r.approval.approvedOn>day)err("DATE_ORDER",id,"verifiedOn/approvedOn");
  for(const s of r.sources)if(s.retrievedAt&&Date.parse(s.retrievedAt)>time)err("SOURCE_TIME",id,s.id);
  function inspect(f,path,key){
   if(f.state!=="known")return;
   if(f.verifiedOn>day)err("FACT_DATE",id,path);
   for(const sid of f.sourceIds)if(!source.has(sid))err("FACT_SOURCE",id,path);
   if(f.basis==="official"&&!f.sourceIds.some(sid=>["official_api","official_site","official_other"].includes(source.get(sid)?.kind)||(d.purpose==="test_fixture"&&source.get(sid)?.kind==="test_fixture")))err("OFFICIAL_SOURCE",id,path);
   if(f.valueType==="range"){
    if(f.value.min>f.value.max)err("RANGE_ORDER",id,path);
    if(f.value.base!=null&&(f.value.base<f.value.min||f.value.base>f.value.max))warn("BASE_OUTSIDE_RANGE",id,path);
   }
   if(units[key]&&["integer","number","range"].includes(f.valueType)&&f.unit!==units[key])err("UNIT_MISMATCH",id,path);
   if(f.valueType==="object")for(const [k,v] of Object.entries(f.value))if(v&&typeof v==="object"&&Object.hasOwn(v,"state")&&Array.isArray(v.sourceIds))inspect(v,path+"."+k,"");
   if(f.valueType==="list"&&f.value.some(v=>v&&typeof v==="object"&&Object.hasOwn(v,"stepId"))&&new Set(f.value.map(v=>v.stepId)).size!==f.value.length)err("STEP_ID_DUPLICATE",id,path);
  }
  for(const [k,f] of Object.entries(r.facts))inspect(f,"facts."+k,k);
  for(const path of r.protectedFields)if(!getPath(r,path).present)err("PROTECTION_PATH",id,path);
  const v=k=>known(r,k),one=k=>ix.get(v(k)?.id),many=k=>(Array.isArray(v(k))?v(k):[]).map(x=>ix.get(x?.id)).filter(Boolean);
  if(["builds","abilities","archetypes"].includes(d.datasetType)){
   const cls=v("class")?.id;
   for(const other of [...many("archetypes"),...many("abilities"),...many("prerequisites")])if(cls&&known(other,"class")?.id&&known(other,"class").id!==cls)err("CLASS_CONFLICT",id,other.id);
   if(d.datasetType==="builds")for(const item of [...many("equipment"),...many("tomesAspects")]){
    const allowed=known(item,"classes"),level=known(item,"requiredLevel");
    if(cls&&allowed?.length&&!allowed.some(x=>x.id===cls))err("EQUIPMENT_CLASS",id,item.id);
    if(v("levelBand")&&typeof level==="number"&&level>v("levelBand").max)err("EQUIPMENT_LEVEL",id,item.id);
    const points=v("skillPoints"),req=known(item,"skillRequirements");
    if(points&&req)for(const [k,f] of Object.entries(req))if(f.state==="known"&&points[k]?.state==="known"&&typeof f.value==="number"&&typeof points[k].value==="number"&&points[k].value<f.value)warn("SKILL_POINTS_REVIEW",id,item.id+":"+k);
   }
  }
  if(d.datasetType==="item-sets"){
   const members=v("members")??[];
   if(new Set(members.map(x=>x.id)).size!==members.length)err("SET_DUPLICATE",id,"members");
   for(const item of many("members"))if(known(item,"set")&&known(item,"set").id!==id)err("SET_CONFLICT",id,item.id);
  }
  if(["weapons","armour","accessories"].includes(d.datasetType)){
   const set=one("set"),members=set&&known(set,"members");
   if(members&&!members.some(x=>x.id===id))err("SET_CONFLICT",id,set.id);
  }
  if(d.datasetType==="mythic-items"){
   const target=v("item")?.id,rarity=one("item")&&known(one("item"),"rarity");
   if(target&&mythic.has(target))err("MYTHIC_DUPLICATE",id,"item");if(target)mythic.add(target);
   if(rarity&&rarity.toLowerCase()!=="mythic")err("MYTHIC_RARITY",id,"item");
  }
  if(d.datasetType==="market-prices"){
   const range=v("priceRange");
   if(range){if(range.min<0)err("NEGATIVE_PRICE",id,"priceRange");for(const k of ["meanPrice","medianPrice"])if(v(k)!==undefined&&(v(k)<range.min||v(k)>range.max))err("PRICE_RANGE",id,k);}
   if(v("observedAt")&&Date.parse(v("observedAt"))>time)err("PRICE_TIME",id,"observedAt");
   if(v("sampleCount")===0&&["priceRange","meanPrice","medianPrice"].some(k=>v(k)!==undefined))err("EMPTY_PRICE_SAMPLE",id,"sampleCount");
  }
  if(d.datasetType==="gathering-spots"&&v("nodeCount")!==undefined&&v("nodeLocations")&&v("nodeCount")!==v("nodeLocations").length)err("NODE_COUNT",id,"nodeLocations");
  if(d.datasetType==="crafted-items"&&one("recipe")&&v("profession")&&known(one("recipe"),"profession")&&v("profession").id!==known(one("recipe"),"profession").id)err("RECIPE_PROFESSION",id,"recipe");
 }
 for(const type of ["quests","abilities"]){
  const edges=new Map(ds.find(d=>d.datasetType===type).records.map(r=>[r.id,(known(r,"prerequisites")??[]).map(x=>x.id)])),colors=new Map();
  function visit(id){if(colors.get(id)===1){err("PREREQUISITE_CYCLE",id,"prerequisites");return;}if(colors.get(id)===2)return;colors.set(id,1);for(const next of edges.get(id)??[])visit(next);colors.set(id,2);}
  for(const id of edges.keys())visit(id);
 }
 return {ok:!errors.length,errors,warnings};
}

function getPath(r,path){
 const parts=path.split(".");let v=r;
 for(const k of parts){if(!k||["__proto__","prototype","constructor"].includes(k)||!v||typeof v!=="object"||!Object.hasOwn(v,k))return {present:false};v=v[k];}
 return {present:true,value:v};
}

function validate(ds,types,structure){
 if(!structure?.ok)return {ok:false,errors:[{code:"SCHEMA_FAILED",details:structure?.errors??[]}],warnings:[]};
 const i=validateIntegrity(ds,types,{requireAllTypes:true});if(!i.ok)return i;
 const t=validateTranslations(ds,types),s=semantic(ds);
 return {ok:t.ok&&s.ok,errors:[...t.errors,...s.errors],warnings:[...i.warnings,...t.warnings,...s.warnings],counts:i.counts};
}

function diff(a,b,path=[]){
 if(same(a,b))return [];
 if(a&&b&&typeof a==="object"&&typeof b==="object"&&!Array.isArray(a)&&!Array.isArray(b))return [...new Set([...Object.keys(a),...Object.keys(b)])].sort().flatMap(k=>diff(a[k],b[k],[...path,k]));
 return [{path,before:a===undefined?null:a,after:b===undefined?null:b,beforePresent:a!==undefined,afterPresent:b!==undefined}];
}

function makeReview(before,after,types,meta,oldStructure,newStructure){
 const blockers=[],warnings=[],added=[],changed=[],removed=[],datasetChanges=[];
 const fail=(code,details)=>blockers.push({code,details});
 const o=validate(before,types,oldStructure),n=validate(after,types,newStructure);
 if(!o.ok||!n.ok)fail("VALIDATION_FAILED",{before:o.errors,after:n.errors});
 warnings.push(...(o.warnings??[]),...(n.warnings??[]));
 if(meta?.acquisitionStatus!=="complete")fail("ACQUISITION_INCOMPLETE","取得失敗・部分取得・未確認");
 if(typeof meta?.source!=="string"||!meta.source.trim()||typeof meta?.reason!=="string"||!meta.reason.trim())fail("REASON_REQUIRED","取得元・変更理由");
 if(!Number.isInteger(meta?.maxChanges)||meta.maxChanges<1)fail("THRESHOLD_REQUIRED","今回の承認件数上限");
 if(!o.ok||!n.ok)return {ok:false,blockers,warnings,added,changed,removed,datasetChanges,counts:null,meta};
 if([...before,...after].some(d=>d.purpose!=="game_data"))fail("NOT_GAME_DATA","実データ適用はgame_dataのみ");
 const first=indexOf(before),next=indexOf(after),od=new Map(before.map(d=>[d.datasetType,d])),nd=new Map(after.map(d=>[d.datasetType,d]));
 for(const [id,r] of first){
  const nr=next.get(id);if(!nr){removed.push({id,before:r});fail("DELETION_CANDIDATE",id);continue;}
  const fields=diff(r,nr);if(!fields.length)continue;changed.push({id,fields});
  if(nr.revision<=r.revision)fail("RECORD_REVISION",id);
  if(nr.createdAt!==r.createdAt||Date.parse(nr.updatedAt)<Date.parse(r.updatedAt))fail("RECORD_TIME",id);
  const protect=new Set([...r.protectedFields,"protectedFields"]);
  if(r.origin==="manual")for(const k of Object.keys(r))if(!["revision","updatedAt"].includes(k))protect.add(k);
  if(r.origin==="mixed"){protect.add("sources");protect.add("origin");}
  if(r.approval.status==="approved")protect.add("names");
  for(const [k,f] of Object.entries(r.facts)){
   if(["manual","measured"].includes(f.basis)||(f.valueType==="object"&&f.state==="known"&&Object.values(f.value).some(v=>v&&["manual","measured"].includes(v.basis))))protect.add("facts."+k);
   const nf=nr.facts[k];
   if(f.state==="known"&&nf?.state!=="known")fail("KNOWN_VALUE_LOSS",{id,key:k});
   if(f.state==="known"&&nf?.state==="known"&&f.unit!==nf.unit)fail("UNIT_CHANGE",{id,key:k});
  }
  for(const path of protect)if(!same(getPath(r,path),getPath(nr,path)))fail("PROTECTED_CHANGE",{id,path});
 }
 for(const [id,r] of next)if(!first.has(id))added.push({id,after:r});
 for(const k of types){const a=od.get(k),b=nd.get(k);if(!same(a,b)){
  datasetChanges.push({type:k,beforeRevision:a.datasetRevision,afterRevision:b.datasetRevision});
  if(b.datasetRevision<=a.datasetRevision)fail("DATASET_REVISION",k);
  if(Date.parse(b.updatedAt)<Date.parse(a.updatedAt))fail("DATASET_TIME",k);
 }}
 const trans=compareTranslationProtection(od.get("translations"),nd.get("translations"));if(!trans.ok)fail("TRANSLATION_PROTECTION",trans.errors);
 const total=added.length+changed.length+removed.length;
 if(Number.isInteger(meta?.maxChanges)&&total>meta.maxChanges)fail("LARGE_CHANGE",{total,limit:meta.maxChanges});
 return {ok:!blockers.length,blockers,warnings,added,changed,removed,datasetChanges,counts:{added:added.length,changed:changed.length,removed:removed.length,unchanged:first.size-changed.length-removed.length,total},meta};
}

function verifyState(s,digest){
 if(s.schemaVersion!==1||!Array.isArray(s.history)||digest(s.current)!==s.currentDigest)throw Error("Current state corrupt");
 for(let i=0;i<s.history.length;i++){
  const e=s.history[i],next=s.history[i+1]?.digest??s.currentDigest;
  if(digest(e.snapshot)!==e.digest||e.nextDigest!==next||e.approval?.baseDigest!==e.digest||e.approval?.candidateDigest!==e.nextDigest||e.approval?.reviewDigest!==digest(e.review))throw Error("History corrupt");
 }
 return s;
}

function nextState(state,candidate,review,approval,digest,now){
 verifyState(state,digest);
 if(!review.ok||!review.counts?.total)throw Error("Blocked or no record changes");
 if(!approval||typeof approval.evidence!=="string"||!approval.evidence.trim())throw Error("Approval evidence required");
 if(state.currentDigest!==approval.baseDigest||digest(candidate)!==approval.candidateDigest||digest(review)!==approval.reviewDigest)throw Error("Approval or baseline digest mismatch");
 if(state.history.some(e=>e.snapshot.some(d=>d.records.some(r=>review.added.some(x=>x.id===r.id)))))throw Error("Historical ID reuse");
 const history=clone(state.history);history.push({at:now,digest:state.currentDigest,snapshot:clone(state.current),nextDigest:digest(candidate),review:clone(review),approval:clone(approval)});
 return {schemaVersion:1,current:clone(candidate),currentDigest:digest(candidate),history};
}
export {canonical,validate,makeReview,verifyState,nextState};
