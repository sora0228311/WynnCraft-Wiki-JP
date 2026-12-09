"use strict";
function model(p,l,t){
 if(p?.schemaVersion!==1||l?.schemaVersion!==1||t?.schemaVersion!==1||p.restrictions==null||Object.values(p.restrictions).some(x=>x!==false))throw Error("台帳形式または承認境界異常");
 if(t.wikiVersion!==l.wikiVersion)throw Error("台帳のバージョン不一致");
 const kinds=["groups","types","topics","units"],rows=kinds.flatMap(k=>p[k]);
 if(rows.some(x=>!x||typeof x.id!=="string"||typeof x.title!=="string"||x.status!=="保留"||x.approval!=="hold"||x.approvedIds!==null||x.completedAt!==null||x.actualCount!==null||!Array.isArray(x.dependencies)||!Array.isArray(x.holdReasons)||!Array.isArray(x.completionCriteria))||new Set(rows.map(x=>x.id)).size!==rows.length)throw Error("候補ID・保留境界異常");
 const counts={dbGroups:p.groups.length,dbTypes:p.types.length,articleTopics:p.topics.length,articleUnits:p.units.length};
 if(Object.entries(counts).some(([k,v])=>p.planningInventory[k]!==v))throw Error("候補件数不一致");
 for(const k of ["actualRecordCompletion","actualArticleCompletion","overallCompletion"])if(["numerator","denominator","percent"].some(f=>p[k]?.[f]!==null))throw Error("実制作母数は未承認");
 const n=t.tasks.filter(x=>x.status==="完了").length,req=t.tasks.filter(x=>x.releaseScope==="必須"),r=req.filter(x=>x.status==="完了").length;
 if(n!==48||t.tasks.length!==50||r!==41||req.length!==41||p.legacySnapshot.completed!==n||p.legacySnapshot.total!==t.tasks.length||p.legacySnapshot.requiredCompleted!==r||p.legacySnapshot.requiredTotal!==req.length)throw Error("旧工程不一致");
 const c=l.tasks.filter(x=>x.status==="完了").length;
 if(l.tasks.length!==8||l.progress.completed!==c||l.progress.total!==8||l.progress.percent!==Math.round(c/8*1000)/10)throw Error("P-01進捗不一致");
 return {rows,counts,legacy:n+"/50（96%）",required:r+"/41（100%）",preparation:c+"/8（"+l.progress.percent+"%）",next:l.progress.next??"なし"};
}
function filter(rows,q,kind,wave){const s=String(q).normalize("NFKC").toLowerCase().trim();return rows.filter(x=>(!kind||x.kind===kind)&&(!wave||String(x.wave)===wave)&&[x.id,x.title,x.parentId,x.path,...x.dependencies].join(" ").normalize("NFKC").toLowerCase().includes(s));}
function mount(){
 const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n;};
 let current=null;
 function card(label,value){const n=el("article",null,"card");n.append(el("p",label,"muted"),el("strong",value,"metric"));return n;}
 function draw(){if(!current)return;const rows=filter(current.rows,$("query").value,$("kind").value,$("wave").value);$("result").textContent=rows.length+"候補（表示件数、記事総数ではない）";const list=$("list");list.replaceChildren();for(const x of rows){const d=el("details",null,"task"),s=el("summary");s.append(el("span",x.id,"task-id"),el("strong",x.title,"task-title"),el("span","保留 / 段階 "+x.wave,"muted"));d.append(s);const b=el("div",null,"task-body");for(const [k,v] of [["前提",x.dependencies.join(" / ")||"なし"],["親候補",x.parentId??"なし"],["対象パス",x.path??"未確定・対象外"],["保留理由",x.holdReasons.join(" / ")],["完了条件",x.completionCriteria.join(" / ")],["競合キー",x.lockKeys.join(" / ")]])b.append(el("p",k+"： "+v));d.append(b);list.append(d);}}
 async function load(){current=null;$("view").hidden=true;$("status").textContent="読み込み中";try{const data=await Promise.all(["../production-tasks.json","../p01-tasks.json","../tasks.json"].map(async path=>{const r=await fetch(path,{cache:"no-store"});if(!r.ok)throw Error("台帳読込失敗");return r.json();}));current=model(...data);$("summary").replaceChildren(card("既存機能実装",current.legacy),card("必須機能",current.required),card("P-01制作準備",current.preparation),card("次工程",current.next),card("実データ登録完成率","未算出"),card("攻略記事完成率","未算出"),card("Wiki全体完成率","未算出"));$("counts").replaceChildren(...Object.entries({"DBグループ":current.counts.dbGroups,"DB型":current.counts.dbTypes,"記事区分":current.counts.articleTopics,"記事候補単位":current.counts.articleUnits}).map(([k,v])=>card(k,v)));draw();$("view").hidden=false;$("status").textContent="読み込み成功・閲覧専用";}catch(e){$("status").textContent="読み込み失敗："+e.message;}}
 for(const id of ["kind","query","wave"])$(id).addEventListener("input",draw);$("reload").addEventListener("click",load);load();
}
if(typeof document!=="undefined")document.addEventListener("DOMContentLoaded",mount);
if(typeof module!=="undefined")module.exports={model,filter};
