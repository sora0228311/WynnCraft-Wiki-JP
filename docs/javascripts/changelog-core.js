/* C-11: pure changelog rules; no inferred historical content classification. */
(function(root){
"use strict";
const S=typeof module==="object"&&module.exports?require("./search-core.js"):root.WikiSearch;
const kinds=["新規記事追加","記事更新","記事修正","機能追加","機能改善","不具合修正","データベース更新","ゲームアップデート対応","翻訳・表記修正","画像・マップ追加","デザイン変更","セキュリティ修正","運営仕様変更","自動化機能変更","正式リリース","ロールバック・復元"];
const categories=["初心者ガイド","職業・ビルド","レベリング","クエスト攻略","装備・アイテム","ダンジョン・レイド","生活スキル","探索","ギルド","共通機能","運営・自動化"];
function version(s){if(typeof s!=="string")return null;const m=s.match(/^(?:ver\.)?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);if(!m||m[0]!==s)return null;const v=m.slice(1).map(Number);return v.every(Number.isSafeInteger)?v:null;}
function date(s){return typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:null;}
function heading(s){if(typeof s!=="string")return null;const m=s.trim().match(/^(\d{4})年(\d{1,2})月(\d{1,2})日\s+—\s+(ver\.\d+\.\d+\.\d+)$/);if(!m)return null;const day=date(m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0")),v=version(m[4]);return day&&v?{date:day,version:m[4],parts:v}:null;}
function compare(a,b){for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]<b[i]?-1:1;}return 0;}
function tier(a,b){if(!b)return "unknown";if(a[0]-b[0]===1&&a[1]===0&&a[2]===0)return "major";if(a[0]===b[0]&&a[1]-b[1]===1&&a[2]===0)return "minor";if(a[0]===b[0]&&a[1]===b[1]&&a[2]-b[2]===1)return "patch";return "unknown";}
function prepare(raw){
 const parsed=[],bad=[],counts=new Map();
 if(!Array.isArray(raw))return {rows:[],bad:[]};
 raw.forEach((r,i)=>{if(!r||typeof r!=="object"){bad.push(i);return;}const h=heading(r.title);if(!h||typeof r.body!=="string"||!r.body.trim()){bad.push(i);return;}
 const tasks=[...new Set([...r.body.matchAll(/(?:^|\n)\s*(?:(?:機能実装工程|運営・自動化工程)\s+([A-G]-\d{2})|制作準備\s+(P-01-0[1-8]))(?=[：:\s])/g)].map(m=>m[1]??m[2]))];
 parsed.push({...h,index:i,body:r.body,tasks,kind:kinds.includes(r.kind)?r.kind:"unknown",category:categories.includes(r.category)?r.category:"unknown",phase:h.parts[0]===0?"pre":"release"});counts.set(h.version,(counts.get(h.version)||0)+1);
 });
 const rows=parsed.filter(r=>{if(counts.get(r.version)!==1){bad.push(r.index);return false;}return true;}).sort((a,b)=>compare(a.parts,b.parts));
 rows.forEach((r,i)=>{r.tier=tier(r.parts,rows[i-1]?.parts);});
 return {rows,bad};
}
function query(rows,c={}){
 const from=c.from||"",to=c.to||"",v=c.version||"";
 const invalid=(from&&!date(from))||(to&&!date(to))||(from&&to&&from>to)||(v&&(!/^(?:ver\.)?(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){0,2}$/.test(v)||!v.replace(/^ver\./,"").split(".").every(n=>Number.isSafeInteger(Number(n)))));
 if(invalid)return {invalid:true,rows:[]};
 const terms=v.replace(/^ver\./,"").split(".");
 const list=rows.filter(r=>(!v||terms.every((s,i)=>String(r.parts[i])===s))&&(!from||r.date>=from)&&(!to||r.date<=to)&&(!c.kind||r.kind===c.kind)&&(!c.category||r.category===c.category)&&(!c.task||r.tasks.includes(c.task))&&(!c.phase||r.phase===c.phase)&&(!c.tier||r.tier===c.tier)&&S.matchesTerms([r.version,r.date,r.body,...r.tasks],c.q||""));
 const asc=c.sort==="date-asc"||c.sort==="version-asc",byDate=c.sort==="date-asc"||c.sort==="date-desc";
 list.sort((a,b)=>(asc?1:-1)*((byDate?a.date.localeCompare(b.date):0)||compare(a.parts,b.parts)));
 return {invalid:false,rows:list};
}
const api={kinds,categories,version,date,heading,compare,tier,prepare,query};
if(typeof module==="object"&&module.exports)module.exports=api;else root.WikiChangelog=Object.freeze(api);
})(typeof globalThis!=="undefined"?globalThis:this);
