/* Observed prices only. E = base currency. */
function initMarketTools(){
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const integer=s=>/^\d+$/.test(String(s).trim())&&Number.isSafeInteger(Number(s))?Number(s):null;
 const stamp=s=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(s)?Date.parse(s):NaN;
 const norm=WikiSearch.normalize;
 function input(label,type,min){const l=make("label",label),e=make("input");e.type=type;if(type==="number"){e.min=String(min??0);e.step="1";}l.append(e);return [l,e];}
 function select(label,options){const l=make("label",label),s=make("select");options.forEach(([v,t])=>{const o=make("option",t);o.value=v;s.append(o);});l.append(s);return [l,s];}
 document.querySelectorAll(".emerald-converter").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";
  const [al,amount]=input("数量","number",0),[ul,unit]=select("通貨",[["1","E"],["64","EB"],["4096","LE"]]);amount.value="1";
  const out=make("p");out.setAttribute("role","status");panel.append(al,ul);root.append(panel,out);
  const refresh=()=>{const n=integer(amount.value),e=n===null?null:n*Number(unit.value);out.textContent=e===null||!Number.isSafeInteger(e)?"有効な整数を入力してください。":e.toLocaleString("ja-JP")+" E ＝ "+Math.floor(e/4096)+" LE "+Math.floor(e%4096/64)+" EB "+(e%64)+" E";};
  panel.addEventListener("input",refresh);panel.addEventListener("change",refresh);refresh();
 });
 document.querySelectorAll(".market-catalogue").forEach(root=>{
  if(root.dataset.ready)return;const body=root.querySelector("tbody");if(!body)return;root.dataset.ready="1";
  const rows=Array.from(body.rows),cell=(r,i)=>r.cells[i]?.textContent.trim()||"",price=r=>integer(cell(r,3));
  rows.forEach(r=>{const t=stamp(cell(r,4));const status=price(r)===null||!Number.isFinite(t)||t>Date.now()||!["出品","成約"].includes(cell(r,2))||!cell(r,5)||cell(r,5)==="未確認"?"未確認":Date.now()-t>=30*86400000?"古い相場":"観測値（最新保証なし）";if(r.cells[6])r.cells[6].textContent=status;});
  const panel=make("div");panel.className="crafted-fields";
  const [ql,q]=input("アイテム名","search"),[ll,lo]=input("価格下限（E）","number",0),[hl,hi]=input("価格上限（E）","number",0),[kl,kind]=select("価格区分",[["","すべて"],["出品","出品"],["成約","成約"]]),[sl,sort]=select("並べ替え",[["date","調査日時：新しい順"],["asc","価格：低い順"],["desc","価格：高い順"]]);panel.append(ql,ll,hl,kl,sl);const reset=make("button","絞り込みを解除");reset.type="button";reset.className="md-button";panel.append(reset);
  const count=make("p");count.setAttribute("role","status");root.prepend(panel,count);
  function refresh(){
   const a=integer(lo.value),b=integer(hi.value);let n=0;
   const invalid=(lo.value!==""&&a===null)||(hi.value!==""&&b===null)||(a!==null&&b!==null&&a>b);
   rows.sort((x,y)=>{if(sort.value==="date")return (stamp(cell(y,4))||0)-(stamp(cell(x,4))||0);const p=price(x),r=price(y);return p===null?r===null?0:1:r===null?-1:sort.value==="asc"?p-r:r-p;});
   rows.forEach(r=>{const p=price(r);r.hidden=invalid||!WikiSearch.matchRow(r,[0],q.value)||!!kind.value&&cell(r,2)!==kind.value||(a!==null&&(p===null||p<a))||(b!==null&&(p===null||p>b));if(!r.hidden)n++;body.append(r);});
   count.textContent=invalid?"価格範囲を確認してください。":WikiSearch.countText(n,rows.length,"確認済み相場は登録準備中です。");
  }
  panel.addEventListener("input",refresh);panel.addEventListener("change",refresh);reset.addEventListener("click",()=>{q.value=lo.value=hi.value=kind.value="";sort.value="date";refresh();});refresh();
 });
 document.querySelectorAll(".market-history").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const points=Array.from(root.querySelectorAll("tbody tr")).map(r=>[stamp(r.cells[0]?.textContent.trim()||""),integer(r.cells[1]?.textContent||"")]).filter(([t,p])=>Number.isFinite(t)&&p!==null).sort((a,b)=>a[0]-b[0]);
  if(points.length<2||points[0][0]===points.at(-1)[0]){root.prepend(make("p","グラフは異なる日時の確認済み観測値が2件以上必要です。"));return;}
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 640 240");svg.setAttribute("role","img");svg.setAttribute("aria-label","価格観測点の推移。詳細は下の表を参照。");svg.style.width="100%";
  const min=points[0][0],max=points.at(-1)[0],top=Math.max(1,...points.map(p=>p[1]));
  const coords=points.map(([t,p])=>[64+(t-min)/(max-min)*552,200-p/top*176]);
  function el(tag,attrs){const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));svg.append(e);return e;}
  el("path",{d:"M64 24V200H616",fill:"none",stroke:"currentColor"});
  el("text",{x:5,y:24,fill:"currentColor","font-size":10}).textContent=top.toLocaleString("ja-JP")+" E";
  el("text",{x:48,y:200,fill:"currentColor","font-size":10}).textContent="0";
  coords.forEach(([x,y],i)=>{const c=el("circle",{cx:x,cy:y,r:4,fill:"#319568"});const t=document.createElementNS(ns,"title");t.textContent=new Date(points[i][0]).toISOString()+": "+points[i][1]+" E";c.append(t);});
  el("text",{x:64,y:222,fill:"currentColor","font-size":10}).textContent=new Date(min).toISOString().slice(0,10);
  el("text",{x:616,y:222,fill:"currentColor","font-size":10,"text-anchor":"end"}).textContent=new Date(max).toISOString().slice(0,10);
  root.prepend(svg);
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initMarketTools);else initMarketTools();
