"use strict";
const {test}=require("node:test"),A=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),B=require("../../docs/javascripts/class-builds.js");
const root=path.resolve(__dirname,"../.."),ag=fs.readFileSync(path.join(root,"AGENTS.md"),"utf8");
const topics=t=>ag.split("### "+t+"（決定済み）")[1].split(/\n### /)[0].match(/^- .+$/gm).map(x=>x.slice(2));
for(const [cl,ars] of B.config.classes){
 const slug=cl.toLowerCase(),md=fs.readFileSync(path.join(root,"docs/classes",slug,"index.md"),"utf8");
 test(cl+" class headings",()=>{for(const t of topics("職業ページの共通構成"))A.ok(md.includes("## "+t+"\n"));A.ok(md.includes('data-class-name="'+cl+'"'));});
 for(const ar of ars){const p=fs.readFileSync(path.join(root,"docs/classes",slug,ar.toLowerCase().replaceAll(" ","-")+".md"),"utf8");test(ar+" archetype headings",()=>{for(const t of topics("アーキタイプページの共通構成"))A.ok(p.includes("### "+t+"\n"));A.equal((p.match(/data-class-catalogue=/g)||[]).length,2);A.ok(p.includes('data-archetype-name="'+ar+'"'));});}
}
const fact=value=>({state:"known",value}),ref=(datasetType,id)=>({datasetType,id}),make=(datasetType,id,english,facts={})=>({datasetType,id,names:{english,japanese:null,aliases:[]},facts:Object.fromEntries(Object.entries(facts).map(([k,v])=>[k,fact(v)])),verificationStatus:"verified",lifecycle:"current",gameVersion:{status:"known",value:"fixture"},spoilerExcluded:false});
const cl=make("classes","c","Archer"),ar=make("archetypes","a","Boltslinger",{class:ref("classes","c")}),w=make("weapons","w","Synthetic weapon",{rarity:"Mythic",requiredLevel:30,classes:[ref("classes","c")]}),ab=make("abilities","ab","Synthetic ability",{class:ref("classes","c"),archetypes:[ref("archetypes","a")],prerequisites:[]}),b=make("builds","b","Synthetic build",{class:ref("classes","c"),archetypes:[ref("archetypes","a")],levelBand:{min:1,max:30},purposes:["汎用ビルド"],equipment:[ref("weapons","w")],abilities:[ref("abilities","ab")],skillPoints:{}});
const rows=[cl,ar,w,ab,b],idx=new Map(rows.map(r=>[r.id,r]));
test("spec bands and purposes",()=>{A.equal(B.config.bands.length,6);A.deepEqual(B.config.purposes,topics("用途別ビルド"));});
for(const [q,n] of [[{className:"Archer"},1],[{className:"Mage"},0],[{archetype:"Boltslinger"},1],[{archetype:"Trapper"},0],[{band:"Lv.1～30"},1],[{band:"Lv.31～50"},0],[{purpose:"汎用ビルド"},1],[{purpose:"低予算ビルド"},0],[{mythic:true},1],[{query:"synthetic build",className:"Archer",mythic:true},1],[{query:"invalid"},0]])test("filter "+JSON.stringify(q),()=>A.equal(B.select(rows,"builds",q).length,n));
test("ability relation",()=>A.deepEqual(B.select(rows,"abilities",{className:"Archer",archetype:"Boltslinger"}),[ab]));
test("duplicate class name fails closed",()=>A.equal(B.select([...rows,{...cl,id:"other"}],"builds",{className:"Archer"}).length,0));
test("unverified weapon excluded",()=>A.equal(B.select(rows.map(x=>x===w?{...w,verificationStatus:"unverified"}:x),"builds",{mythic:true}).length,0));
test("missing weapon excluded",()=>A.equal(B.select(rows.filter(x=>x!==w),"builds",{mythic:true}).length,0));
test("missing slots not verified",()=>{let x=B.audit(b,idx);A.equal(x.state,"確認不足");A.equal(x.gameVerified,false);A.ok(x.unknown.some(s=>s.includes("ring")));});
test("level above band",()=>{let i=new Map(idx);i.set("w",{...w,facts:{...w.facts,requiredLevel:fact(31)}});A.equal(B.audit(b,i).state,"不一致あり");});
test("version mismatch",()=>{let i=new Map(idx);i.set("w",{...w,gameVersion:{status:"known",value:"other"}});A.ok(B.audit(b,i).issues.some(s=>s.includes("対応版不一致")));});
test("duplicate weapon slot",()=>A.ok(B.audit({...b,facts:{...b.facts,equipment:fact([ref("weapons","w"),ref("weapons","w")])}},idx).issues.some(s=>s.includes("枠数超過"))));
test("missing prerequisite",()=>{let i=new Map(idx);i.set("other",{...ab,id:"other"});i.set("ab",{...ab,facts:{...ab.facts,prerequisites:fact([ref("abilities","other")])}});A.ok(B.audit(b,i).issues.some(s=>s.includes("前提アビリティ")));});

test("missing SP and AP facts remain unknown",()=>{const x=B.audit(b,idx);A.ok(x.unknown.includes("SP配分未確認"));A.ok(x.unknown.includes("必要AP未確認"));});
