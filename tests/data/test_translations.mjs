import {readFileSync} from "node:fs";
import {validateTranslations,searchTranslations,displayName,compareTranslationProtection} from "../../scripts/data/translations.mjs";
const types=JSON.parse(readFileSync(new URL("../../data/dataset-types.json",import.meta.url),"utf8")).types.map(x=>x.key);
const fixture=JSON.parse(readFileSync(new URL("./common.fixture.json",import.meta.url),"utf8"));
function runTests(types,fixture){
 const clone=x=>JSON.parse(JSON.stringify(x)),uid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),cases=[],check=(name,ok)=>{if(!ok)throw Error("FAIL "+name);cases.push(name);};
 const base=clone(fixture.records[0]),fact=(value,basis="manual")=>({...base.facts.zero,valueType:"text",value,basis}),make=(category="weapons",i=1)=>{
  const r=clone(base);r.id="translations:"+uid(i);r.names={english:"Synthetic Term",englishStatus:"known",japanese:"架空用語",japaneseStatus:"reference",reading:"かくうようご",aliases:["カクウ","Old Term"]};r.facts={category:fact(category),context:fact("fixture "+i),translationEvidence:fact("synthetic translation")};r.references=[];r.protectedFields=[];return r;};
 const ds=records=>({...clone(fixture),datasetType:"translations",records});
 for(const type of types.filter(t=>t!=="translations"))check("分類 "+type,validateTranslations([ds([make(type)])],types).ok);
 const term=make(),target=clone(base);target.id="weapons:"+uid(99);target.names=clone(term.names);term.references=[{datasetType:"weapons",id:target.id,relation:"translation_of"}];const data=[ds([term]),{...clone(fixture),records:[target]}];const rec=d=>d[0].records[0];
 check("ID連携",validateTranslations(data,types).ok&&validateTranslations(data,types).counts.linkedTargets===1);
 check("英語検索",searchTranslations(data[0],"ＳＹＮＴＨＥＴＩＣ").length===1);
 check("日本語検索",searchTranslations(data[0],"架空").length===1);
 check("読み仮名検索",searchTranslations(data[0],"カクウヨウゴ").length===1);
 check("別名検索",searchTranslations(data[0],"old term").length===1);
 check("対象ID検索",searchTranslations(data[0],target.id).length===1);
 check("分類絞り込み",searchTranslations(data[0],"",{category:"classes"}).length===0);
 check("承認絞り込み",searchTranslations(data[0],"",{approvedOnly:true}).length===0);
 check("参考訳表示",displayName(term.names).includes("参考訳"));
 const mutate=(name,fn,code)=>{const d=clone(data);fn(d);const res=validateTranslations(d,types);check(name,!res.ok&&res.errors.some(x=>x.code===code));};
 mutate("参照切れ",d=>d.pop(),"INVALID_TARGET");
 mutate("訳語不一致",d=>d[1].records[0].names.japanese="別名","NAME_MISMATCH");
 mutate("ID重複",d=>d[0].records.push(clone(rec(d))),"DUPLICATE_ID");
 mutate("対象重複",d=>{const r=clone(rec(d));r.id="translations:"+uid(3);d[0].records.push(r);},"DUPLICATE_TARGET");
 mutate("用語重複",d=>{const r=clone(rec(d));r.id="translations:"+uid(3);r.references=[];r.names.english="Ｓｙｎｔｈｅｔｉｃ Term";d[0].records.push(r);},"DUPLICATE_TERM");
 mutate("公式根拠不足",d=>rec(d).names.japaneseStatus="official","OFFICIAL_EVIDENCE_REQUIRED");
 mutate("未翻訳に訳語",d=>rec(d).names.japaneseStatus="untranslated","BAD_TRANSLATION_STATUS");
 mutate("読み仮名不正",d=>rec(d).names.reading="漢字","BAD_READING");
 mutate("承認保護漏れ",d=>rec(d).approval.status="approved","MISSING_PROTECTION");
 mutate("根拠欠落",d=>delete rec(d).facts.translationEvidence,"MISSING_TRANSLATION_EVIDENCE");
 mutate("分類不一致",d=>rec(d).facts.category.value="classes","CATEGORY_MISMATCH");
 let d=clone(data);rec(d).names.aliases.push("かくう");d[1].records[0].names=clone(rec(d).names);check("別名揺れ警告",validateTranslations(d,types).ok&&validateTranslations(d,types).warnings.some(x=>x.code==="ALIAS_VARIANT"));
 d=clone(data);rec(d).names.japaneseStatus="official";rec(d).facts.translationEvidence.basis="official";d[1].records[0].names=clone(rec(d).names);check("架空公式根拠例",validateTranslations(d,types).ok&&displayName(rec(d).names)==="Synthetic Term（架空用語）");
 for(const status of ["untranslated","unknown","not_applicable"]){d=clone(data);rec(d).names.japaneseStatus=status;rec(d).names.japanese=null;rec(d).facts.translationEvidence={...base.facts.missing,valueType:"text"};d[1].records[0].names=clone(rec(d).names);check(status,validateTranslations(d,types).ok);}
 d=clone(data);rec(d).names.japaneseStatus="katakana";d[1].records[0].names=clone(rec(d).names);check("カタカナ訳",validateTranslations(d,types).ok&&displayName(rec(d).names).includes("カタカナ表記"));
 const locked=clone(data[0]);locked.records[0].approval={status:"approved",approvedOn:"2026-12-03",evidence:"synthetic approval"};locked.records[0].protectedFields=["names"];
 check("変更なし許可",compareTranslationProtection(locked,clone(locked)).ok);
 for(const field of ["names","approval","protectedFields","references","sources","facts"]){const next=clone(locked);const r=next.records[0];if(field==="names")r.names.japanese="変更候補";else if(field==="approval")r.approval.status="unapproved";else if(field==="protectedFields")r.protectedFields=[];else if(field==="references")r.references=[];else if(field==="sources")r.sources=[];else r.facts.translationEvidence.value="changed";r.revision++;check("保護 "+field,!compareTranslationProtection(locked,next).ok);}
 check("削除拒否",!compareTranslationProtection(locked,{...locked,records:[]}).ok);
 const next=clone(data[0]);next.records[0].names.japanese="更新候補";check("改訂漏れ",!compareTranslationProtection(data[0],next).ok);next.records[0].revision++;check("未承認候補比較",compareTranslationProtection(data[0],next).ok);
 check("空辞書",validateTranslations([ds([])],types).ok);
 return cases;
}
const cases=runTests(types,fixture);
const dictionary=JSON.parse(readFileSync(new URL("../../data/datasets/translations.json",import.meta.url),"utf8"));
if(!validateTranslations([dictionary],types).ok||dictionary.records.length!==0)throw Error("initial empty dictionary invalid");
for(const n of cases)console.log("PASS "+n);
console.log(cases.length+" logic cases passed; empty repository dictionary checked");
