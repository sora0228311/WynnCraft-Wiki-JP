"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),G=require("../../docs/javascripts/guide-topics.js");
const root=path.resolve(__dirname,"../..");
const specs=[["basic-systems",16,"基本システム"],["early-game",13,"序盤の進め方"],["settings",17,"おすすめ設定・キー配置"],["money-making",20,"金策の基本"],["returning-players",22,"復帰勢向けガイド"]];
const agents=fs.readFileSync(path.join(root,"AGENTS.md"),"utf8");
for(const [slug,count,title] of specs){
 const md=fs.readFileSync(path.join(root,"docs/guide",slug+".md"),"utf8");
 const planned=md.split("data-guide-topics data-expected-count=")[1].split("<div data-guide-topics-end>")[0].match(/^- .+$/gm).map(s=>s.slice(2));
 const section=agents.split("### "+title+"（決定済み）")[1].split(/\n### /)[0];
 const expected=section.match(/^- .+$/gm).map(s=>s.slice(2));
 test(slug+" preserves approved topics and order",()=>{assert.deepEqual(planned,expected);assert.equal(planned.length,count);});
 test(slug+" explicit unknown metadata",()=>{assert.ok(md.includes("不明（未確認）"));assert.ok(md.includes("情報確認日：** 未確認"));assert.ok(md.includes("攻略本文準備中"));});
 test(slug+" separate stable checklist",()=>{assert.ok(md.includes('data-quest="guide-'+slug+'-prep" data-revision="1"'));assert.deepEqual([...md.matchAll(/data-step="([^"]+)"/g)].map(m=>m[1]),["prep-1","prep-2","prep-3","prep-4"]);});
 test(slug+" relative links exist",()=>{for(const m of md.matchAll(/\]\(([^)]+\.md)\)/g))assert.ok(fs.existsSync(path.resolve(root,"docs/guide",m[1])),m[1]);});
}
for(const [label,q,want] of [["スキルポイント","ＳＰ",true],["経験値・レベルシステム","xp レベル",true],["アビリティポイント","ability ap",true],["属性システム","mana",false],["Trade Market（取引市場）","trade 市場",true],["基本操作・スペルの発動方法","すぺる",true],["未知の項目","",true],["未知の項目","unknown",false],[null,"",false],["HP・Manaシステム",null,false]])test("search "+label+" "+q,()=>assert.equal(G.matches(label,q),want));
for(const [raw,n,want] of [["16",16,true],["0",0,false],["01",1,false],["16",15,false],[null,16,false],["9007199254740992",9007199254740992,false]])test("count "+raw,()=>assert.equal(G.validCount(raw,n),want));
