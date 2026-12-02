import { idOK } from './id-integrity.mjs';

function norm(s){return typeof s==="string"?s.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase().replace(/[\u30a1-\u30f6]/gu,c=>String.fromCharCode(c.charCodeAt(0)-0x60)):"";}

function nonblank(s){return typeof s==="string"&&s.trim().length>0;}

function canonical(x){if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";if(x!==null&&typeof x==="object")return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";return JSON.stringify(x);}

function translationTargets(r){return r.references.filter(x=>x.relation==="translation_of");}

function validateTranslations(datasets,types){
 const errors=[],warnings=[],err=(code,id,message)=>errors.push({code,id,message}),warn=(code,id,message)=>warnings.push({code,id,message});
 const index=new Map(),seenTypes=new Set(),linked=new Map(),terms=new Map();let dictionary;
 if(!Array.isArray(datasets)||!Array.isArray(types)||types.length!==40||new Set(types).size!==40)return {ok:false,errors:[{code:"BAD_INPUT",message:"種別一覧またはデータセットが無効"}],warnings};
 for(const d of datasets){
  if(!d||!types.includes(d.datasetType)||d.schemaVersion!=="1.0.0"||!Array.isArray(d.records)||!["game_data","test_fixture"].includes(d.purpose)){err("BAD_DATASET","$","共通構造不正");continue;}
  if(seenTypes.has(d.datasetType))err("DUPLICATE_DATASET",d.datasetType,"種別重複");seenTypes.add(d.datasetType);
  if(d.datasetType==="translations")dictionary=d;
  for(const r of d.records){if(!r||!idOK(r.id,d.datasetType,types)){err("BAD_ID",r?.id,"不正ID");continue;}if(index.has(r.id))err("DUPLICATE_ID",r.id,"ID重複");else index.set(r.id,{r,d});}
 }
 if(new Set(datasets.map(d=>d?.purpose)).size>1)err("MIXED_PURPOSE","$","実データ・架空データ混在");
 if(!dictionary)return {ok:false,errors:[...errors,{code:"NO_DICTIONARY",message:"翻訳辞書がない"}],warnings};
 for(const r of dictionary.records){
  if(!r||!r.names||!Array.isArray(r.references)||!Array.isArray(r.sources)||!Array.isArray(r.protectedFields)||!r.approval||!r.facts){err("BAD_RECORD",r?.id,"共通構造不足");continue;}
  const n=r.names,id=r.id,status=n.japaneseStatus,translated=["official","reference","katakana"].includes(status);
  if(n.englishStatus!=="known"||!nonblank(n.english))err("ENGLISH_REQUIRED",id,"正式英語名称が必要");
  if(!["official","reference","katakana","untranslated","unknown","not_applicable"].includes(status)||(translated?!nonblank(n.japanese):n.japanese!==null))err("BAD_TRANSLATION_STATUS",id,"訳区分と訳語の値が不一致");
  if(n.reading!==null&&(!nonblank(n.reading)||!/^[\p{Script=Hiragana}\p{Script=Katakana}ー・\s]+$/u.test(n.reading)))err("BAD_READING",id,"読み仮名は仮名で記録");
  if(!Array.isArray(n.aliases)||n.aliases.some(x=>!nonblank(x))){err("BAD_ALIASES",id,"別名の形式不正");continue;}
  const aliasSet=new Set();for(const alias of n.aliases){const k=norm(alias);if(aliasSet.has(k)||[norm(n.english),norm(n.japanese)].includes(k))warn("ALIAS_VARIANT",id,"重複・表記揺れの別名: "+alias);aliasSet.add(k);}
  const category=r.facts.category,context=r.facts.context;
  if(category?.state!=="known"||category?.valueType!=="text"||!types.includes(category.value)||category.value==="translations")err("BAD_CATEGORY",id,"分類は翻訳以外の既存39種別");
  if(context?.state!=="known"||context?.valueType!=="text"||!nonblank(context.value))err("BAD_CONTEXT",id,"同名異義語を区別する文脈が必要");
  const evidence=r.facts.translationEvidence;
  if(translated){
   if(evidence?.state!=="known"||evidence?.valueType!=="text"||!nonblank(evidence.value)||!Array.isArray(evidence.sourceIds)||!evidence.sourceIds.length||!nonblank(evidence.verifiedOn))err("MISSING_TRANSLATION_EVIDENCE",id,"訳語自体の出典・確認日・根拠が必要");
   if(status==="official"&&!(evidence?.basis==="official"&&evidence.sourceIds?.some(sid=>r.sources.some(s=>s.id===sid&&(["official_site","official_api","official_other"].includes(s.kind)||(dictionary.purpose==="test_fixture"&&s.kind==="test_fixture"))))))err("OFFICIAL_EVIDENCE_REQUIRED",id,"公式日本語訳そのものの公式根拠が必要");
  }else if(!evidence||evidence.state==="known"||evidence.value!==null)err("UNTRANSLATED_EVIDENCE",id,"未翻訳等は確定訳語として扱わない");
  if(r.approval.status==="approved"&&!r.protectedFields.includes("names"))err("MISSING_PROTECTION",id,"承認済み名称全体を保護");
  if(dictionary.purpose==="game_data"&&(r.approval.status!=="approved"||r.sources.some(s=>s.kind==="test_fixture")))err("UNAPPROVED_GAME_DATA",id,"未承認・架空データ登録禁止");
  const targets=translationTargets(r);
  if(r.references.some(x=>x.relation!=="translation_of"))err("BAD_TRANSLATION_RELATION",id,"翻訳辞書の関連はtranslation_ofのみ");
  for(const ref of targets){
   const target=index.get(ref.id);
   if(!idOK(ref.id,ref.datasetType,types)||ref.datasetType==="translations"||!target||target.d.datasetType!==ref.datasetType){err("INVALID_TARGET",id,"翻訳対象が存在しないか種別不一致");continue;}
   if(category?.value!==ref.datasetType)err("CATEGORY_MISMATCH",id,"用語分類と参照先種別不一致");
   if(linked.has(ref.id))err("DUPLICATE_TARGET",id,"同じ対象への翻訳重複: "+ref.id);else linked.set(ref.id,id);
   if(canonical(target.r.names)!==canonical(n))err("NAME_MISMATCH",id,"翻訳対象と辞書のnamesが不一致。変更候補として確認");
  }
  const key=JSON.stringify([category?.value,norm(n.english),norm(context?.value)]);
  if(terms.has(key))err("DUPLICATE_TERM",id,"同一分類・英語名・文脈の重複: "+terms.get(key));else terms.set(key,id);
 }
 return {ok:errors.length===0,errors,warnings,counts:{terms:dictionary.records.length,linkedTargets:linked.size}};
}

function searchTranslations(dictionary,query,filters={}){
 const q=norm(query);return dictionary.records.filter(r=>{
  if(filters.category&&r.facts.category?.value!==filters.category)return false;
  if(filters.status&&r.names.japaneseStatus!==filters.status)return false;
  if(filters.approvedOnly&&r.approval.status!=="approved")return false;
  return !q||[r.id,r.names.english,r.names.japanese,r.names.reading,...r.names.aliases,...translationTargets(r).map(x=>x.id)].some(s=>norm(s).includes(q));
 }).map(r=>({id:r.id,names:r.names,category:r.facts.category?.value,context:r.facts.context?.value,approval:r.approval.status,targets:translationTargets(r)}));
}

function displayName(n){const english=n.english??"英語名未確認";const labels={official:"",reference:"・参考訳",katakana:"・カタカナ表記"};return ["official","reference","katakana"].includes(n.japaneseStatus)&&nonblank(n.japanese)?english+"（"+n.japanese+labels[n.japaneseStatus]+"）":english+"（"+({untranslated:"未翻訳",unknown:"未確認",not_applicable:"対象外"}[n.japaneseStatus]??"未確認")+"）";}

function compareTranslationProtection(previous,current){
 const errors=[],changes=[],old=new Map(previous.records.map(r=>[r.id,r])),now=new Map(current.records.map(r=>[r.id,r]));
 for(const [id,r] of old){
  const next=now.get(id),locked=r.approval.status==="approved"||r.protectedFields.includes("names");
  if(!next){errors.push({code:"TERM_REMOVED",id});continue;}
  const fields=["names","approval","protectedFields","references","sources","facts","gameVersion","verifiedOn","verificationStatus","lifecycle","origin"];
  const changed=fields.filter(k=>canonical(r[k])!==canonical(next[k]));
  if(changed.length)changes.push({id,fields:changed});
  if(locked&&changed.length)errors.push({code:"PROTECTED_TRANSLATION_CHANGE",id,fields:changed});
  if(next.revision<r.revision||(changed.length&&next.revision===r.revision))errors.push({code:"REVISION_REQUIRED",id});
 }
 for(const id of now.keys())if(!old.has(id))changes.push({id,fields:["new"]});
 return {ok:errors.length===0,errors,changes};
}
export {validateTranslations,searchTranslations,displayName,compareTranslationProtection};
