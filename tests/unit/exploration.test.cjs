"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),E=require("../../docs/javascripts/exploration-core.js");
const base={id:"a",name:"Synthetic A",type:"fixture",region:"fixture",source:"fixture",checkedAt:"2026-12-03",gameVersion:"fixture",x:-10,y:0,z:20};
const row=(patch={})=>({...base,...patch});
for(const [label,patch,expected] of [
 ["valid",{},true],["zero",{x:0,z:0},true],["extremes",{x:-30000000,z:30000000},true],
 ["outside",{x:30000001},false],["negative outside",{z:-30000001},false],["fraction",{x:1.2},false],["numeric string",{x:"1"},false],["missing",{z:undefined},false],["null",{z:null},false],["NaN",{x:NaN},false],
 ["infinite",{z:Infinity},false],["unverified",{verificationStatus:"unverified"},false],["unknown source",{source:"未確認"},false],["unknown version",{gameVersion:"unknown"},false],["bad day",{checkedAt:"2026-02-30"},false],["bad date",{checkedAt:"yesterday"},false]
])test("coordinate "+label,()=>assert.equal(E.coords(row(patch)),expected));
test("zero height is known",()=>assert.equal(E.height(row()),0));
test("missing height is unknown",()=>assert.equal(E.height(row({y:undefined})),null));
test("fractional height is unknown",()=>assert.equal(E.height(row({y:1.5})),null));
test("unverified height hidden",()=>assert.equal(E.height(row({verificationStatus:"unverified"})),null));
for(const v of [-1,1.1,NaN,Infinity,"2",null,undefined,9007199254740992])test("unknown level "+String(v),()=>assert.equal(E.level(v),null));
test("zero level retained",()=>assert.equal(E.level(0),0));
test("normal level retained",()=>assert.equal(E.level(50),50));
test("malformed root",()=>assert.equal(E.records({}),null));
test("limit",()=>assert.equal(E.records(Array(E.maxRecords+1).fill(base)),null));
test("duplicates including invalid duplicate excluded",()=>assert.deepEqual(E.records([base,row({name:""}),row({id:"b"} )]).map(r=>r.id),["b"]));
test("malformed boolean rejected",()=>assert.deepEqual(E.records([row({spoiler:"false"})]),[]));
test("no date rejected",()=>assert.deepEqual(E.records([row({checkedAt:null})]),[]));
test("manual target",()=>assert.deepEqual(E.target(row({progress:{kind:"manual"}})),{key:"wynnwiki:exploration:manual:v1",ids:["a"],edit:true}));
test("unverified target excluded",()=>assert.equal(E.target(row({verificationStatus:"unverified",progress:{kind:"manual"}})),null));
test("discovery target",()=>assert.deepEqual(E.target(row({progress:{kind:"discovery",id:"d"}})),{key:"wynnwiki:discovery:found:v1",ids:["d"],edit:true}));
const key="wynnwiki:quest:/WynnCraft-Wiki-JP/quests/fixture/:q:1";
const quest=(steps=["a","b"],k=key)=>({kind:"quest",key:k,steps});
test("quest is readonly",()=>assert.deepEqual(E.target(row({progress:quest(["b","a"])})),{key,ids:["a","b"],edit:false}));
for(const p of [quest([]),quest(["a","a"]),quest(["a:b"]),quest(["a"],key.replace(/1$/,"0")),quest(["a"],key.replace(/1$/,"01")),quest(["a"],"unrelated"),{kind:"discovery",id:""}])test("bad target "+JSON.stringify(p),()=>assert.equal(E.target(row({progress:p})),null));
test("duplicate discovery targets both excluded",()=>assert.equal(E.targets([row({progress:{kind:"discovery",id:"same"}}),row({id:"b",progress:{kind:"discovery",id:"same"}})]).size,0));
test("different step subsets of same quest do not count twice",()=>assert.equal(E.targets([row({progress:quest(["a"])}),row({id:"b",progress:quest(["b"])} )]).size,0));
test("distinct manual targets remain",()=>assert.equal(E.targets([row({progress:{kind:"manual"}}),row({id:"b",progress:{kind:"manual"}})]).size,2));
const route=[1,2,3].map(i=>row({id:String(i),route:"r",order:i,x:i*100,z:i*100}));
test("adjacent route segments",()=>assert.deepEqual(E.edges(route,route).map(x=>x.map(r=>r.id)),[["1","2"],["2","3"]]));
test("no skipping hidden middle",()=>assert.equal(E.edges(route,[route[0],route[2]]).length,0));
test("no connection to invalid coordinates",()=>assert.equal(E.edges([route[0],{...route[1],verificationStatus:"unverified"}],route).length,0));
test("ambiguous order never linked even if duplicate hidden",()=>assert.equal(E.edges([...route,{...route[1],id:"4",spoiler:true}],route).length,0));
test("nonpositive order invalid",()=>assert.equal(E.order(row({route:"r",order:0})),false));
test("single point centered",()=>assert.deepEqual(E.layout([base])(base),[360,220]));
test("empty layout",()=>assert.equal(E.layout([]),null));
test("extreme bounds finite",()=>{const pts=[row({x:-30000000,z:-30000000}),row({x:30000000,z:30000000})];const xy=E.layout(pts,32);assert.ok(pts.every(r=>xy(r).every(Number.isFinite)));});
test("pan is bounded",()=>{assert.equal(E.clampPan(20000),12000);assert.equal(E.clampPan(-20000),-12000);assert.equal(E.clampPan(NaN),0);});
