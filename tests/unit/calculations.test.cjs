"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {load,functions}=require("./browser-functions.cjs"),f=require("./calculations.fixture.json");
const fn=Object.fromEntries(Object.keys(functions).map(k=>[k,load(k)]));
const {wikiRollPercent:roll,endgameEfficiency:combat,professionLevelPlan:level,recipeStockPlan:stock,professionBoostEstimate:boost,professionMoneyPlan:money,professionEfficiency:eff,explorationTravelEstimate:travel}=fn;
const near=(a,b)=>assert.ok(typeof a==="number"&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)),String(a)+" != "+b);
const caseOf=(name,func)=>test(name,func);
const cases=(prefix,rows,func)=>rows.forEach(([name,args,expected])=>caseOf(prefix+" / "+name,()=>assert.deepEqual(func(...args),expected)));
caseOf("fixture purpose",()=>assert.equal(f.purpose,"test_fixture"));
cases("roll",[
 ["ascending minimum",[0,100,0],0],["ascending maximum",[0,100,100],100],
 ["ascending midpoint",[10,30,20],50],["reversed range",[40,-20,10],50],
 ["negative range",[-50,-10,-40],25],["zero width",[2,2,2],null],
 ["outside below",[0,10,-1],null],["outside above",[10,0,11],null],
 ["missing",[null,10,5],null],["string",["0",10,5],null],["NaN",[0,10,NaN],null],
 ["Infinity",[0,Infinity,5],null],["arithmetic overflow",[-Number.MAX_VALUE,Number.MAX_VALUE,Number.MAX_VALUE],null]
],roll);
caseOf("combat / success rate, all-attempt average, separate success average, hourly net",()=>{
 const v=combat(f.combat);assert.deepEqual({rate:v.rate,average:v.average,clearAverage:v.clearAverage,clearsPerHour:v.clearsPerHour,xpPerAttempt:v.xpPerAttempt,xpPerHour:v.xpPerHour,cost:v.cost,net:v.net,netPerHour:v.netPerHour,itemsPerHour:v.itemsPerHour,trials:v.trials,expectedClears:v.expectedClears,projectedNet:v.projectedNet},{rate:75,average:10,clearAverage:8,clearsPerHour:4.5,xpPerAttempt:200,xpPerHour:1200,cost:60,net:340,netPerHour:510,itemsPerHour:18,trials:3,expectedClears:2.25,projectedNet:255});
});
for(const [k,v] of [["attempts",0],["attempts",1.5],["attempts",Number.MAX_SAFE_INTEGER+1],["successes",-1],["successes",5],["successes",1.1],["totalMinutes",0],["totalMinutes",-1],["totalMinutes","40"],["totalMinutes",Infinity]])caseOf("combat / invalid "+k+" "+String(v),()=>assert.equal(combat({...f.combat,[k]:v}),null));
caseOf("combat / zero successes is valid",()=>{const r=combat({...f.combat,successes:0,successMinutes:0,xp:0,revenue:0,items:0});assert.equal(r.rate,0);assert.equal(r.clearAverage,null);assert.equal(r.clearsPerHour,0);assert.equal(r.net,-60);assert.equal(r.xpPerHour,0);});
caseOf("combat / unavailable inputs not converted to zero",()=>{const r=combat({...f.combat,xp:null,revenue:null,entry:null,plannedMinutes:null});for(const k of ["xpPerHour","revenuePerHour","cost","net","netPerHour","trials","projectedNet"])assert.equal(r[k],null,k);});
caseOf("combat / invalid success-only duration",()=>assert.equal(combat({...f.combat,successMinutes:41}).clearAverage,null));
caseOf("combat / zero planned time",()=>{const r=combat({...f.combat,plannedMinutes:0});assert.equal(r.trials,0);assert.equal(r.projectedXP,0);});
caseOf("combat / overflow rejected instead of nonfinite outputs",()=>{const r=combat({...f.combat,totalMinutes:Number.MIN_VALUE,entry:Number.MAX_VALUE,other:Number.MAX_VALUE,xp:Number.MAX_VALUE});assert.equal(r.average,null);assert.equal(r.cost,null);assert.equal(r.xpPerHour,null);assert.equal(r.trials,null);assert.ok(Object.values(r).every(v=>v===null||Number.isFinite(v)));});
caseOf("level / ceil actions, quantities, time, total cost",()=>assert.deepEqual(level(f.level,f.materials),{remaining:230,actions:5,time:10,cost:90,materials:[10,5]}));
caseOf("level / reached target",()=>assert.deepEqual(level({...f.level,target:2,goal:100},f.materials),{remaining:0,actions:0,time:0,cost:0,materials:[0,0]}));
for(const [k,v] of [["current",0],["target",1],["start",-1],["next",100],["goal",199],["progress",100],["progress",null],["target",2.5]])caseOf("level / invalid "+k+" "+String(v),()=>assert.equal(level({...f.level,[k]:v},f.materials),null));
caseOf("level / zero action XP unknown actions",()=>assert.deepEqual(level({...f.level,xp:0},f.materials),{remaining:230,actions:null,time:null,cost:null,materials:[null,null]}));
caseOf("level / no known price",()=>{const r=level(f.level,[{count:2,price:null}]);assert.equal(r.cost,null);assert.deepEqual(r.materials,[10]);});
caseOf("level / unsafe action count",()=>assert.equal(level({...f.level,xp:Number.MIN_VALUE},f.materials).actions,null));
caseOf("level / unsafe quantity and cost",()=>{const r=level(f.level,[{count:Number.MAX_SAFE_INTEGER,price:1}]);assert.deepEqual(r.materials,[null]);assert.equal(r.cost,null);});
caseOf("stock / total and additional purchase differ",()=>assert.deepEqual(stock(3,2,f.stock),{details:[{total:6,short:3},{total:3,short:0}],gross:57,purchase:21}));
caseOf("stock / zero cost, enough stock, no unknown price needed for purchase",()=>assert.deepEqual(stock(1,0,[{need:1,owned:1,price:null}]),{details:[{total:1,short:0}],gross:null,purchase:0}));
for(const x of [0,-1,1.5,null,Number.MAX_SAFE_INTEGER+1])caseOf("stock / invalid count "+x,()=>assert.equal(stock(x,0,f.stock),null));
caseOf("stock / empty recipe",()=>assert.equal(stock(1,0,[]),null));
caseOf("stock / missing owned",()=>assert.equal(stock(1,0,[{need:2,owned:null,price:1}]).purchase,null));
caseOf("stock / unsafe material product",()=>assert.deepEqual(stock(2,0,[{need:Number.MAX_SAFE_INTEGER,owned:0,price:1}]),{details:[{total:null,short:null}],gross:null,purchase:null}));
caseOf("boost / additive scenario",()=>{const r=boost(100,[20,30],"add");near(r.total,50);near(r.xp,150);});
caseOf("boost / multiplicative scenario",()=>{const r=boost(100,[20,30],"multiply");near(r.total,56);near(r.xp,156);});
caseOf("boost / zero base",()=>assert.deepEqual(boost(0,[0],"add"),{total:0,xp:0}));
caseOf("boost / negative 100% multiplier",()=>assert.deepEqual(boost(10,[-100],"multiply"),{total:-100,xp:0}));
cases("boost",[
 ["negative base",[-1,[10],"add"],null],["missing base",[null,[10],"add"],null],["empty bonuses",[10,[],"add"],null],
 ["unknown bonus",[10,[null],"add"],null],["invalid mode",[10,[10],"other"],null],["below -100 multiply",[10,[-101],"multiply"],null],["negative total multiplier",[10,[-101],"add"],null],["overflow",[Number.MAX_VALUE,[100],"add"],null]
],boost);
caseOf("money / fee, net, rates and target time",()=>assert.deepEqual(money(f.money),{gross:200,fee:10,net:90,hourly:180,grossHourly:400,margin:45,breakEven:11,remaining:180,goalTime:1,payback:0.5}));
caseOf("money / zero margin denominator",()=>{const r=money({...f.money,price:0});assert.equal(r.gross,0);assert.equal(r.net,-100);assert.equal(r.margin,null);assert.equal(r.goalTime,"unreachable");});
caseOf("money / target already reached",()=>assert.equal(money({...f.money,balance:300,minutes:null}).goalTime,0));
caseOf("money / invalid 100% rate",()=>{const r=money({...f.money,rate:100});assert.equal(r.fee,null);assert.equal(r.net,null);assert.equal(r.breakEven,null);});
caseOf("money / zero fee and cost",()=>assert.equal(money({...f.money,rate:0,cost:0}).net,200));
caseOf("money / zero duration",()=>assert.equal(money({...f.money,minutes:0}).hourly,null));
caseOf("money / unknown price",()=>assert.equal(money({...f.money,price:null}).gross,null));
caseOf("money / invalid quantity",()=>assert.equal(money({...f.money,quantity:1.5}).gross,null));
caseOf("money / overflow",()=>assert.equal(money({...f.money,price:Number.MAX_VALUE}).gross,null));
caseOf("efficiency / total time and ratios",()=>assert.deepEqual(eff(f.efficiency),{time:30,actions:24,items:48,xp:600,cost:120,xpAction:25,xpCost:5}));
caseOf("efficiency / zero cost distinct",()=>assert.equal(eff({...f.efficiency,cost:0}).xpCost,"no-cost"));
caseOf("efficiency / zero total time",()=>assert.equal(eff({...f.efficiency,active:0,extra:0}).time,null));
caseOf("efficiency / zero actions",()=>assert.equal(eff({...f.efficiency,actions:0}).xpAction,null));
caseOf("efficiency / zero XP",()=>assert.equal(eff({...f.efficiency,xp:0}).xp,0));
caseOf("efficiency / missing extra time",()=>assert.equal(eff({...f.efficiency,extra:null}).time,null));
caseOf("efficiency / invalid fractional items",()=>assert.equal(eff({...f.efficiency,items:1.5}).items,null));
caseOf("efficiency / overflow",()=>assert.equal(eff({...f.efficiency,xp:Number.MAX_VALUE}).xp,null));
caseOf("travel / distance estimate and fees",()=>assert.deepEqual(travel(f.travel),{trip:70,totalSeconds:210,cost:26,items:12}));
caseOf("travel / measured trip",()=>assert.deepEqual(travel({...f.travel,mode:"measured",measured:50}),{trip:50,totalSeconds:150,cost:26,items:12}));
caseOf("travel / zero measured trip",()=>assert.equal(travel({...f.travel,mode:"measured",measured:0}).totalSeconds,0));
caseOf("travel / zero speed",()=>assert.equal(travel({...f.travel,speed:0}).trip,null));
caseOf("travel / unknown mode",()=>assert.equal(travel({...f.travel,mode:"bad"}).trip,null));
caseOf("travel / invalid count",()=>assert.deepEqual(travel({...f.travel,count:0}),{trip:70,totalSeconds:null,cost:null,items:null}));
caseOf("travel / unknown cost",()=>assert.equal(travel({...f.travel,fee:null}).cost,null));
caseOf("travel / unsafe quantity",()=>assert.equal(travel({...f.travel,items:Number.MAX_SAFE_INTEGER}).items,null));
caseOf("travel / overflow distance division",()=>assert.equal(travel({...f.travel,distance:Number.MAX_VALUE,speed:Number.MIN_VALUE}).trip,null));
caseOf("fixture unchanged by all calls",()=>{const before=structuredClone(f);combat(f.combat);level(f.level,f.materials);stock(3,2,f.stock);money(f.money);eff(f.efficiency);travel(f.travel);assert.deepEqual(f,before);});
