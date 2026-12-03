/* Comparison and ranking of editor-verified configurations. */
function initEquipmentComparison(){
 const baseRatings=["総合おすすめ度","火力性能","耐久性能","継戦能力","マナ効率","移動性能","回復・支援性能","汎用性","入手難易度","コストパフォーマンス","ビルドへの組み込みやすさ","レベリング適性","通常の探索適性","ボス戦適性","ダンジョン適性","レイド適性","Lootrun適性","ギルド戦適性","ソロ適性","パーティー適性"];
 const baseAxes=baseRatings.slice(1,7);
 const colors=["#398e69","#427bbd","#c17e32","#a45bb1"];
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const obj=(s)=>{try{const v=JSON.parse(s||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return {};}};
 const C=WikiCompare,score=C.score,val=C.finite,fmt=C.fmt;
 document.querySelectorAll(".equipment-comparison").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const subject=root.dataset.comparisonLabel||"装備";
  const contentMode=subject==="コンテンツ",materialMode=subject==="素材・Ingredients",moneyMode=subject==="生活スキル金策",professionMode=subject==="生活スキル効率",townMode=subject==="街・村",travelMode=subject==="移動手段",chestMode=subject==="宝箱巡回",lootrunMode=subject==="Lootrun地域",beaconMode=subject==="Beacon",eventMode=subject==="イベント・特殊エリア",routeMode=subject==="探索ルート",warMode=["Guild Tower性能","Guild War戦術"].includes(subject),warBuildMode=["Guild Warビルド","Guild War編成"].includes(subject),guildRaidMode=subject==="Guild Raid";
  const ratings=contentMode?["総合攻略難易度","戦闘難易度","ボス戦難易度","ギミック・パズル難易度","パルクール難易度","必要装備の水準","操作難易度","パーティー連携の難易度","ソロ攻略難易度","初回攻略難易度","安定周回の難易度","レベリング適性","金策適性","装備入手適性","素材入手適性","初心者へのおすすめ度","復帰勢へのおすすめ度","ソロ攻略適性","パーティー攻略適性","高速周回適性","総合おすすめ度"]:materialMode?["総合おすすめ度","入手難易度","コストパフォーマンス"]:moneyMode?["総合おすすめ度","金策難易度","収益の安定性","コストパフォーマンス"]:professionMode?["レベリング難易度","採集難易度","製作難易度","素材の入手難易度","必要道具・設備の水準","必要費用の評価","操作難易度","時間的負担","金策難易度","レベリング適性","金策適性","素材収集適性","装備製作適性","消耗品製作適性","初心者へのおすすめ度","復帰勢へのおすすめ度","低予算での育成適性","ソロ育成適性","パーティー育成適性","最終装備への活用度","総合おすすめ度"]:townMode?["街・村の利便性","移動拠点としての利便性","施設の充実度","周辺地域の安全性","レベリング拠点としての適性","生活スキル拠点としての適性","金策拠点としての適性","初心者へのおすすめ度","総合おすすめ度"]:travelMode?["長距離移動への適性","短距離移動への適性","地形別の移動適性","移動時の安全性","初心者へのおすすめ度","コストパフォーマンス","総合おすすめ度"]:chestMode?["巡回ルートの難易度","巡回ルートの安全性","金策適性","装備収集適性","総合おすすめ度"]:lootrunMode?["戦闘難易度","移動難易度","ビルド要求水準","金策適性","装備収集適性","総合おすすめ度"]:beaconMode?["総合おすすめ度","選択優先度"]:eventMode?["イベントの攻略難易度","特殊エリアの探索難易度","ソロ攻略適性","パーティー攻略適性","レベリング適性","金策適性","アイテム収集適性","攻略優先度","総合おすすめ度"]:routeMode?["探索ルートの難易度","戦闘難易度","移動難易度","謎解き難易度","探索ルートの安全性","レベリング適性","金策適性","アイテム収集適性","ストーリー・探索適性","初心者へのおすすめ度","ソロ探索適性","パーティー探索適性","時間効率の評価","総合おすすめ度"]:warMode?["戦闘難易度","必要装備の水準","操作難易度","パーティー連携の難易度","安定攻略への適性","高速攻略への適性","初心者へのおすすめ度"]:warBuildMode?["火力性能","耐久性能","継戦能力","マナ効率","回復・支援性能","操作難易度","装備の入手難易度","コストパフォーマンス","安定攻略への適性","高速攻略への適性","高防衛レベルへの適性","少人数攻略への適性","初心者へのおすすめ度","総合おすすめ度"]:guildRaidMode?["攻略難易度","必要装備の水準","パーティー連携の難易度","初心者へのおすすめ度","ギルド貢献への適性","総合おすすめ度"]:baseRatings;
  const axes=warBuildMode?["火力性能","耐久性能","継戦能力","マナ効率","回復・支援性能","安定攻略への適性"]:contentMode?["戦闘難易度","ボス戦難易度","ギミック・パズル難易度","パルクール難易度","操作難易度","パーティー連携の難易度"]:professionMode?["レベリング適性","金策適性","初心者へのおすすめ度","低予算での育成適性","ソロ育成適性","最終装備への活用度"]:townMode?["移動拠点としての利便性","施設の充実度","周辺地域の安全性","レベリング拠点としての適性","生活スキル拠点としての適性","金策拠点としての適性"]:travelMode?["長距離移動への適性","短距離移動への適性","地形別の移動適性","移動時の安全性","初心者へのおすすめ度","コストパフォーマンス"]:(chestMode||lootrunMode||beaconMode||eventMode||routeMode||warMode||guildRaidMode)?[]:baseAxes;
  const records=Array.from(root.querySelectorAll("tbody tr")).map((r,i)=>({i,name:r.cells[0]?.textContent.trim(),group:r.cells[1]?.textContent.trim(),condition:r.cells[2]?.textContent.trim(),source:r.cells[3]?.textContent.trim(),ratings:obj(r.dataset.ratings),values:obj(r.dataset.values),units:obj(r.dataset.units)})).filter(r=>[r.name,r.group,r.condition,r.source].every(C.knownText));
  const controls=make("div");controls.className="crafted-fields";
  function select(label,options){const l=make("label",label),s=make("select");options.forEach(([v,t])=>{const o=make("option",t);o.value=v;s.append(o);});l.append(s);controls.append(l);return s;}
  const group=select("比較条件",[...new Set(records.map(r=>r.group))].map(x=>[x,x]));
  const metric=select("評価・効率順",ratings.map(x=>["r:"+x,x]));
  function updateMetrics(){const old=metric.value;metric.replaceChildren();const keys=[...new Set(records.filter(r=>r.group===group.value).flatMap(r=>Object.keys(r.values)))].sort();const opts=ratings.map(x=>["r:"+x,x]).concat((contentMode||materialMode||moneyMode||professionMode||townMode||travelMode||chestMode||lootrunMode||beaconMode||eventMode||routeMode||warMode||warBuildMode||guildRaidMode)?keys.flatMap(k=>[["n-:"+k,k+"：高い順"],["n+:"+k,k+"：低い順"]]):[]);opts.forEach(([v,t])=>{const o=make("option",t);o.value=v;metric.append(o);});if(opts.some(([v])=>v===old))metric.value=old;else if(contentMode)metric.value="r:総合おすすめ度";}
  const numeric=select("棒グラフの指標",[]);
  const choices=make("div"),ranking=make("div"),output=make("div"),status=make("p");status.setAttribute("role","status");
  root.prepend(controls,status,choices,ranking,output);
  if(!records.length){status.textContent="確認済みの"+subject+"評価は登録準備中です。";controls.hidden=true;return;}
  let selected=[];
  const same=()=>records.filter(r=>r.group===group.value);
  function svgEl(tag,attrs,txt){const e=document.createElementNS("http://www.w3.org/2000/svg",tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(txt!==undefined)e.textContent=txt;return e;}
  function radar(rows){
   if(axes.length!==6)return;
   const valid=rows.filter(r=>axes.every(a=>score(r.ratings[a])!==null));
   if(!valid.length)return;
   const svg=svgEl("svg",{viewBox:"0 0 400 290",role:"img","aria-label":"基本性能6項目のレーダーチャート。数値は比較表を参照。"});
   const xy=(i,s)=>[200+Math.cos(-Math.PI/2+i*Math.PI/3)*95*s,145+Math.sin(-Math.PI/2+i*Math.PI/3)*95*s];
   for(let s=1;s<=5;s++)svg.append(svgEl("polygon",{points:axes.map((_,i)=>xy(i,s/5).join(",")).join(" "),fill:"none",stroke:"currentColor","stroke-opacity":0.2}));
   axes.forEach((a,i)=>{const [x,y]=xy(i,1.25);svg.append(svgEl("text",{x,y,"font-size":11,"text-anchor":"middle",fill:"currentColor"},a));});
   valid.forEach(r=>svg.append(svgEl("polygon",{points:axes.map((a,i)=>xy(i,score(r.ratings[a])/5).join(",")).join(" "),fill:colors[rows.indexOf(r)],"fill-opacity":0.12,stroke:colors[rows.indexOf(r)],"stroke-width":2})));
   output.append(svg);
   const legend=make("p",valid.map(r=>r.name).join(" ／ "));legend.textContent="レーダー：";valid.forEach(r=>{const span=make("span","● "+r.name+"　");span.style.color=colors[rows.indexOf(r)];legend.append(span);});output.append(legend);
  }
  function render(){
   const rows=selected.map(i=>records.find(r=>r.i===i)).filter(Boolean);
   choices.replaceChildren();ranking.replaceChildren();output.replaceChildren();
   const isRating=metric.value.startsWith("r:"),key=metric.value.slice(isRating?2:3),ascending=metric.value.startsWith("n+:");
   const metricValue=r=>isRating?C.legacyRating(r,key):C.legacyNumber(r,key,same());
   const ranked=C.rank(same(),metricValue,ascending);
   const ordered=[...ranked.map(x=>x.row),...same().filter(r=>metricValue(r)===null).sort((a,b)=>WikiSearch.collator.compare(a.name,b.name)||a.i-b.i)];
   status.textContent="同条件の"+subject+"から最大4件選択（"+rows.length+"/4）。";
   ordered.forEach(r=>{const l=make("label"),c=make("input");c.type="checkbox";c.checked=selected.includes(r.i);c.disabled=!c.checked&&selected.length>=4;c.addEventListener("change",()=>{selected=C.select(selected,r.i,c.checked,same().map(x=>x.i));render();});l.append(c,document.createTextNode(" "+r.name+"　"));choices.append(l);});
   ranking.append(make("strong","登録済み"+subject+"の"+(isRating?"評価":"数値")+"順："+key+(C.difficulty(key)?"（高いほど困難・要求水準が高い）":"")));
   const ol=make("ol");ranked.forEach(x=>{const li=make("li",x.row.name+"　"+(isRating?"★":"")+fmt(x.value));li.value=x.rank;ol.append(li);});ranking.append(ol);if(!ol.children.length)ranking.append(make("p","評価・比較条件・単位が確認済みの順位対象なし"));if(ordered.length>ranked.length)ranking.append(make("p","順位対象外："+(ordered.length-ranked.length)+"件（未評価・未確認・単位不一致等）"));
   const old=numeric.value,keys=[...new Set(rows.flatMap(r=>Object.keys(r.values)))].sort();numeric.replaceChildren();keys.forEach(k=>{const o=make("option",k);o.value=k;numeric.append(o);});if(keys.includes(old))numeric.value=old;
   if(!rows.length)return;
   const wrap=make("div");wrap.className="equipment-table-scroll";const table=make("table"),head=make("tr");head.append(make("th","比較項目"),...rows.map(r=>make("th",r.name)));table.append(head);
   function line(label,values){const tr=make("tr");tr.append(make("th",label),...values.map(x=>make("td",x)));table.append(tr);}
   line("条件・評価理由",rows.map(r=>r.condition));line("出典・確認日・バージョン",rows.map(r=>r.source));
   ratings.forEach(k=>line(k,rows.map(r=>{const s=C.legacyRating(r,k);return C.stars(s);})));
   keys.forEach(k=>{const base=C.legacyNumber(rows[0],k,same());line(k,rows.map((r,i)=>{const n=val(r.values[k]);if(n===null)return "未確認";const safe=C.legacyNumber(r,k,same()),unit=C.legacyUnit(k,r.units);if(safe===null)return fmt(n)+(unit?" "+unit:"")+"（単位未確認・不一致：比較対象外）";const d=i>0?C.difference(base,safe):null;return fmt(n)+" "+unit+(d?"（差 "+(d.delta>0?"+":"")+fmt(d.delta)+(d.percent===null?"":" / "+fmt(d.percent)+"%")+"）":"");}));});
   wrap.append(table);output.append(wrap);radar(rows);
   if(numeric.value){const key=numeric.value,vs=rows.map(r=>C.legacyNumber(r,key,same()));if(vs.every(v=>v===null)){output.append(make("p","棒グラフ：比較可能な同一単位の数値なし"));return;}const low=Math.min(0,...vs.filter(v=>v!==null)),high=Math.max(0,...vs.filter(v=>v!==null)),range=high-low||1;
    output.append(make("strong",key+"／"+C.legacyUnit(key,rows.find((r,i)=>vs[i]!==null)?.units)+"（0基準）"));const svg=svgEl("svg",{viewBox:"0 0 500 "+(rows.length*34+18),role:"img","aria-label":key+"の比較。数値は表を参照。"});const zero=120+(0-low)/range*350;svg.append(svgEl("line",{x1:zero,y1:0,x2:zero,y2:rows.length*34,stroke:"currentColor","stroke-opacity":0.5}));rows.forEach((r,i)=>{const y=i*34+8,n=vs[i];svg.append(svgEl("text",{x:4,y:y+13,fill:"currentColor","font-size":10},r.name.slice(0,18)));if(n!==null){const x=120+(n-low)/range*350;svg.append(svgEl("rect",{x:Math.min(x,zero),y,width:Math.abs(x-zero),height:16,fill:colors[i]}));}else svg.append(svgEl("text",{x:125,y:y+13,fill:"currentColor","font-size":11},"未確認"));});output.append(svg);}
  }
  group.addEventListener("change",()=>{selected=[];updateMetrics();render();});metric.addEventListener("change",render);numeric.addEventListener("change",render);updateMetrics();render();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initEquipmentComparison);else initEquipmentComparison();
