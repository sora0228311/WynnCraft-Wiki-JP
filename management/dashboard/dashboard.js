"use strict";
function rate(list){const d=list.filter(x=>x.status!=="対象外"),n=d.filter(x=>x.status==="完了").length;return {numerator:n,denominator:d.length,percent:d.length?Math.round(n/d.length*1000)/10:null};}

function tally(list,states){return Object.fromEntries(states.map(s=>[s,list.filter(x=>x.status===s).length]));}

function buildModel(r,p){
 if(r?.schemaVersion!==1||p?.schemaVersion!==1||typeof r.wikiVersion!=="string"||typeof p.wikiVersion!=="string"||!Array.isArray(r.tasks)||!Array.isArray(r.groups)||!Array.isArray(r.rules?.statusValues)||!Array.isArray(r.rules?.priorityValues)||!p.taskProgress?.completion||!p.specifications||!p.inventory||!p.articles||!p.implementation||!p.databases||!p.qualityAndTesting||!p.automation||!p.release)throw Error("未対応のJSON形式または必須データ不足");
 const groups=new Map(),ids=new Map();
 for(const g of r.groups){if(typeof g.id!=="string"||typeof g.title!=="string"||groups.has(g.id))throw Error("グループID異常");groups.set(g.id,g);}
 for(const t of r.tasks){if(typeof t.id!=="string"||typeof t.title!=="string"||ids.has(t.id)||!groups.has(t.group)||!r.rules.statusValues.includes(t.status)||!r.rules.priorityValues.includes(t.priority)||!Array.isArray(t.dependencies))throw Error("タスクID・状態・グループ異常");ids.set(t.id,t);}
 const visiting=new Set(),visited=new Set();function visit(id){if(visiting.has(id))throw Error("循環参照");if(visited.has(id))return;if(!ids.has(id))throw Error("無効な依存ID "+id);visiting.add(id);for(const d of ids.get(id).dependencies)visit(d);visiting.delete(id);visited.add(id);}for(const id of ids.keys())visit(id);
 const warnings=[],summary=rate(r.tasks),counts=tally(r.tasks,r.rules.statusValues),grouped=r.groups.map(g=>{const list=r.tasks.filter(t=>t.group===g.id);return {...g,total:list.length,completion:rate(list),counts:tally(list,r.rules.statusValues)};});
 const same=(a,b)=>a&&b&&["numerator","denominator","percent"].every(k=>a[k]===b[k]);
 if(r.wikiVersion!==p.wikiVersion||r.phase!==p.phase)warnings.push("バージョンまたは制作工程が不一致です。");
 if(!same(summary,p.taskProgress.completion)||r.tasks.length!==p.taskProgress.total||r.rules.statusValues.some(s=>counts[s]!==p.taskProgress.statusCounts?.[s]))warnings.push("進捗スナップショットと台帳の件数が不一致です。台帳から再計算した値を表示します。");
 if(grouped.some(g=>{const s=p.taskProgress.groups?.find(x=>x.id===g.id);return !s||s.total!==g.total||!same(g.completion,s.completion)||r.rules.statusValues.some(k=>s.statusCounts?.[k]!==g.counts[k]);}))warnings.push("グループ集計が不一致です。");
 const done=r.tasks.filter(t=>t.status==="完了").map(t=>t.id).sort();
 if(!Array.isArray(p.taskProgress.completedIds)||done.join("|")!==[...p.taskProgress.completedIds].sort().join("|"))warnings.push("完了IDが不一致です。");
 const s=p.specifications;if(!Array.isArray(s.majorItems)||!Array.isArray(s.operations)||s.majorItems.reduce((n,x)=>n+(x.approvedItems??0),0)!==s.approvedItemCount||s.operations.reduce((n,x)=>n+x.approvedItems,0)!==s.operationsApprovedItems||s.guideApprovedItems+s.operationsApprovedItems!==s.approvedItemCount)warnings.push("仕様件数が不一致です。");
 const next=ids.get(p.taskProgress.nextRecommendedTaskId);if(!next||["完了","対象外"].includes(next.status))warnings.push("推奨タスクを確認してください。");
 return {r,p,summary,counts,groups:grouped,warnings,next,tasks:r.tasks.map(t=>({...t,groupTitle:groups.get(t.group).title,deps:t.dependencies.map(id=>({id,title:ids.get(id).title,status:ids.get(id).status})),ready:t.status==="未着手"&&t.dependencies.every(id=>ids.get(id).status==="完了")}))};
}

function filterTasks(tasks,f={}){
 const norm=s=>String(s??"").normalize("NFKC").toLowerCase(),query=norm(f.query).trim(),terms=query.split(/\s+/).filter(Boolean),exact=tasks.some(t=>norm(t.id)===query),priorities={"高":0,"中":1,"低":2};
 return tasks.filter(t=>(exact?norm(t.id)===query:terms.every(q=>norm([t.id,t.title,t.groupTitle,t.purpose,t.type,t.priority,t.status,...(t.specificationRefs||[]),...(t.relatedPaths||[]),...t.dependencies].join(" ")).includes(q)))&&(!f.group||t.group===f.group)&&(!f.status||t.status===f.status)&&(!f.priority||t.priority===f.priority)&&(!f.ready||t.ready)&&(!f.open||!["完了","対象外"].includes(t.status))).sort((a,b)=>{let n=0;if(f.sort==="priority")n=(priorities[a.priority]??9)-(priorities[b.priority]??9);if(f.sort==="updated")n=String(b.updatedAt??"").localeCompare(String(a.updatedAt??""));if(f.sort==="created")n=String(b.createdAt??"").localeCompare(String(a.createdAt??""));return n||a.id.localeCompare(b.id);});
}

function fmtRate(m){return typeof m?.percent==="number"&&Number.isInteger(m.numerator)&&Number.isInteger(m.denominator)&&m.denominator>0&&m.numerator>=0&&m.numerator<=m.denominator&&Math.round(m.numerator/m.denominator*1000)/10===m.percent?m.percent.toFixed(1)+"%":"未算出";}

function mount(){
 const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=String(text);if(cls)n.className=cls;return n;},add=(n,...children)=>{n.append(...children);return n;},fmt=v=>v==null?"未確認":typeof v==="number"?v.toLocaleString("ja-JP"):String(v);
 let model=null;
 function card(title,value,detail){return add(el("article",null,"card"),el("p",title,"muted"),el("strong",value,"metric"),el("p",detail,"muted"));}
 function meter(title,m){const n=add(el("article",null,"card"),add(el("div",null,"between"),el("strong",title),el("span",fmtRate(m),"number")));if(fmtRate(m)!=="未算出"){const bar=el("progress");bar.max=100;bar.value=m.percent;bar.setAttribute("aria-label",title);n.append(bar,el("p",m.numerator+" / "+m.denominator,"muted"));}else n.append(el("p",m?.reason||"集計対象または件数未確定","muted"));return n;}
 function pairs(target,items){target.replaceChildren(...items.map(([k,v])=>add(el("div",null,"fact"),el("dt",k),el("dd",fmt(v)))));}
 function table(target,heads,rows){const tr=el("tr");for(const k of heads){const th=el("th",k);th.scope="col";tr.append(th);}const body=el("tbody");for(const row of rows)body.append(add(el("tr"),...row.map(v=>el("td",fmt(v)))));target.replaceChildren(add(el("thead"),tr),body);}
 function opts(id,items,first){const o=el("option",first);o.value="";$(id).replaceChildren(o,...items.map(([v,label])=>{const n=el("option",label);n.value=v;return n;}));}
 function drawTasks(){
  const list=filterTasks(model.tasks,{query:$("query").value,group:$("group").value,status:$("status-filter").value,priority:$("priority").value,sort:$("sort").value,ready:$("ready").checked,open:$("open-only").checked});
  $("result-count").textContent=list.length+" / "+model.tasks.length+"件";const target=$("task-list");target.replaceChildren();
  if(!list.length){target.append(el("p","条件に一致するタスクはありません。","card"));return;}
  for(const t of list){const d=el("details",null,"task");d.id="task-"+t.id;d.append(add(el("summary"),el("span",t.id,"task-id"),el("strong",t.title,"task-title"),el("span",t.status+" / "+t.priority,"muted")));
   const body=el("div",null,"task-body"),facts=el("dl");pairs(facts,[["グループ",t.groupTitle],["区分",t.type],["目的",t.purpose],["完了条件",t.completionCriteria],["着手可能性",t.status==="完了"?"完了済み":t.ready?(t.requiresSeparateApproval?"前提完了・別途承認必要":"前提完了・実行指示待ち"):"未着手条件外または前提未完了"],["別途承認",t.requiresSeparateApproval?"必要":"指定なし"],["実装",t.implementationStatus],["検証",t.verificationStatus],["公開",t.publicationStatus],["作成日",t.createdAt],["更新日",t.updatedAt],["完了日",t.completedAt],["関連仕様",(t.specificationRefs||[]).join(" / ")||"未確定"],["関連ファイル",(t.relatedPaths||[]).join(" / ")||"未確定"],["関連バージョン",t.relatedVersion]]);
   body.append(facts,el("h4","前提タスク"));
   if(t.deps.length){const ul=el("ul");for(const dep of t.deps){const b=el("button",dep.id+" "+dep.title+"（"+dep.status+"）","link");b.type="button";b.addEventListener("click",()=>{$("filters").reset();$("query").value=dep.id;drawTasks();const next=$("task-"+dep.id);if(next){next.open=true;next.scrollIntoView({block:"start"});next.querySelector("summary")?.focus();}});ul.append(add(el("li"),b));}body.append(ul);}else body.append(el("p","なし"));
   body.append(el("h4","変更履歴"),add(el("ul"),...(t.history||[]).map(h=>el("li",fmt(h.date)+" — "+fmt(h.from)+" → "+fmt(h.to)+"： "+fmt(h.reason)))));d.append(body);target.append(d);
  }
 }
 function render(r,p){
  model=buildModel(r,p);const x=model;$("version").textContent=r.wikiVersion;$("phase").textContent=r.phase;$("date").textContent="集計日 "+fmt(p.snapshotDate)+"（JST）";
  $("warnings").replaceChildren(...x.warnings.map(s=>el("p",s)));$("warnings").hidden=!x.warnings.length;
  $("summary").replaceChildren(card("仕様決定",fmtRate(p.specifications.major),fmt(p.specifications.major?.numerator)+" / "+fmt(p.specifications.major?.denominator)+" 大項目"),card("制作タスク",fmtRate(x.summary),x.summary.numerator+" / "+x.summary.denominator+" 件（対象外除外）"),card("確定仕様",fmt(p.specifications.approvedItemCount),"攻略・運営の詳細仕様"),card("Wiki全体完成率",fmtRate(p.release.overallWikiCompletion),"タスク完了率とは別"));
  const metrics=[["攻略カテゴリー仕様",p.specifications.guideCategories],["運営仕様",p.specifications.operationsMiddle],["管理用基本ファイル",p.inventory.managementFiles],["機能実装",p.implementation.completion],["攻略記事完成",p.articles.completion],["データ登録",p.databases.completion],["品質確認",p.qualityAndTesting.qualityCompletion],["動作検証",p.qualityAndTesting.functionalCompletion],["セキュリティ",p.qualityAndTesting.securityCompletion],["バックアップ・復元",p.qualityAndTesting.backupRestoreCompletion],["運営・自動化",p.automation.completion],["正式リリース準備",p.release.readiness]];
  const audit=p.implementation.integrationAudit;
  if(audit){pairs($("g02-audit"),[["監査対象版",audit.baselineVersion],["対象工程",audit.reviewedTasks],["仕様項目（個別適合未判定）",audit.specificationItems],["品質未確認指摘",audit.qualityUnconfirmed],["セキュリティ要確認",audit.securityReview],["登録ゲームデータ",audit.gameRecords],["正式リリース未評価条件",audit.releaseGatesUnevaluated],["監査の限界",audit.limitations]]);}
  else $("g02-audit").replaceChildren(el("p","G-02監査記録なし"));
  $("metrics").replaceChildren(...metrics.map(([k,v])=>meter(k,v)));$("groups").replaceChildren(...x.groups.map(g=>meter(g.id+". "+g.title,g.completion)));
  pairs($("states"),r.rules.statusValues.map(s=>[s,x.counts[s]]));
  const cats=new Map((p.articles.categories||[]).map(s=>[s.title,s]));table($("category-table"),["大項目","確定仕様数","現存ページ数","記事完成率"],(p.specifications.majorItems||[]).map(s=>[s.title,s.approvedItems,cats.get(s.title)?.existingMarkdownPages??"対象外",cats.has(s.title)?fmtRate(cats.get(s.title).completion):"対象外"]));
  pairs($("inventory"),[["全ファイル",p.inventory.repositoryFiles],["公開Markdown",p.inventory.markdownPages],["攻略・目次",p.inventory.guideAndCategoryPages],["テンプレート",p.inventory.templates],["JavaScript",p.inventory.javascriptFiles],["本文あり初心者記事（完成数ではない）",p.articles.substantiveBeginnerArticles?.count],["独立ゲームJSON",p.databases.independentGameJsonFiles],["管理画面",p.implementation.dashboard],["自動集計",p.implementation.automaticAggregation],["定期実行",p.automation.periodicExecution],["通知",p.automation.notifications],["正式リリース",p.release.formalRelease],["リリース日",p.release.releaseDate],["直前版デプロイ",p.qualityAndTesting.priorBuildAndDeploy?.conclusion],["現版デプロイ",p.qualityAndTesting.currentBuildAndDeploy?.conclusion]]);
  $("next").replaceChildren(el("h3",x.next?x.next.id+" "+x.next.title:"未指定"),el("p",x.next?.completionCriteria||"次の作業を確認してください。"),el("p","別途承認："+(x.next?.requiresSeparateApproval?"必要":"指定なし"),"muted"));
  const recent=x.tasks.flatMap(t=>(t.history||[]).filter(h=>h.from!==null).map((h,i)=>({id:t.id,index:i,...h}))).sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.id.localeCompare(a.id)||b.index-a.index).slice(0,8);$("recent").replaceChildren(...recent.map(h=>el("li",fmt(h.date)+" "+h.id+"： "+h.to+" — "+h.reason)));
  opts("group",r.groups.map(g=>[g.id,g.id+". "+g.title]),"全グループ");opts("status-filter",r.rules.statusValues.map(s=>[s,s]),"全状態");opts("priority",r.rules.priorityValues.map(s=>[s,s]),"全優先度");
  $("filters").reset();drawTasks();$("dashboard").hidden=false;$("load-status").textContent="JSON読み込み完了（閲覧専用）";
 }
 async function load(){model=null;$("dashboard").hidden=true;$("warnings").hidden=true;$("load-status").textContent="JSON読み込み中…";try{const data=await Promise.all(["../tasks.json","../progress.json"].map(async url=>{const res=await fetch(url,{cache:"no-store"});if(!res.ok)throw Error(url+" HTTP "+res.status);return res.json();}));render(...data);}catch(e){$("load-status").textContent="読み込み失敗："+e.message+"。ローカルHTTPまたはファイル選択を利用してください。";}}
 $("filters").addEventListener("input",()=>{if(model)drawTasks();});$("filters").addEventListener("change",()=>{if(model)drawTasks();});$("filters").addEventListener("submit",e=>e.preventDefault());$("clear").addEventListener("click",()=>{$("filters").reset();if(model)drawTasks();});$("reload").addEventListener("click",load);
 $("load-files").addEventListener("click",async()=>{model=null;$("dashboard").hidden=true;$("warnings").hidden=true;try{const t=$("tasks-file").files[0],p=$("progress-file").files[0];if(!t||!p)throw Error("2つのJSONを選択してください");if(t.size>5000000||p.size>5000000)throw Error("各ファイル5 MBまで");render(JSON.parse(await t.text()),JSON.parse(await p.text()));}catch(e){$("load-status").textContent="読み込み失敗："+e.message;}});
 if(location.protocol==="file:")$("load-status").textContent="2つのJSONを選択してください。推奨はREADMEのローカルHTTP起動方法です。";else load();
}
if(typeof document!=="undefined")document.addEventListener("DOMContentLoaded",mount);
