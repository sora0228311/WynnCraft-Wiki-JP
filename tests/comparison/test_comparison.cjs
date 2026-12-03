/* C-02 test: core, actual B-06 output and DOM against built site. */
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const ROOT=path.resolve(__dirname,"../.."),S=require(path.join(ROOT,"docs/javascripts/search-core.js")),C=require(path.join(ROOT,"docs/javascripts/comparison-core.js"));
let n=0;function check(label,ok){assert.ok(ok,label);n++;console.log("PASS",label);}
const id=(k,i)=>k+":00000000-0000-4000-8000-"+String(i).padStart(12,"0");
const ref=(k,i)=>({datasetType:k,id:id(k,i)});
const fact=(value,unit=null,basis="official",valueType=typeof value==="number"?"integer":typeof value==="string"?"text":Array.isArray(value)?"list":"object")=>({state:"known",valueType,value,unit,basis,sourceIds:["s1"],verifiedOn:"2026-12-03"});
const unknown=(state="unknown",valueType="integer")=>({state,valueType,value:null,unit:null,basis:null,sourceIds:[],verifiedOn:null});
const rec=(k,i,fields={})=>({id:id(k,i),datasetType:k,article:S.config.routes[k]+"/records/"+k+"/"+id(k,i).split(":")[1]+".md",names:{english:"Synthetic "+k+" "+i,japanese:"架空"+i,japaneseStatus:"reference",reading:"かくう"+i,aliases:["alias"+i]},tags:[],facts:{},references:[],sources:[{id:"s1",kind:"official_site",title:"Synthetic evidence"}],spoilerExcluded:false,verificationStatus:"verified",lifecycle:"current",gameVersion:{status:"known",value:"synthetic-version"},...fields});
const weapons=(i,v,extra={},fields={})=>rec("weapons",i,{facts:{weaponType:fact("Bow"),classes:fact([ref("classes",1)]),requiredLevel:fact(v,"Lv"),powderSlots:fact(0,"個"),...extra},...fields});
const projection=records=>({schemaVersion:1,records});
const raw=[rec("classes",1,{facts:{difficulty:fact(1),soloRating:unknown()}}),weapons(2,10),weapons(3,10),weapons(4,20),weapons(5,0),weapons(6,30,{requiredLevel:fact(30,"レベル")}),weapons(7,8,{requiredLevel:fact(8,"Lv","estimated")}),weapons(8,5,{requiredLevel:fact(5,null)}),weapons(9,5,{requiredLevel:unknown("not_applicable")}),weapons(10,10,{classes:fact([ref("classes",99)])}),weapons(11,10,{}, {gameVersion:{status:"unknown",value:null}}),weapons(12,10,{}, {lifecycle:"obsolete"}),weapons(13,10,{}, {gameVersion:{status:"known",value:"another-version"}}),weapons(14,10,{}, {verificationStatus:"partial"}),rec("builds",15,{facts:{ratings:fact({firepower:fact(1),overall:unknown(),invalid:fact(0)}),metrics:fact({dps:fact(123,"DPS","measured","number")})}}),rec("quests",16,{spoilerExcluded:true,facts:{requiredLevel:fact(99,"Lv")}}),rec("market-prices",17,{facts:{medianPrice:fact(10,"E"),priceType:fact("listing")}}),rec("leveling-spots",18,{facts:{xpPerHour:fact(100,"XP/h","measured")}})];
function logic(){
 const a=[{name:"B",id:"b",v:5},{name:"A",id:"a",v:5},{name:"C",id:"c",v:1},{name:"D",id:"d",v:null},{name:"Zero",id:"z",v:0}];
 check("strict five-point score rejects 0/6/string/fraction",C.score(1)===1&&C.score(5)===5&&[0,6,"1",1.5,null,NaN].every(x=>C.score(x)===null));
 check("stars distinguish lowest and unrated",C.stars(1)==="★☆☆☆☆"&&C.stars(5)==="★★★★★"&&C.stars(null)==="未評価");
 check("competition ties descending",C.rank(a,r=>r.v).map(x=>x.rank).join(",")==="1,1,3,4");
 check("competition ties ascending",C.rank(a,r=>r.v,true).map(x=>x.rank).join(",")==="1,2,3,3");
 check("equal rank deterministic by name and ID",C.rank(a,r=>r.v).map(x=>x.row.id).join(",")==="a,b,c,z");
 check("ranking leaves input untouched",a[0].id==="b"&&a.length===5);
 check("difference and percentages only with positive baseline",C.difference(10,15).delta===5&&C.difference(10,15).percent===50&&C.difference(0,5).percent===null&&C.difference(-2,5).percent===null&&C.difference(null,5)===null);
 check("overflow differences excluded",C.difference(-Number.MAX_VALUE,Number.MAX_VALUE)===null);
 check("selection maximum four, no duplicates, no cross-group",C.select([1,2,3,4],5,true,[1,2,3,4,5]).length===4&&C.select([1,2],2,true,[1,2]).length===2&&C.select([1,9],3,true,[1,2]).join(",")==="1"&&C.select([1,2],1,false,[1,2]).join(",")==="2");
 check("difficulty direction declared",C.difficulty("入手難易度")&&C.difficulty("鑑定値への依存度")&&!C.difficulty("火力性能"));
 const l=(v,units={},condition="同条件・理由")=>({values:{"HP（HP）":v},ratings:{score:1},units,condition,source:"出典"});
 const x=l(0),y=l(-5),z=l(1,{"HP（HP）":"E"});
 check("legacy explicit unit suffix and zero/negative retained",C.legacyUnit("HP（HP）",{})==="HP"&&C.legacyNumber(x,"HP（HP）",[x,y])===0&&C.legacyNumber(y,"HP（HP）",[x,y])===-5);
 check("legacy conflicting unit blocked for all group members",C.legacyNumber(x,"HP（HP）",[x,z])===null&&C.legacyNumber(z,"HP（HP）",[x,z])===null);
 check("declared unit conflicting with label rejected even if all rows have same declaration",C.legacyUnit("HP（HP）",{"HP（HP）":"E"})===null);
 check("placeholder comparison condition and evidence rejected",C.knownText("未確認")===null&&C.knownText("未記入")===null&&C.legacyRating(l(0,{},"未記入"),"score")===null);
 check("legacy undeclared unit cannot be compared",C.legacyNumber({values:{m:4},units:{}},"m",[{values:{m:4},units:{}}])===null);
 check("legacy rating requires reason and source",C.legacyRating(x,"score")===1&&C.legacyRating(l(0,{},""),"score")===null);
 const records=C.publicRecords(projection(raw)),idx=new Map(records.map(r=>[r.id,r])),gs=new Map(records.map(r=>[r.id,C.context(r,idx)])),w=i=>idx.get(id("weapons",i)),m=(i,k)=>C.metric(w(i),k,gs.get(w(i).id));
 check("public source metadata and intrinsic values retained",m(2,"requiredLevel").eligible&&m(2,"requiredLevel").source==="Synthetic evidence");
 check("public zero and exact source/date retained",m(5,"requiredLevel").value===0&&m(5,"requiredLevel").eligible&&m(5,"requiredLevel").date==="2026-12-03");
 check("unknown units and estimated values display but cannot rank",!m(8,"requiredLevel").eligible&&!m(7,"requiredLevel").eligible&&m(7,"requiredLevel").value===8);
 check("not applicable distinct",C.cell(m(9,"requiredLevel"))==="対象外");
 check("unresolved classification, unknown version and obsolete isolated",[10,11,12].every(i=>gs.get(w(i).id)===null));
 check("different game versions split",gs.get(w(2).id).key!==gs.get(w(13).id).key);
 check("partial verification not rankable",!m(14,"requiredLevel").eligible);
 const parts=C.partition(records.filter(r=>r.datasetType==="weapons"),"requiredLevel",gs);
 check("unit and version groups partitioned",parts.length===3&&parts.some(p=>p.unit==="Lv"&&p.rows.length===4)&&parts.some(p=>p.unit==="レベル"&&p.rows.length===1));
 const group=parts.find(p=>p.rows.length===4);
 check("public tied ranks and 0 retained",C.rank(group.rows,r=>C.metric(r,"requiredLevel",gs.get(r.id)).value).map(x=>x.rank+":"+x.value).join(",")==="1:20,2:10,2:10,4:0");
 const build=idx.get(id("builds",15)),b=(k)=>C.metric(build,k,gs.get(build.id));
 check("public valid rating displayed, not ranked without reason",C.cell(b("ratings.firepower")).includes("★☆☆☆☆")&&!b("ratings.firepower").eligible);
 check("public missing rating and invalid rating distinct",C.cell(b("ratings.overall"))==="未評価（未確認）"&&C.cell(b("ratings.invalid"))==="形式不正");
 check("no implicit rating average",!C.metricKeys(build).includes("overall"));
 check("measured DPS not rankable without conditions",!b("metrics.dps").eligible&&b("metrics.dps").value===123);
 check("spoiler details excluded and not rankable",C.metricKeys(idx.get(id("quests",16))).length===0&&gs.get(id("quests",16))===null);
 for(const [k,i,f] of [["market-prices",17,"medianPrice"],["leveling-spots",18,"xpPerHour"]]){const r=idx.get(id(k,i));check("context-sensitive metric not auto-ranked "+k,!C.metric(r,f,gs.get(r.id)).eligible);}
 check("unknown rating not 0",C.cell(C.metric(idx.get(id("classes",1)),"soloRating",gs.get(id("classes",1))))==="未評価（未確認）");
 check("malformed public projection refused",assert.throws(()=>C.publicRecords(projection([raw[0],raw[0]])))!==false);
 check("empty public projection accepted",C.publicRecords(projection([])).length===0);
}
function actual(file){
 const records=C.publicRecords(JSON.parse(fs.readFileSync(file,"utf8"))),idx=new Map(records.map(r=>[r.id,r]));
 check("actual B-06 projection all 40 types",records.length===40&&new Set(records.map(r=>r.datasetType)).size===40);
 check("actual B-06 projection spoiler protection",records.filter(r=>r.spoilerExcluded).every(r=>!C.metricKeys(r).length&&C.context(r,idx)===null));
 const weapon=records.find(r=>r.datasetType==="weapons"),v=C.metric(weapon,"requiredLevel",C.context(weapon,idx));
 check("actual projection known zero not mistaken for unknown",v.value===0&&v.state==="known");
 check("actual projection unknown/invalid comparison context no unsupported ranking",records.every(r=>!C.context(r,idx)||C.metricKeys(r).every(k=>!C.metric(r,k,C.context(r,idx)).eligible)));
}
async function domTests(site){
 const {JSDOM,VirtualConsole}=require("jsdom"),base="https://example.test/WynnCraft-Wiki-JP/",errors=[];
 const source=k=>fs.readFileSync(path.join(ROOT,"docs/javascripts/"+k+".js"),"utf8"),home=fs.readFileSync(path.join(site,"index.html"),"utf8");
 function dom(html){const vc=new VirtualConsole();vc.on("jsdomError",e=>errors.push(e.message));return new JSDOM(html,{url:base,runScripts:"outside-only",virtualConsole:vc});}
 function script(w,k){w.eval(source(k));}
 function change(w,e,v,type="change"){e.value=v;e.dispatchEvent(new w.Event(type,{bubbles:true}));}
 const wait=()=>new Promise(r=>setTimeout(r,30));
 async function start(payload,mode="ready"){
  const d=dom(home),w=d.window;let calls=0;w.fetch=async url=>{calls++;assert.equal(url,base+"assets/data/b06-records.json");if(mode==="missing")return {status:404,ok:false};if(mode==="error"&&calls===1)throw Error("offline");return {ok:true,status:200,json:async()=>payload};};
  script(w,"search-core");script(w,"comparison-core");const sc=w.document.createElement("script");sc.src=base+"javascripts/public-comparison.js";Object.defineProperty(w.document,"currentScript",{configurable:true,value:sc});script(w,"public-comparison");delete w.document.currentScript;w.document.dispatchEvent(new w.Event("DOMContentLoaded"));await wait();return {d,w,root:w.document.querySelector("[data-wiki-compare]"),calls:()=>calls};
 }
 let x=await start(projection(raw)),{w,root}=x;
 const control=t=>[...root.querySelectorAll("label")].find(l=>l.firstChild?.textContent===t)?.querySelector("select,input");
 check("actual built home initializes comparison once",root.dataset.compareReady==="1"&&x.calls()===1&&root.querySelectorAll(".quest-controls").length===1);
 change(w,control("データ種別"),"weapons");
 const group=control("比較条件（同一種別・ゲーム版）");
 const g=[...group.options].find(o=>o.textContent.includes("synthetic-version")&&!o.textContent.includes("単独表示"));change(w,group,g.value);
 change(w,control("ランキング指標"),"requiredLevel");
 check("public rank ties use explicit li values",Array.from(root.querySelectorAll("ol:first-of-type li")).some(li=>li.value===2)&&Array.from(root.querySelectorAll("ol:first-of-type li")).filter(li=>li.value===2).length===2);
 check("public unit groups independent",root.querySelectorAll("ol").length===2);
 const cbs=()=>[...root.querySelectorAll("input[type=checkbox]")];
 for(let i=0;i<4;i++)cbs()[i].click();
 check("public maximum four selections enforced",cbs().filter(c=>c.checked).length===4&&cbs().filter(c=>!c.checked).every(c=>c.disabled)&&root.querySelectorAll("thead th").length===5);
 cbs().find(c=>c.checked).click();check("public remove selection",root.querySelectorAll("thead th").length===4);
 check("public data links site-local",Array.from(root.querySelectorAll("a")).every(a=>a.href.startsWith(base)));
 change(w,control("比較対象検索"),"alias999","input");check("public compare search no match",root.textContent.includes("該当する比較対象なし"));
 [...root.querySelectorAll("button")].find(b=>b.textContent==="選択を解除").click();check("public selection reset",!root.querySelector("table")&&control("比較対象検索").value==="");
 change(w,control("データ種別"),"builds");check("group change resets selection",cbs().filter(c=>c.checked).length===0);
 cbs()[0].click();check("public rating display and contextual ranking refusal",root.textContent.includes("★☆☆☆☆")&&root.textContent.includes("順位対象外"));
 change(w,control("データ種別"),"quests");cbs()[0].click();check("public spoiler comparison only non-sensitive metadata",root.textContent.includes("詳細非掲載")&&!root.textContent.includes("99 Lv"));
 x.d.window.close();
 x=await start(projection([]));check("empty projection distinct",x.root.textContent.includes("0 件"));x.d.window.close();
 x=await start(projection([]),"missing");check("missing projection distinct",x.root.textContent.includes("未生成"));x.d.window.close();
 x=await start(projection([]),"error");check("network failure distinct",x.root.textContent.includes("失敗"));[...x.root.querySelectorAll("button")].find(b=>b.textContent==="再読み込み").click();await wait();check("retry works",x.calls()===2&&x.root.textContent.includes("0 件"));x.d.window.close();
 x=await start({schemaVersion:2,records:[]});check("invalid projection safely rejected",x.root.textContent.includes("失敗"));x.d.window.close();
 function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):e.name.endsWith(".html")?[path.join(dir,e.name)]:[]);}
 let count=0;
 for(const file of files(site)){
  const html=fs.readFileSync(file,"utf8");if(!html.includes("equipment-comparison"))continue;
  const d=dom(html),w=d.window,roots=[...w.document.querySelectorAll(".equipment-comparison")];
  if(roots.length){script(w,"search-core");script(w,"comparison-core");script(w,"chart-core");script(w,"equipment-comparison");w.document.dispatchEvent(new w.Event("DOMContentLoaded"));check("legacy comparison actual page "+path.relative(site,file),roots.every(r=>r.dataset.ready==="1"));count+=roots.length;}d.window.close();
 }
 check("existing category comparison widgets covered",count>=10);
 const d=dom('<div class="equipment-comparison" data-comparison-label="コンテンツ"><table><tbody></tbody></table></div>'),lw=d.window,lr=lw.document.querySelector(".equipment-comparison"),body=lr.querySelector("tbody");
 for(let i=0;i<6;i++){const tr=lw.document.createElement("tr");tr.dataset.ratings=JSON.stringify({"総合おすすめ度":i<2?5:i===2?1:0});tr.dataset.values=JSON.stringify({"利益（E）":i,"HP（HP）":10+i});if(i===1)tr.dataset.units=JSON.stringify({"HP（HP）":"E"});for(const s of ["Fixture "+i,i===5?"Group B":"Group A","条件と評価理由","出典・確認日・版"]){const td=lw.document.createElement("td");td.textContent=s;tr.append(td);}body.append(tr);}
 script(lw,"search-core");script(lw,"comparison-core");script(lw,"chart-core");script(lw,"equipment-comparison");lw.document.dispatchEvent(new lw.Event("DOMContentLoaded"));
 const lcontrol=t=>[...lr.querySelectorAll("label")].find(l=>l.firstChild?.textContent===t)?.querySelector("select");
 change(lw,lcontrol("評価・効率順"),"r:総合おすすめ度");
 check("legacy rating ties and unranked",Array.from(lr.querySelectorAll(".equipment-ranking li")).map(li=>li.value).join(",")==="1,1,3");
 const lcbs=()=>[...lr.querySelectorAll("input[type=checkbox]")];
 for(let i=0;i<4;i++)lcbs()[i].click();
 check("legacy maximum four and unknown vs star one",lcbs().filter(c=>c.checked).length===4&&lcbs().filter(c=>!c.checked).every(c=>c.disabled)&&lr.textContent.includes("★☆☆☆☆")&&lr.textContent.includes("未評価"));
 check("legacy mismatched unit blocked from difference",lr.textContent.includes("単位未確認・不一致：比較対象外"));
 change(lw,lcontrol("評価・効率順"),"n-:HP（HP）");check("legacy conflicting metric unranked",lr.querySelectorAll(".equipment-ranking li").length===0);
 change(lw,lcontrol("評価・効率順"),"n+:利益（E）");check("legacy numeric ascending zero included",lr.querySelector(".equipment-ranking li").textContent.includes("0"));
 change(lw,lcontrol("比較条件"),"Group B");check("legacy group change clears selection",lcbs().length===1&&!lcbs()[0].checked);
 d.window.close();check("no DOM exceptions",errors.length===0);
}
(async()=>{if(process.argv[2]==="--projection")actual(process.argv[3]);else{logic();if(process.argv[2])await domTests(process.argv[2]);}console.log("C-02 checks passed: "+n);})().catch(e=>{console.error(e);process.exitCode=1;});
