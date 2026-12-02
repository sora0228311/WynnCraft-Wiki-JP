function object(x){return x!==null&&typeof x==="object"&&!Array.isArray(x);}

function uuidOK(uuid){return typeof uuid==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(uuid);}

function makeId(type,uuid,types){if(!types.includes(type)||!uuidOK(uuid))throw Error("無効な種別またはUUID v4");return type+":"+uuid;}

function idOK(id,type,types){return typeof id==="string"&&types.includes(type)&&id.startsWith(type+":")&&uuidOK(id.slice(type.length+1));}

function canonical(x){if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";if(object(x))return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";return JSON.stringify(x);}

function normalizeName(s){return typeof s==="string"?s.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase():"";}

function validateIntegrity(datasets,types,options={}){
 const errors=[],warnings=[],index=new Map(),datasetIndex=new Map(),names=new Map(),pending=[];
 const add=(list,code,path,message)=>list.push({code,path,message});
 const fail=(code,path,message)=>add(errors,code,path,message),warn=(code,path,message)=>add(warnings,code,path,message);
 const result=()=>({ok:errors.length===0,errors,warnings,counts:{datasets:datasetIndex.size,records:index.size,references:pending.length}});
 if(!Array.isArray(types)||types.length!==40||new Set(types).size!==40||types.some(x=>typeof x!=="string")){fail("TYPE_CATALOG","$","40種別の一覧が無効");return result();}
 if(!Array.isArray(datasets)||!datasets.length){fail("NO_DATASETS","$","検証対象データセットなし");return result();}
 const purposes=new Set();
 function ref(value,path,relationRequired=false){
  if(!object(value)||!idOK(value.id,value.datasetType,types)||(relationRequired&&(typeof value.relation!=="string"||!value.relation.trim()))){fail("BAD_REFERENCE",path,"参照種別とIDの形式・接頭辞・関連種別を確認");return;}
  pending.push({value,path});
 }
 function nested(value,path){
  if(Array.isArray(value)){value.forEach((v,i)=>nested(v,path+"["+i+"]"));return;}
  if(!object(value))return;
  if(Object.hasOwn(value,"datasetType")&&Object.hasOwn(value,"id")){
   if(Object.keys(value).some(k=>!["datasetType","id"].includes(k))){fail("BAD_NESTED_REFERENCE",path,"入れ子の参照オブジェクトはdatasetTypeとidのみ");return;}
   ref(value,path);return;
  }
  for(const [key,v] of Object.entries(value))nested(v,path+"."+key);
 }
 for(let di=0;di<datasets.length;di++){
  const d=datasets[di],dp="datasets["+di+"]";
  if(!object(d)||d.schemaVersion!=="1.0.0"||!types.includes(d.datasetType)||!Array.isArray(d.records)||!["game_data","test_fixture"].includes(d.purpose)){fail("BAD_DATASET",dp,"共通構造・種別・用途が無効");continue;}
  purposes.add(d.purpose);
  if(datasetIndex.has(d.datasetType))fail("DUPLICATE_DATASET",dp,"同一種別のデータセットが複数");else datasetIndex.set(d.datasetType,d);
  for(let ri=0;ri<d.records.length;ri++){
   const r=d.records[ri],rp=dp+".records["+ri+"]";
   if(!object(r)||!idOK(r.id,d.datasetType,types)||!Number.isInteger(r.revision)||r.revision<1){fail("BAD_ID",rp,"種別付きUUID v4または改訂番号が無効");continue;}
   if(index.has(r.id))fail("DUPLICATE_ID",rp,r.id+" が重複");else index.set(r.id,{record:r,type:d.datasetType,path:rp});
   if(!object(r.names)||!Array.isArray(r.sources)||!Array.isArray(r.references)||!object(r.facts)){fail("BAD_RECORD",rp,"名称・出典・関連参照・factsの構造が不足");continue;}
   for(const lang of ["english","japanese"]){
    const name=normalizeName(r.names[lang]);if(!name)continue;
    const k=d.datasetType+"|"+lang+"|"+name,prev=names.get(k);
    if(prev&&prev!==r.id)warn("SAME_NAME",rp+".names."+lang,"同名候補（別ID）: "+prev+" / "+r.id);else names.set(k,r.id);
   }
   const sources=new Set();
   for(let si=0;si<r.sources.length;si++){
    const s=r.sources[si],sp=rp+".sources["+si+"]";
    if(!object(s)||typeof s.id!=="string"||!s.id.trim()){fail("BAD_SOURCE_ID",sp,"出典IDが無効");continue;}
    if(sources.has(s.id))fail("DUPLICATE_SOURCE_ID",sp,"レコード内の出典IDが重複");sources.add(s.id);
   }
   r.references.forEach((v,i)=>ref(v,rp+".references["+i+"]",true));
   for(const [key,f] of Object.entries(r.facts)){
    const fp=rp+".facts."+key;
    if(!object(f)||!Array.isArray(f.sourceIds)){fail("BAD_FACT",fp,"factsの構造が不足");continue;}
    if(new Set(f.sourceIds).size!==f.sourceIds.length)fail("DUPLICATE_FACT_SOURCE",fp,"factsの出典IDが重複");
    for(const sid of f.sourceIds)if(!sources.has(sid))fail("MISSING_SOURCE",fp,"出典IDが存在しない: "+String(sid));
    if(f.state==="known"){
     if(f.valueType==="reference")ref(f.value,fp+".value");
     else if(["list","object"].includes(f.valueType))nested(f.value,fp+".value");
    }
   }
  }
 }
 if(purposes.size>1)fail("MIXED_PURPOSE","$","実データと架空データを混在させない");
 if(options.requireAllTypes&&types.some(type=>!datasetIndex.has(type)))fail("MISSING_DATASET","$","不足種別: "+types.filter(type=>!datasetIndex.has(type)).join(", "));
 for(const {value,path} of pending){
  if(!datasetIndex.has(value.datasetType)){fail("MISSING_TARGET_DATASET",path,"参照先種別が未読込: "+value.datasetType);continue;}
  const target=index.get(value.id);
  if(!target||target.type!==value.datasetType){fail("MISSING_TARGET",path,"参照先IDが存在しない: "+value.id);continue;}
  if(target.record.lifecycle==="obsolete")warn("OBSOLETE_TARGET",path,"旧情報への参照: "+value.id);
 }
 return result();
}

function compareSnapshots(previous,current,types){
 const before=validateIntegrity(previous,types),after=validateIntegrity(current,types),errors=[],warnings=[];
 const add=(code,path,message)=>errors.push({code,path,message});
 if(!before.ok||!after.ok){add("INVALID_SNAPSHOT","$","旧・新スナップショットの整合性検証が必要");return {ok:false,errors,warnings,before,after};}
 const old=new Map(previous.flatMap(d=>d.records.map(r=>[r.id,{r,d}]))),now=new Map(current.flatMap(d=>d.records.map(r=>[r.id,{r,d}]))),currentTypes=new Map(current.map(d=>[d.datasetType,d]));
 for(const d of previous){
  const n=currentTypes.get(d.datasetType);
  if(!n){add("DATASET_REMOVED",d.datasetType,"旧データセットが存在しない。削除・取得失敗を確認");continue;}
  if(d.purpose!==n.purpose)add("PURPOSE_CHANGED",d.datasetType,"旧・新データセットの用途が異なる");
 }
 for(const [id,{r,d}] of old){
  const next=now.get(id);
  if(!next){add("RECORD_REMOVED",id,"旧IDが消失。削除・種別移動・ID変更は承認後に別処理");continue;}
  if(next.r.revision<r.revision)add("REVISION_DECREASED",id,"レコード改訂番号が減少");
  else if(canonical(next.r)!==canonical(r)&&next.r.revision===r.revision)add("REVISION_NOT_INCREMENTED",id,"レコード変更時に改訂番号が増加していない");
 }
 return {ok:errors.length===0,errors,warnings,before,after,counts:{previous:old.size,current:now.size,added:[...now.keys()].filter(id=>!old.has(id)).length,removed:[...old.keys()].filter(id=>!now.has(id)).length}};
}

export {makeId, idOK, validateIntegrity, compareSnapshots};
