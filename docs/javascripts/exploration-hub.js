/* Exploration hub: verified game coordinates only. No external map data or game sync. */
function initExplorationHub(){
 const el=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
 const norm=s=>String(s??"").normalize("NFKC").toLowerCase().trim(),arr=x=>Array.isArray(x)?x.filter(v=>typeof v==="string"):[];
 const finite=x=>typeof x==="number"&&Number.isFinite(x),num=x=>finite(x)&&x>=0?x:null,grade=x=>Number.isInteger(x)&&x>=1&&x<=5?x:null;
 const validId=x=>typeof x==="string"&&x.length>0&&x.length<=256&&!/[\x00-\x1f]/.test(x);
 const manualKey="wynnwiki:exploration:manual:v1",discoveryKey="wynnwiki:discovery:found:v1";
 const validKey=k=>typeof k==="string"&&k.length<=1024&&(k===manualKey||k===discoveryKey||(/^wynnwiki:quest:\/[^\x00-\x1f]+:[^:]+:[^:]+$/.test(k)));
 const read=k=>{const a=JSON.parse(localStorage.getItem(k)||"[]");if(!Array.isArray(a)||!a.every(validId))throw Error("保存形式不正");return new Set(a);};
 const write=(k,a)=>localStorage.setItem(k,JSON.stringify([...a]));
 const cmp=new Intl.Collator("ja",{numeric:true,sensitivity:"base"});
 document.querySelectorAll(".exploration-hub").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  let raw;try{raw=JSON.parse(root.querySelector('script[type="application/json"]').textContent);}catch{raw=null;}
  if(!Array.isArray(raw)){root.append(el("p","統合台帳の形式を確認してください。"));return;}
  const candidates=raw.filter(r=>r&&typeof r==="object"&&validId(r.id)&&typeof r.name==="string"&&r.name&&typeof r.type==="string"&&r.type&&typeof r.region==="string"&&r.region&&r.source&&r.checkedAt&&r.gameVersion);
  const counts=new Map();candidates.forEach(r=>counts.set(r.id,(counts.get(r.id)||0)+1));
  const records=candidates.filter(r=>counts.get(r.id)===1);
  const coords=r=>Number.isSafeInteger(r.x)&&Number.isSafeInteger(r.z)&&Math.abs(r.x)<=30000000&&Math.abs(r.z)<=30000000;
  function target(r){const p=r.progress;if(!p)return null;if(p.kind==="manual")return {key:manualKey,ids:[r.id],edit:true};if(p.kind==="discovery"&&validId(p.id))return {key:discoveryKey,ids:[p.id],edit:true};if(p.kind==="quest"&&validKey(p.key)&&p.key.startsWith("wynnwiki:quest:")&&Array.isArray(p.steps)&&p.steps.length&&p.steps.every(validId))return {key:p.key,ids:[...new Set(p.steps)].sort(),edit:false};return null;}
  const signatures=new Map();records.forEach(r=>{const p=target(r);if(p){const k=JSON.stringify([p.key,p.ids]);signatures.set(k,(signatures.get(k)||0)+1);}});
  const tracked=r=>{const p=target(r);return p&&signatures.get(JSON.stringify([p.key,p.ids]))===1?p:null;};
  let cache=new Map(),storageOK=true;
  function load(){cache=new Map();storageOK=true;for(const r of records){const p=tracked(r);if(p&&!cache.has(p.key)){try{cache.set(p.key,read(p.key));}catch{cache.set(p.key,null);storageOK=false;}}}}
  function complete(r){const p=tracked(r),a=p?cache.get(p.key):null;return a instanceof Set?p.ids.every(x=>a.has(x)):null;}
  const controls=el("div");controls.className="quest-controls";
  const field=(t,e)=>{const l=el("label",t);l.append(e);controls.append(l);return e;};
  const input=(t,type="search")=>{const i=el("input");i.type=type;if(type==="number"){i.min="0";i.step="any";}return field(t,i);};
  function select(t,values){const s=el("select");values.forEach(([v,label])=>{const o=el("option",label);o.value=v;s.append(o);});return field(t,s);}
  const q=input("名称・施設・NPC"),condition=input("解放条件"),lv=input("必要レベル上限","number"),rec=input("推奨レベル上限","number"),xp=input("獲得XP下限","number"),minutes=input("所要時間上限（分）","number");
  const visible=()=>records.filter(r=>spoiler.checked||!r.spoiler);
  const spoiler=el("input");spoiler.type="checkbox";field("ネタバレ地点を表示",spoiler);
  const facets=[["province","地方"],["region","地域"],["town","街・村"],["type","種類"],["facilities","施設"],["rewards","報酬"],["purposes","目的"]].map(([k,t])=>[k,select(t,[["","すべて"]])]);
  const values=(r,k)=>Array.isArray(r[k])?arr(r[k]):typeof r[k]==="string"&&r[k]?[r[k]]:[];
  function fillFacets(){for(const [k,s] of facets){const old=s.value;s.replaceChildren();for(const v of ["",...[...new Set(visible().flatMap(r=>values(r,k)))].sort(cmp.compare)]){const o=el("option",v||"すべて");o.value=v;s.append(o);}if([...s.options].some(o=>o.value===old))s.value=old;}}
  const progress=select("探索進捗",[["","すべて"],["done","達成済み"],["todo","未達成"],["none","対象外・未確認"]]);
  const sort=select("並べ替え",[["name","名称順"],["difficulty","難易度：低い順"],["priority","優先度：高い順"],["rating","おすすめ度：高い順"]]);
  const view=select("表示",[["both","地図・一覧"],["map","座標図"],["list","一覧"]]);
  const reset=el("button","検索条件リセット");reset.type="button";reset.className="md-button";controls.append(reset);
  const status=el("p"),notice=el("p"),summary=el("div"),detail=el("div"),mapPanel=el("div"),tablePanel=el("div");status.setAttribute("role","status");notice.setAttribute("role","status");tablePanel.className="gathering-table-scroll";root.append(controls,status,summary,mapPanel,detail,tablePanel,notice);
  const toolbar=el("div");toolbar.className="quest-controls";mapPanel.append(toolbar);
  const ns="http://www.w3.org/2000/svg",svgEl=(tag,attrs,t)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(t!==undefined)e.textContent=t;return e;};
  const svg=svgEl("svg",{viewBox:"0 0 720 440",role:"group","aria-label":"ゲーム内X/Z座標図",width:"100%",height:"auto"});mapPanel.append(svg);
  const palette=["#398e69","#427bbd","#c17e32","#a45bb1","#c44f66","#777e40","#2b9396","#a06b43"],types=[...new Set(records.map(r=>r.type))].sort(cmp.compare),color=r=>palette[types.indexOf(r.type)%palette.length]||"#777";
  let rows=[],selected=null,zoom=1,dx=0,dz=0;
  function button(parent,label,fn){const b=el("button",label);b.type="button";b.className="md-button";b.addEventListener("click",fn);parent.append(b);return b;}
  button(toolbar,"拡大",()=>{zoom=Math.min(32,zoom*1.4);draw();});button(toolbar,"縮小",()=>{zoom=Math.max(.25,zoom/1.4);draw();});for(const [label,x,z] of [["←",-1,0],["→",1,0],["↑",0,-1],["↓",0,1]])button(toolbar,label,()=>{dx+=x*80;dz+=z*80;draw();});button(toolbar,"表示位置リセット",()=>{zoom=1;dx=dz=0;draw();});
  if(mapPanel.requestFullscreen)button(toolbar,"全画面切替",async()=>{try{if(document.fullscreenElement===mapPanel)await document.exitFullscreen();else await mapPanel.requestFullscreen();}catch{notice.textContent="全画面表示を利用できません。";}});
  const legend=el("p");mapPanel.append(legend);
  function draw(){svg.replaceChildren();const pts=rows.filter(coords);legend.replaceChildren();for(const t of [...new Set(pts.map(r=>r.type))]){const s=el("span","● "+t+"　");s.style.color=color({type:t});legend.append(s);}svg.append(svgEl("rect",{x:1,y:1,width:718,height:438,fill:"none",stroke:"currentColor","stroke-opacity":.3}));if(!pts.length){svg.append(svgEl("text",{x:360,y:220,"text-anchor":"middle",fill:"currentColor"},"確認済み座標なし"));return;}
   const xs=pts.map(r=>r.x),zs=pts.map(r=>r.z),xmin=Math.min(...xs),xmax=Math.max(...xs),zmin=Math.min(...zs),zmax=Math.max(...zs),scale=Math.min(640/Math.max(1,xmax-xmin),360/Math.max(1,zmax-zmin))*zoom;
   const xy=r=>[360+(r.x-(xmin+xmax)/2)*scale-dx,220+(r.z-(zmin+zmax)/2)*scale-dz];
   svg.append(svgEl("text",{x:12,y:20,fill:"currentColor","font-size":12},"X →　Z ↓　座標図（地形なし）"));
   for(const r of pts){if(!validId(r.route)||!Number.isInteger(r.order))continue;const next=pts.filter(s=>s.route===r.route&&s.order===r.order+1);if(next.length!==1)continue;const [x1,y1]=xy(r),[x2,y2]=xy(next[0]);svg.append(svgEl("line",{x1,y1,x2,y2,stroke:color(r),"stroke-width":2,"stroke-dasharray":"5 4"}));}
   for(const r of pts){const [x,y]=xy(r),g=svgEl("g",{role:"button",tabindex:"0","aria-label":r.name+" "+r.x+" "+r.z});g.append(svgEl("circle",{cx:x,cy:y,r:9,fill:color(r),stroke:"currentColor","stroke-width":selected===r.id?3:1}));if(Number.isInteger(r.order))g.append(svgEl("text",{x,y:y+3,"text-anchor":"middle",fill:"#fff","font-size":9},r.order));g.append(svgEl("title",{},r.name+" X:"+r.x+" Z:"+r.z));const activate=()=>{selected=r.id;showDetail();draw();};g.addEventListener("click",activate);g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate();}});svg.append(g);}
  }
  function link(r,parent){if(typeof r.url!=="string"||!r.url)return;try{const u=new URL(r.url,location.href);if(u.origin!==location.origin||!/^https?:$/.test(u.protocol))return;const a=el("a","個別記事");a.href=u.href;parent.append(a);}catch{}}
  function showDetail(){detail.replaceChildren();const r=rows.find(s=>s.id===selected);if(!r)return;detail.append(el("h3",r.name),el("p",r.type+" ／ "+r.region),el("p",coords(r)?"X: "+r.x+"　Y: "+(Number.isSafeInteger(r.y)?r.y:"未確認")+"　Z: "+r.z:"座標未確認"),el("p","出典："+r.source+" ／ "+r.checkedAt+" ／ "+r.gameVersion));link(r,detail);if(coords(r)&&Number.isSafeInteger(r.y))button(detail,"X Y Z をコピー",async()=>{try{await navigator.clipboard.writeText([r.x,r.y,r.z].join(" "));notice.textContent="座標をコピーしました。";}catch{notice.textContent="コピーできません。表示座標を選択してください。";}});}
  function setDone(r,on){const p=tracked(r);if(!p||!p.edit)return;try{const a=read(p.key);for(const id of p.ids)on?a.add(id):a.delete(id);write(p.key,a);notice.textContent="進捗を保存しました。";}catch{notice.textContent="進捗を保存できません。";}refresh();}
  function stats(){summary.replaceChildren();const all=records.filter(r=>tracked(r)),known=all.filter(r=>complete(r)!==null),safe=visible().filter(r=>tracked(r)&&complete(r)!==null);function bar(label,a){const done=a.filter(r=>complete(r)).length;const p=el("p",label+"："+(a.length?done+" / "+a.length+"（"+(100*done/a.length).toFixed(1)+"%）":"未算出"));summary.append(p);if(a.length){const m=el("progress");m.max=a.length;m.value=done;m.setAttribute("aria-label",label);summary.append(m);}}
   bar("全体（登録済み・集計可能な目標）",known);summary.append(el("p","未達成："+known.filter(r=>!complete(r)).length+"件 ／ 状態不明："+(all.length-known.length)+"件"));
   for(const k of ["region","type"])for(const v of [...new Set(safe.map(r=>r[k]))].sort(cmp.compare))bar(v,safe.filter(r=>r[k]===v));
   if(!storageOK)summary.append(el("p","一部の保存データを読み取れません。"));
  }
  function refresh(){load();const limit=e=>e.value===""?null:Number(e.value),limits=[lv,rec,xp,minutes],invalid=limits.some(e=>e.value!==""&&(!e.checkValidity()||!Number.isFinite(Number(e.value))||Number(e.value)<0));const upper=(v,e)=>limit(e)===null||(num(v)!==null&&v<=limit(e)),lower=(v,e)=>limit(e)===null||(num(v)!==null&&v>=limit(e));
   rows=invalid?[]:visible().filter(r=>norm([r.name,r.yomi,...arr(r.facilities)].join(" ")).includes(norm(q.value))&&norm(arr(r.conditions).join(" ")).includes(norm(condition.value))&&upper(r.level,lv)&&upper(r.recommended,rec)&&lower(r.xp,xp)&&upper(r.minutes,minutes)&&facets.every(([k,s])=>!s.value||values(r,k).includes(s.value))&&(!progress.value||(progress.value==="done"?complete(r)===true:progress.value==="todo"?complete(r)===false:complete(r)===null)));
   rows.sort((a,b)=>{const tie=cmp.compare(a.name,b.name);if(sort.value==="name")return tie;const x=grade(a[sort.value]),y=grade(b[sort.value]);if(x===null||y===null)return x===y?tie:x===null?1:-1;return (sort.value==="difficulty"?x-y:y-x)||tie;});
   status.textContent=invalid?"数値条件を確認してください。":records.length?rows.length+" 件（登録済み）":"確認済み探索データは登録準備中です。";if(raw.length!==records.length)status.textContent+=" 無効・重複IDの行は除外しました。";
   stats();tablePanel.replaceChildren();const table=el("table"),head=el("tr");["名称","種類・地域","必要/推奨Lv","座標 X Y Z","達成状況","記事"].forEach(t=>{const th=el("th",t);th.scope="col";head.append(th);});const thead=el("thead");thead.append(head);table.append(thead);const body=el("tbody");
   rows.forEach(r=>{const tr=el("tr"),name=el("td");button(name,r.name,()=>{selected=r.id;showDetail();draw();});const p=tracked(r),d=complete(r),td=el("td"),article=el("td");if(p?.edit&&d!==null){const cb=el("input");cb.type="checkbox";cb.checked=d;cb.setAttribute("aria-label",r.name+" を達成済みにする");cb.addEventListener("change",()=>setDone(r,cb.checked));td.append(cb,document.createTextNode(d?" 達成済み":" 未達成"));}else td.textContent=d===null?"対象外・未確認":d?"達成済み（個別記事）":"未達成（個別記事）";link(r,article);tr.append(name,el("td",r.type+" / "+r.region),el("td",(num(r.level)??"未確認")+" / "+(num(r.recommended)??"未確認")),el("td",coords(r)?[r.x,Number.isSafeInteger(r.y)?r.y:"未確認",r.z].join(" "):"未確認"),td,article);body.append(tr);});table.append(body);tablePanel.append(table);
   mapPanel.hidden=view.value==="list";tablePanel.hidden=view.value==="map";showDetail();draw();
  }
  spoiler.addEventListener("change",()=>{selected=null;fillFacets();refresh();});controls.addEventListener("input",refresh);controls.addEventListener("change",refresh);reset.addEventListener("click",()=>{[q,condition,lv,rec,xp,minutes].forEach(e=>e.value="");spoiler.checked=false;fillFacets();facets.forEach(([,s])=>s.value="");progress.value="";sort.value="name";view.value="both";selected=null;zoom=1;dx=dz=0;refresh();});
  const backup=el("div");backup.append(el("h3","Wiki進捗のバックアップ"));root.append(backup);
  button(backup,"JSONエクスポート",()=>{try{const entries={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(validKey(k))entries[k]=[...read(k)];}const url=URL.createObjectURL(new Blob([JSON.stringify({format:"wynnwiki-progress",version:1,entries},null,2)],{type:"application/json"}));const a=el("a");a.href=url;a.download="wynnwiki-progress.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notice.textContent="進捗JSONを出力しました。";}catch{notice.textContent="進捗を出力できません。";}});
  const file=el("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","進捗バックアップJSON");backup.append(file);
  button(backup,"JSONを取り込む（既存と統合）",async()=>{try{const f=file.files?.[0];if(!f||f.size>2000000)throw Error();const v=JSON.parse(await f.text());if(v?.format!=="wynnwiki-progress"||v.version!==1||!v.entries||typeof v.entries!=="object"||Array.isArray(v.entries))throw Error();const pairs=Object.entries(v.entries);if(pairs.length>2000||pairs.some(([k,a])=>!validKey(k)||!Array.isArray(a)||a.length>10000||!a.every(validId)))throw Error();const merged=pairs.map(([k,a])=>[k,new Set([...read(k),...a])]);if(!window.confirm("バックアップの"+pairs.length+"件の保存キーを既存進捗と統合しますか？"))return;for(const [k,a] of merged)write(k,a);notice.textContent="進捗を統合しました。";refresh();}catch{notice.textContent="形式・サイズ・保存権限を確認してください。一部書き込み済みの場合があります。";}});
  button(backup,"統合台帳の手動進捗を一括リセット",()=>{if(!window.confirm("統合台帳の手動目標と対応するDiscoveryのチェックを解除します。個別記事の攻略手順は保持します。よろしいですか？"))return;try{const keys=new Map();records.forEach(r=>{const p=tracked(r);if(p?.edit){if(!keys.has(p.key))keys.set(p.key,read(p.key));p.ids.forEach(id=>keys.get(p.key).delete(id));}});for(const [k,a] of keys)write(k,a);notice.textContent="対象の手動進捗をリセットしました。";refresh();}catch{notice.textContent="リセットできません。一部変更済みの場合があります。";}});
  fillFacets();refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initExplorationHub);else initExplorationHub();
