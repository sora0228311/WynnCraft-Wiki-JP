/* C-01: Node regression and jsdom tests against real MkDocs output. */
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const ROOT=path.resolve(__dirname,"../.."),S=require(path.join(ROOT,"docs/javascripts/search-core.js"));
const read=p=>fs.readFileSync(p,"utf8"),json=p=>JSON.parse(read(p));
let n=0;
function check(label,ok){assert.ok(ok,label);n++;console.log("PASS",label);}
const id=(k,i)=>k+":00000000-0000-4000-8000-"+String(i).padStart(12,"0");
const ref=(k,i)=>({datasetType:k,id:id(k,i)});
const fact=(value,state="known")=>({state,value:state==="known"?value:null,valueType:typeof value==="number"?"integer":typeof value==="boolean"?"boolean":Array.isArray(value)?"list":typeof value==="object"?"reference":"text",basis:state==="known"?"official":null,unit:null,sourceIds:[],verifiedOn:null});
function rec(k,i,fields={}){
 return {id:id(k,i),datasetType:k,article:S.config.routes[k]+"/records/"+k+"/"+id(k,i).split(":")[1]+".md",names:{english:"Synthetic "+k+" "+i,japanese:"テスト"+i,japaneseStatus:"reference",reading:"てすと"+i,aliases:["Alias "+i]},tags:["test"],facts:{},references:[],spoilerExcluded:false,verificationStatus:"verified",lifecycle:"current",gameVersion:{status:"unknown",value:null},...fields};
}
const projection=records=>({schemaVersion:1,records});
const clone=x=>JSON.parse(JSON.stringify(x));
function rejected(f){try{f();return false;}catch{return true;}}
function logic(){
 const config=json(path.join(ROOT,"data/publication-routes.json")),catalog=json(path.join(ROOT,"data/dataset-types.json"));
 check("all 40 routes and spoiler policy agree with B-06",JSON.stringify(S.config.routes)===JSON.stringify(config.routes)&&JSON.stringify(S.config.spoilerTypes)===JSON.stringify(config.spoilerTypes)&&catalog.types.length===40&&catalog.types.every(t=>S.config.types[t.key]));
 check("fullwidth Latin, case, spaces and kana normalize",S.normalize("  ＡＢＣ　カタカナ  ")==="abc かたかな");
 check("blank/null/boolean are never numeric zero",[null,undefined,""," ",false,true,[],{},NaN,Infinity,"未確認","0x10"].every(v=>S.number(v)===null));
 check("numeric zero, signed decimal, scientific notation",[0,"0","-1.5","1e2"].map(S.number).join(",")==="0,0,-1.5,100");
 check("integer validation rejects decimal, negative and unsafe",[1.2,"1.2",-1,"-1",Number.MAX_SAFE_INTEGER+1,"1e3"].every(v=>S.integer(v)===null));
 check("unknown numeric values sort last in both directions",S.compareNumber(null,0)<0===false&&S.compareNumber(null,0,true)>0&&S.compareNumber(0,1)<0&&S.compareNumber(0,1,true)>0);
 check("count and empty display",S.countText(0,4)==="0 / 4 件"&&S.countText(0,0,"empty")==="empty");
 check("legacy tags retain exact delimiters",JSON.stringify(S.tags(" A、B、、 C "))===JSON.stringify(["A","B","C"]));
 const raw=[rec("classes",1),rec("archetypes",2,{facts:{class:fact(ref("classes",1))}}),rec("regions-towns",3),rec("weapons",4,{names:{english:"Alpha Bow",japanese:"弓",reading:"ゆみ",japaneseStatus:"official",aliases:["Old Name","エイリアス"]},facts:{requiredLevel:fact(0),classes:fact([ref("classes",1)]),weaponType:fact("Bow"),rarity:fact("Mythic"),element:fact("Fire"),region:fact(ref("regions-towns",3)),archetypes:fact([ref("archetypes",2)]),tradeable:fact(false)},tags:["攻撃","Fire"]}),rec("weapons",5,{facts:{requiredLevel:fact(12),weaponType:fact("Bow"),rarity:fact("Legendary")}}),rec("weapons",6,{facts:{requiredLevel:fact(null,"unknown")},lifecycle:"obsolete",verificationStatus:"partial"}),rec("weapons",7,{facts:{requiredLevel:fact(null,"not_applicable")}}),rec("quests",8,{names:{english:"Quest",japanese:"クエスト",japaneseStatus:"reference",reading:"secret-reading",aliases:["secret-alias"]},facts:{requiredLevel:fact(99),steps:fact("secret-steps")},tags:["secret-tag"],spoilerExcluded:true}),rec("weapons",9,{facts:{requiredLevel:fact(null,"unregistered")}}),rec("weapons",10,{facts:{requiredLevel:fact(0)},names:{english:"Alpha Bow",japanese:"弓",reading:"ゆみ",japaneseStatus:"official",aliases:[]}})];
 const records=S.loadProjection(projection(raw)),find=(q,filters={},more={})=>S.search(records,{query:q,filters,...more});
 check("English partial/case/fullwidth query",find("ＡＬＰＨＡ").count===2);
 check("Japanese name query",find("弓").count===2);
 check("reading kana variant query",find("ユミ").count===2);
 check("old names and aliases",find("OLD NAME").count===1&&find("えいりあす").count===1);
 check("ID exact and partial search",find(id("weapons",4)).count===1&&find("weapons:00000000").count===6);
 check("multiple terms AND across name and alias",find("alpha old").count===1&&find("alpha missing").count===0);
 check("AND across facets, OR inside one facet",find("",{datasetType:"weapons",rarity:["v:mythic","v:legendary"],itemKind:"v:bow"}).count===2);
 check("class/archetype/region/element reference filters",find("",{datasetType:"weapons",class:"id:"+id("classes",1),archetype:"id:"+id("archetypes",2),region:"id:"+id("regions-towns",3),element:"v:fire"}).count===1);
 check("explicit element tags normalized without inferring unknown attributes",S.search(S.loadProjection(projection([rec("weapons",20,{tags:["Fire（火）"]}),rec("weapons",21,{tags:["Fire build"]})])),{filters:{element:"v:fire"}}).count===1);
 check("category and tag filters",find("",{category:"items",tag:"v:"+S.normalize("攻撃")}).count===1);
 check("verification/lifecycle/translation filters",find("",{verification:"partial",lifecycle:"obsolete",translation:"reference"}).count===1);
 check("facet labels resolve reference names",S.options(records,"class").some(x=>x.value==="id:"+id("classes",1)&&x.label.includes("Synthetic classes")));
 check("zero is known and false retained",S.level(records[3]).value===0&&records[3].facts.tradeable.value===false);
 check("zero bounds exclude unknowns and hidden",find("",{datasetType:"weapons"},{minLevel:0,maxLevel:0}).count===2);
 check("explicit unknown, unregistered, not applicable distinct",["unknown","unregistered","not_applicable"].every(s=>find("",{datasetType:"weapons",levelState:s}).count===1));
 check("invalid and reversed numeric bounds fail closed",find("",{},{minLevel:10,maxLevel:1}).invalid&&find("",{},{minLevel:-1}).invalid&&find("",{},{minLevel:"bad"}).invalid);
 check("ascending numeric stable, missing last",find("",{datasetType:"weapons"},{sort:"level"}).rows.map(r=>S.level(r).value).join(",")==="0,0,12,,,");
 check("descending numeric missing last",find("",{datasetType:"weapons"},{sort:"level-desc"}).rows.map(r=>S.level(r).value).join(",")==="12,0,0,,,");
 check("equal sort keys have stable ID tie break",find("alpha").rows.map(r=>r.id).join(",")===[id("weapons",4),id("weapons",10)].join(","));
 check("results do not mutate input",JSON.stringify(records.map(r=>r.id))===JSON.stringify(raw.map(r=>r.id)));
 check("zero matches distinct from no records",find("missing").total===10&&find("missing").count===0&&S.search([]).total===0&&S.search([]).count===0);
 check("spoiler title only, aliases/facts/tags suppressed",find("quest").count===1&&find("secret-alias").count===0&&find("secret-reading").count===0&&find("",{tag:"v:secret-tag"}).count===0&&find("",{levelState:"withheld"}).count===1);
 const hidden=rec("quests",77,{spoilerExcluded:false,facts:{requiredLevel:fact(5)},tags:["should-hide"]});
 check("sensitive dataset remains protected even if flag false",S.loadProjection(projection([hidden]))[0].spoilerExcluded);
 check("unknown and reference translation displayed distinctly",S.nameLabel(records[0].names).includes("参考訳")&&S.nameLabel({english:"Name",japanese:null,japaneseStatus:"untranslated"}).includes("未翻訳"));
 check("projection empty accepted",S.loadProjection(projection([])).length===0);
 check("malformed version, duplicates, invalid IDs rejected",[{},projection([raw[0],raw[0]]),projection([{...raw[0],id:"bad"}]),{schemaVersion:2,records:[]}].every(v=>rejected(()=>S.loadProjection(v))));
 check("duplicate article paths rejected",rejected(()=>S.loadProjection(projection([raw[0],{...rec("classes",80),article:raw[0].article}]))));
 check("path traversal and cross-category paths rejected",["../index.md","classes/../index.md","https://bad.example/x.md","classes/%2e%2e/a.md","items/x.md","classes/a.md?x=1"].every(article=>rejected(()=>S.loadProjection(projection([{...raw[0],article}])))));
 check("directory URL resolves under GitHub Pages subpath",S.articleURL("classes/archer/index.md","https://example.test/WynnCraft-Wiki-JP/","classes")==="https://example.test/WynnCraft-Wiki-JP/classes/archer/"&&S.articleURL("items/a.md","https://example.test/WynnCraft-Wiki-JP/","weapons")==="https://example.test/WynnCraft-Wiki-JP/items/a/");
 check("known null and unknown numeric values rejected",[fact(null),{state:"unknown",value:1}].every(v=>rejected(()=>S.loadProjection(projection([rec("weapons",1,{facts:{requiredLevel:v}})])))));
 const all=S.loadProjection(projection(Object.keys(S.config.types).map((k,i)=>rec(k,i+100))));
 check("all 40 types searchable individually",Object.keys(S.config.types).every(k=>S.search(all,{filters:{datasetType:k}}).count===1));
}
function actualProjection(file){
 const r=S.loadProjection(json(file));
 check("real B-06 staged JSON: 40 types and unique IDs",r.length===40&&new Set(r.map(x=>x.datasetType)).size===40);
 check("real B-06 staged JSON: zero level and false preserved",r.some(x=>x.datasetType==="weapons"&&S.level(x).value===0&&x.facts.tradeable.value===false));
 check("real B-06 staged JSON: spoiler details inaccessible",r.filter(x=>x.spoilerExcluded).every(x=>!Object.keys(x.facts).length&&!x.tags.length&&!x.names.aliases.length));
 check("real B-06 staged JSON: safe URLs for all records",r.every(x=>S.articleURL(x.article,"https://example.test/WynnCraft-Wiki-JP/",x.datasetType).startsWith("https://example.test/WynnCraft-Wiki-JP/")));
}
const legacy={
 "item-catalogue":".item-catalogue","quest-catalogue":".quest-catalogue","endgame-catalogue":".endgame-catalogue","gathering-catalogue":".gathering-catalogue","profession-materials":".profession-material-catalogue","exploration-catalogue":".exploration-catalogue","exploration-hub":".exploration-hub","guild-reference":".guild-reference","market-tools":".market-catalogue","identification-tools":".id-stat-catalogue","endgame-rewards":".endgame-exchanges"
};
async function domTests(site){
 const {JSDOM,VirtualConsole}=require("jsdom");
 const source=k=>read(path.join(ROOT,"docs/javascripts/"+k+".js"));
 const home=read(path.join(site,"index.html")),base="https://example.test/WynnCraft-Wiki-JP/";
 const errors=[];
 function dom(html,url=base){const vc=new VirtualConsole();vc.on("jsdomError",e=>errors.push(e.message));return new JSDOM(html,{url,runScripts:"outside-only",virtualConsole:vc});}
 function evalScript(w,k){w.eval(source(k));}
 const wait=()=>new Promise(r=>setTimeout(r,25));
 function change(w,e,value,type="input"){e.value=value;e.dispatchEvent(new w.Event(type,{bubbles:true}));}
 function startLegacy(w,keys){evalScript(w,"search-core");evalScript(w,"calculation-core");evalScript(w,"storage-core");evalScript(w,"copy-core");for(const k of keys)evalScript(w,k);w.document.dispatchEvent(new w.Event("DOMContentLoaded"));}
 const probe=dom(home);const scripts=[...probe.window.document.querySelectorAll("script[src]")].map(s=>s.getAttribute("src"));
 check("real HTML loads common core before legacy and public UI",scripts.findIndex(x=>x.endsWith("/search-core.js"))>=0&&["public-search",...Object.keys(legacy)].every(k=>scripts.findIndex(x=>x.endsWith("/"+k+".js"))>scripts.findIndex(x=>x.endsWith("/search-core.js"))));
 probe.window.close();
 async function publicDOM(payload,mode="ready"){
  const d=dom(home),w=d.window;
  let calls=0;w.fetch=async url=>{calls++;assert.equal(url,base+"assets/data/b06-records.json");if(mode==="error"&&calls===1)throw Error("offline");return mode==="missing"?{status:404,ok:false}:{status:200,ok:true,json:async()=>payload};};
  evalScript(w,"search-core");
  const script=w.document.createElement("script");script.src=base+"javascripts/public-search.js";
  Object.defineProperty(w.document,"currentScript",{configurable:true,value:script});evalScript(w,"public-search");delete w.document.currentScript;
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));await wait();
  return {d,w,root:w.document.querySelector("[data-wiki-search]"),calls:()=>calls};
 }
 const many=Array.from({length:51},(_,i)=>rec("weapons",i+1,{facts:{requiredLevel:fact(i),rarity:fact(i%2?"Legendary":"Mythic")},names:{english:i===0?"<img src=x onerror=alert(1)>":"Weapon "+i,japanese:"テスト"+i,japaneseStatus:"reference",reading:"てすと"+i,aliases:["alias"+i]}}));
 let x=await publicDOM(projection(many));let {w,root}=x;
 const status=()=>root.querySelector("[role=status]").textContent;
 check("public search actual HTML initializes once and paginates",x.calls()===1&&root.querySelectorAll(".quest-controls").length===1&&root.querySelectorAll("tbody tr").length===50&&status().includes("51 / 51"));
 check("untrusted record names rendered as text not markup",!root.querySelector("img")&&root.textContent.includes("<img src=x onerror=alert(1)>"));
 check("all public result links same-site",Array.from(root.querySelectorAll("tbody a")).every(a=>a.href.startsWith(base+"items/")));
 const buttons=()=>Array.from(root.querySelectorAll("button"));
 buttons().find(b=>b.textContent==="次へ").click();
 check("pagination next page",root.querySelectorAll("tbody tr").length===1);
 const q=root.querySelector("input[type=search]");
 change(w,q,"alias0");check("public alias filter and count",status().includes("1 / 51")&&root.querySelectorAll("tbody tr").length===1);
 change(w,q,"not-present");check("public no-result state",status().includes("0 / 51")&&status().includes("該当なし"));
 buttons().find(b=>b.textContent==="検索条件をリセット").click();check("public reset restores query and results",q.value===""&&status().includes("51 / 51")&&root.querySelectorAll("tbody tr").length===50);
 const num=root.querySelectorAll("input[type=number]");const selectLabel=t=>[...root.querySelectorAll("label")].find(l=>l.firstChild?.textContent===t)?.querySelector("select");
 change(w,selectLabel("レアリティ"),"v:mythic","change");change(w,num[0],"10");change(w,num[1],"15");
 check("public UI combines facet and numeric range",status().includes("3 / 51"));
 change(w,selectLabel("並べ替え"),"level-desc","change");check("public UI descending level sort",root.querySelector("tbody tr").cells[2].textContent==="14");
 change(w,num[1],"5");check("public reversed range error",status().includes("範囲")&&!root.querySelector("tbody tr"));
 x.d.window.close();
 x=await publicDOM(projection([]));check("public empty JSON count",x.root.textContent.includes("0 / 0 件"));x.d.window.close();
 x=await publicDOM(projection([]),"missing");check("public missing JSON not presented as verified zero",x.root.textContent.includes("未生成")&&!x.root.textContent.includes("0 / 0 件"));x.d.window.close();
 x=await publicDOM(projection([]),"error");check("public fetch failure separate from empty",x.root.textContent.includes("失敗"));x.root.querySelector("button:not([hidden]):not([disabled])")?.click();const retry=Array.from(x.root.querySelectorAll("button")).find(b=>b.textContent==="再読み込み");if(x.calls()===1)retry.click();await wait();check("public fetch retry recovers",x.calls()===2&&x.root.textContent.includes("0 / 0 件"));x.d.window.close();
 x=await publicDOM({schemaVersion:2,records:[]});check("malformed projection shows error",x.root.textContent.includes("失敗"));x.d.window.close();
 function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):e.name.endsWith(".html")?[path.join(dir,e.name)]:[]);}
 const covered=new Set();
 for(const file of files(site)){
  const html=read(file),active=Object.entries(legacy).filter(([k,sel])=>html.includes(sel.slice(1))&&!covered.has(k));
  if(!active.length)continue;
  const d=dom(html),w=d.window,actual=active.filter(([k,sel])=>w.document.querySelector(sel));
  if(actual.length){startLegacy(w,actual.map(x=>x[0]));for(const [k,sel] of actual){check("existing built page initializes "+k,[...w.document.querySelectorAll(sel)].every(r=>r.dataset.ready==="1"));covered.add(k);}}
  d.window.close();
 }
 check("all 11 existing search scripts covered in actual output",covered.size===11);
 // Synthetic table rows use the same legacy DOM contracts; no real data or storage changes.
 for(const [k,sel] of Object.entries(legacy)){
  if(k==="exploration-hub")continue;
  const d=dom('<div class="'+sel.slice(1)+'"><table><tbody></tbody></table></div>'),w=d.window,root=w.document.querySelector(sel),body=root.querySelector("tbody");
  if(k==="gathering-catalogue")root.dataset.kind="material";
  for(let i=0;i<2;i++){
   const tr=w.document.createElement("tr");tr.dataset.recordId="fixture-id-"+i;tr.dataset.aliases=JSON.stringify(["ALIAS-"+i]);tr.dataset.yomi=i?"てすとに":"てすといち";
   for(let j=0;j<16;j++){const td=w.document.createElement("td");td.textContent=j===0?"10":j===1?"Fixture "+i:j===2?"テスト":"";tr.append(td);}body.append(tr);
  }
  startLegacy(w,[k]);
  const query=root.querySelector("input[type=search]");check("legacy controls present "+k,!!query);
  change(w,query,"ＡＬＩＡＳ-0");check("legacy alias search "+k,[...body.rows].filter(r=>!r.hidden).length===1&&[...body.rows].find(r=>!r.hidden).dataset.recordId==="fixture-id-0");
  change(w,query,"テストイチ");check("legacy reading search "+k,[...body.rows].filter(r=>!r.hidden).length===1&&[...body.rows].find(r=>!r.hidden).dataset.recordId==="fixture-id-0");
  change(w,query,"fixture-id-1");check("legacy stable ID search "+k,[...body.rows].filter(r=>!r.hidden).length===1&&[...body.rows].find(r=>!r.hidden).dataset.recordId==="fixture-id-1");
  const reset=Array.from(root.querySelectorAll("button")).find(b=>b.textContent==="絞り込みを解除");if(reset)reset.click();else change(w,query,"");
  check("legacy reset restores visible rows "+k,[...body.rows].every(r=>!r.hidden));
  if(k==="item-catalogue"||k==="quest-catalogue"){const ns=root.querySelectorAll("input[type=number]");change(w,ns[0],"20");change(w,ns[1],"5");check("legacy reversed range rejected "+k,[...body.rows].every(r=>r.hidden)&&root.querySelector("[role=status]").textContent.includes("範囲"));reset.click();}
  d.window.close();
 }
 check("no uncaught DOM initialization or event errors",errors.length===0);
}
(async()=>{if(process.argv[2]==="--projection")actualProjection(process.argv[3]);else{logic();if(process.argv[2])await domTests(process.argv[2]);}console.log("C-01 checks passed: "+n);})().catch(e=>{console.error(e);process.exitCode=1;});
