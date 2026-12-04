/* D-01: filter the original approved topic list; no inferred game facts. */
(function(root){
"use strict";
const S=typeof module==="object"&&module.exports?require("./search-core.js"):root.WikiSearch;
const aliases=Object.freeze({
"基本操作・スペルの発動方法":"Spell",
"経験値・レベルシステム":"Experience XP Level",
"スキルポイント":"Skill Points SP",
"スキルポイントの振り方":"Skill Points SP",
"アビリティポイント":"Ability Points AP",
"アビリティポイントの振り方":"Ability Points AP",
"属性システム":"Elements",
"HP・Manaシステム":"Health Mana",
"装備の鑑定・再鑑定":"Identification",
"Trade Market（取引市場）":"Trade Market",
"Trade Market（取引市場）の使い方":"Trade Market",
"パーティーシステム":"Party",
"ファストトラベル・移動手段":"Fast Travel",
"クエスト追跡設定":"Quest Tracking",
"ミニマップ・ウェイポイント設定":"Minimap Waypoint",
"素材・Ingredientによる金策":"Ingredients",
"レイドによる金策":"Raid",
"Lootrunによる金策":"Lootrun",
"アビリティツリーの変更":"Ability Tree",
"アビリティツリーの再構築":"Ability Tree",
"旧ビルドの見直し":"Build",
"現在のレベル上限":"Level Cap"
});
function keyword(label){return Object.hasOwn(aliases,label)?aliases[label]:"";}
function matches(label,query){return typeof label==="string"&&typeof query==="string"&&S.matchesTerms([label,keyword(label)],query);}
function validCount(raw,count){return typeof raw==="string"&&/^[1-9]\d*$/.test(raw)&&Number.isSafeInteger(Number(raw))&&Number(raw)===count;}
function init(){
 for(const marker of document.querySelectorAll("[data-guide-topics]")){
  if(marker.dataset.ready)return;
  marker.dataset.ready="1";
  const groups=[],items=[];let end=false;
  for(let n=marker.nextElementSibling;n;n=n.nextElementSibling){
   if(n.hasAttribute("data-guide-topics-end")){end=true;break;}
   if(n.tagName==="UL"){
    const rows=[...n.children].filter(li=>li.tagName==="LI").map(li=>({li,label:li.textContent.trim()}));
    items.push(...rows);groups.push({list:n,rows});
   }
  }
  const el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
  const status=el("p");status.setAttribute("role","status");
  marker.append(status);
  if(!end||!validCount(marker.dataset.expectedCount,items.length)){status.textContent="掲載項目の構成を確認してください。原文はそのまま表示します。";continue;}
  const controls=el("div");controls.className="quest-controls guide-topic-controls";
  const label=el("label","掲載予定項目を検索（日英・参考キーワード）"),input=el("input");input.type="search";input.setAttribute("aria-label","掲載予定項目を検索");label.append(input);
  const reset=el("button","項目検索をリセット");reset.type="button";reset.className="md-button";controls.append(label,reset);marker.prepend(controls);
  for(const g of groups)g.list.classList.add('guide-topic-list');
  for(const {li,label} of items){const en=keyword(label);if(en){const span=el("span","（参考検索語："+en+"）");span.className="guide-topic-alias";li.append(span);}}
  function render(){let count=0;for(const g of groups){let n=0;for(const row of g.rows){const yes=matches(row.label,input.value);row.li.hidden=!yes;if(yes){count++;n++;}}g.list.hidden=n===0;}status.textContent=count+" / "+items.length+" 項目（掲載予定）"+(count?"":"・該当なし");}
  input.addEventListener("input",render);reset.addEventListener("click",()=>{input.value="";render();input.focus();});render();
 }
}
const api={keyword,matches,validCount};
if(typeof module==="object"&&module.exports)module.exports=api;
else if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})(typeof globalThis!=="undefined"?globalThis:this);
