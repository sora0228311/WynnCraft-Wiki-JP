"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),{sumFees,tradePlan}=require("../../docs/javascripts/item-cost-tools.js");
test("reroll explicit zero and total",()=>assert.equal(sumFees([0,10,20]),30));
for(const x of [[],[null],[NaN],[-1],[1.1],["1"],[Infinity],[Number.MAX_SAFE_INTEGER,1],Array(101).fill(0)])test("reroll rejects "+String(x).slice(0,30),()=>assert.equal(sumFees(x),null));
test("trade profit",()=>assert.deepEqual(tradePlan(2,10,20,3,2),{purchase:20,gross:40,total:25,net:15}));
test("trade loss and zero",()=>{assert.equal(tradePlan(1,10,0,0,0).net,-10);assert.equal(tradePlan(1,0,0,0,0).net,0);});
for(let i=0;i<5;i++)for(const x of [null,-1,1.2,"2",Infinity,NaN])test("trade invalid field "+i+" "+String(x),()=>{const a=[2,10,20,3,2];a[i]=x;assert.equal(tradePlan(...a),null);});
test("trade zero count and overflow",()=>{assert.equal(tradePlan(0,1,1,0,0),null);assert.equal(tradePlan(2,Number.MAX_SAFE_INTEGER,1,0,0),null);assert.equal(tradePlan(1,Number.MAX_SAFE_INTEGER,1,1,0),null);});
test("source unchanged",()=>{const a=[0,1];sumFees(a);assert.deepEqual(a,[0,1]);});
