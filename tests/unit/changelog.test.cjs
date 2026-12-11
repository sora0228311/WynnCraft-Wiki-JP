"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),C=require("../../docs/javascripts/changelog-core.js");
for(const [s,want] of [["ver.0.115.0",[0,115,0]],["1.0.0",[1,0,0]],["0.0.0",[0,0,0]],["0.10.9",[0,10,9]],["0.01.0",null],["0.1",null],["1.2.3.4",null],["-1.2.3",null],["0.1.9007199254740992",null],["ver.0.1.0\n",null],[null,null]])test("version "+s,()=>assert.deepEqual(C.version(s),want));
for(const [s,want] of [["2024-02-29",true],["2026-02-29",false],["2026-12-04",true],["2026-04-31",false],["2026-1-01",false],["2026-13-01",false],["2026-12-00",false]])test("date "+s,()=>assert.equal(!!C.date(s),want));
test("Japanese heading",()=>assert.deepEqual(C.heading("2026年12月4日 — ver.0.115.0"),{date:"2026-12-04",version:"ver.0.115.0",parts:[0,115,0]}));
test("policy is not entry",()=>assert.equal(C.heading("バージョンの付け方"),null));
test("invalid heading date",()=>assert.equal(C.heading("2026年2月30日 — ver.0.1.0"),null));
test("numeric order",()=>assert.equal(C.compare([0,100,0],[0,99,9]),1));
for(const [a,b,want] of [[[1,0,0],[0,115,0],"major"],[[0,100,0],[0,99,4],"minor"],[[0,1,2],[0,1,1],"patch"],[[0,3,0],[0,1,0],"unknown"],[[0,1,0],undefined,"unknown"],[[1,1,0],[0,115,0],"unknown"]])test("tier "+a,()=>assert.equal(C.tier(a,b),want));
const raw=[
 {title:"2026年12月4日 — ver.0.9.0",body:"機能実装工程 C-09：架空検索\n参照 A-01",kind:"機能改善",category:"共通機能"},
 {title:"2026年12月4日 — ver.0.10.0",body:"機能実装工程 C-10：架空マップ"},
 {title:"2026年12月5日 — ver.0.10.1",body:"修正内容",kind:"不具合修正",category:"探索"},
 {title:"2026年12月6日 — ver.1.0.0",body:"架空公開",kind:"正式リリース"},
 {title:"2026年12月2日 — ver.0.8.0",body:"架空旧版",kind:"推定分類",category:"誤った分類"}
];
const rows=C.prepare(raw).rows;
test("explicit task only",()=>assert.deepEqual(rows.find(r=>r.version==="ver.0.9.0").tasks,["C-09"]));
test("unknown metadata preserved as unknown",()=>assert.deepEqual([rows[0].kind,rows[0].category],["unknown","unknown"]));
test("no inferred kind from prose",()=>assert.equal(rows.find(r=>r.version==="ver.0.10.0").kind,"unknown"));
test("invalid and duplicate excluded",()=>{const x=C.prepare([...raw,raw[0],null,{title:"bad",body:"x"},{title:"2026年12月7日 — ver.1.1.0",body:""}]);assert.equal(x.rows.length,4);assert.equal(x.bad.length,5);});
test("malformed root",()=>assert.deepEqual(C.prepare(null),{rows:[],bad:[]}));
for(const [criteria,want] of [
 [{},["1.0.0","0.10.1","0.10.0","0.9.0","0.8.0"]],
 [{sort:"version-asc"},["0.8.0","0.9.0","0.10.0","0.10.1","1.0.0"]],
 [{sort:"date-asc"},["0.8.0","0.9.0","0.10.0","0.10.1","1.0.0"]],
 [{version:"0.1"},[]],[{version:"ver.0.10"},["0.10.1","0.10.0"]],[{version:"0.10.0"},["0.10.0"]],
 [{from:"2026-12-04",to:"2026-12-04"},["0.10.0","0.9.0"]],
 [{kind:"機能改善",category:"共通機能",task:"C-09",q:"架空 検索"},["0.9.0"]],
 [{kind:"unknown"},["0.10.0","0.8.0"]],[{task:"A-01"},[]],[{phase:"release"},["1.0.0"]],
 [{tier:"patch"},["0.10.1"]],[{tier:"major"},["1.0.0"]],[{q:"架空 マップ"},["0.10.0"]],[{q:"不存在"},[]]
])test("query "+JSON.stringify(criteria),()=>assert.deepEqual(C.query(rows,criteria).rows.map(r=>r.version.slice(4)),want));
for(const c of [{from:"2026-02-30"},{to:"bad"},{from:"2026-12-06",to:"2026-12-04"},{version:"0.01"},{version:"0.1.2.3"},{version:"9007199254740992"},{version:"abc"}])test("invalid query "+JSON.stringify(c),()=>assert.equal(!!C.query(rows,c).invalid,true));
test("real history and home latest five",()=>{
 const docs=path.resolve(__dirname,"../../docs"),history=fs.readFileSync(path.join(docs,"changelog.md"),"utf8"),home=fs.readFileSync(path.join(docs,"index.md"),"utf8");
 const entries=history.split(/^## /m).slice(1).filter(s=>!s.startsWith("バージョンの付け方")).map(s=>{const [title,...body]=s.split("\n");return {title,body:body.join("\n").replace(/^- /gm,"")};});
 const x=C.prepare(entries);assert.equal(x.bad.length,0);assert.ok(x.rows.length>=115);
 const current=C.query(x.rows).rows;assert.ok(history.includes("**"+current[0].version+"**"));assert.ok(home.includes("**"+current[0].version+"**"));
 const latest=home.split("## 最新の更新履歴")[1].split("## ")[0].split("\n").filter(l=>/^\| \d{4}年/.test(l));
 assert.equal(latest.length,5);for(let i=0;i<5;i++){assert.ok(current[i].tasks.length);assert.ok(latest[i].includes(current[i].tasks[0]));const [y,m,d]=current[i].date.split("-");assert.ok(latest[i].includes(y+"年"+Number(m)+"月"+Number(d)+"日"));}
});

test("explicit operations task ID",()=>{const x=C.prepare([{title:"2026年12月4日 — ver.0.126.0",body:"運営・自動化工程 E-01：API調査\n参照 E-02",kind:"機能追加",category:"運営・自動化"}]);assert.deepEqual(x.rows[0].tasks,["E-01"]);assert.equal(C.query(x.rows,{task:"E-01"}).rows.length,1);assert.equal(C.query(x.rows,{task:"E-02"}).rows.length,0);});

test("explicit preparation task IDs, all eight; no partial or inferred matches",()=>{
 const entries=Array.from({length:8},(_,i)=>({title:"2026年12月7日 — ver.0."+(141+i)+".0",body:"制作準備 P-01-0"+(i+1)+"：準備作業\n参照 P-01-08\n制作準備 P-01-09：範囲外\n制作準備 P-01-011：不正ID\n機能実装工程 P-01-01：不正区分\n制作準備 G-03：不正区分\n参照 G-03"}));
 const x=C.prepare(entries);assert.equal(x.bad.length,0);assert.equal(x.rows.length,8);
 for(let i=0;i<8;i++){const id="P-01-0"+(i+1);assert.deepEqual(x.rows[i].tasks,[id]);assert.equal(C.query(x.rows,{task:id}).rows.length,1);}
 for(const id of ["P-01","P-01-09","P-01-011","G-03"])assert.equal(C.query(x.rows,{task:id}).rows.length,0);
});


test("explicit E-07 partial implementation format preserves task ID without implying completion",()=>{const x=C.prepare([{title:"2026年12月10日 — ver.0.149.0",body:"運営・自動化工程 E-07：初期実装として監視候補を管理。稼働未承認。"}]);assert.deepEqual(x.rows[0].tasks,["E-07"]);assert.equal(C.query(x.rows,{task:"E-07"}).rows.length,1);const invalid=C.prepare([{title:"2026年12月10日 — ver.0.149.0",body:"E-07初期実装：監視候補"}]);assert.deepEqual(invalid.rows[0].tasks,[]);});
