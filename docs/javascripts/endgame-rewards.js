/* Exchange catalogue and input-based reward planning. */
function rewardPlan(rows,quantity,minutes){
 if(!Number.isSafeInteger(quantity)||quantity<1||!rows.length)return null;
 let runs=0,known=true,overflow=false;
 const details=rows.map(({need,owned,yieldPerRun})=>{
  if(!Number.isSafeInteger(need)||need<1||!Number.isSafeInteger(owned)||owned<0||!Number.isSafeInteger(need*quantity)){known=false;return {total:null,left:null,runs:null};}
  const total=need*quantity,left=Math.max(0,total-owned);
  const r=left===0?0:Number.isSafeInteger(yieldPerRun)&&yieldPerRun>0?Math.ceil(left/yieldPerRun):null;
  if(r===null)known=false;else runs=Math.max(runs,r);
  return {total,left,runs:r};
 });
 const time=known&&Number.isFinite(minutes)&&minutes>=0?runs*minutes:null;
 if(time!==null&&!Number.isFinite(time))overflow=true;
 return {details,runs:known?runs:null,minutes:overflow?null:time};
}
function initEndgameRewards(){
 const make=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
 const norm=s=>String(s||"").normalize("NFKC").toLowerCase().trim();
 const tags=s=>s.split("、").map(x=>x.trim()).filter(Boolean);
 const integer=s=>/^\d+$/.test(String(s).trim())&&Number.isSafeInteger(Number(s))?Number(s):null;
 const fmt=n=>n.toLocaleString("ja-JP",{maximumFractionDigits:2});
 function field(label,type,min,initial=""){
  const l=make("label",label),e=make("input");e.type=type;e.value=initial;if(type==="number"){e.min=String(min);e.step="1";}l.append(e);return [l,e];
 }
 function select(label,opts){const l=make("label",label),s=make("select");opts.forEach(([v,t])=>{const o=make("option",t);o.value=v;s.append(o);});l.append(s);return [l,s];}
 document.querySelectorAll(".endgame-exchanges").forEach(root=>{
  const body=root.querySelector("tbody");if(root.dataset.ready||!body)return;root.dataset.ready="1";
  const rows=Array.from(body.rows),cell=(r,i)=>r.cells[i]?.textContent.trim()||"";
  const panel=make("div");panel.className="crafted-fields";
  const [ql,q]=field("交換品名（日英）","search",0),[ll,lo]=field("必要レベル下限","number",0),[hl,hi]=field("必要レベル上限","number",0);panel.append(ql,ll,hl);
  const facets=[[1,"コンテンツ"],[3,"種類"],[4,"職業"],[8,"用途"]].map(([i,label])=>{
   const [l,s]=select(label,[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,i))))].sort((a,b)=>a.localeCompare(b,"ja")).map(x=>[x,x])]);panel.append(l);return [i,s];
  });
  const [sl,sort]=select("並べ替え",[["lv","必要レベル：低い順"],["name","名称順"],["rating","評価：高い順"]]);panel.append(sl);
  const reset=make("button","絞り込みを解除");reset.type="button";reset.className="md-button";panel.append(reset);
  const status=make("p");status.setAttribute("role","status");root.prepend(panel,status);
  function refresh(){
   const l=integer(lo.value),h=integer(hi.value),invalid=(lo.value!==""&&l===null)||(hi.value!==""&&h===null)||(l!==null&&h!==null&&l>h);
   const level=r=>integer(cell(r,2));const rating=r=>{const v=integer(r.cells[9]?.dataset.rating);return v!==null&&v>=1&&v<=5?v:null;};
   rows.sort((a,b)=>{const byName=cell(a,0).localeCompare(cell(b,0),"ja");if(sort.value==="name")return byName;const x=sort.value==="rating"?rating(a):level(a),y=sort.value==="rating"?rating(b):level(b);if(x===null||y===null)return x===y?byName:x===null?1:-1;return (sort.value==="rating"?y-x:x-y)||byName;});
   let n=0;rows.forEach(r=>{const lv=level(r);r.hidden=invalid||!norm(cell(r,0)).includes(norm(q.value))||(l!==null&&(lv===null||lv<l))||(h!==null&&(lv===null||lv>h))||!facets.every(([i,s])=>!s.value||tags(cell(r,i)).includes(s.value));if(!r.hidden)n++;body.append(r);});
   status.textContent=invalid?"レベル範囲を確認してください。":rows.length?n+" / "+rows.length+" 件":"確認済み交換品は登録準備中です。";
  }
  panel.addEventListener("input",refresh);panel.addEventListener("change",refresh);reset.addEventListener("click",()=>{q.value=lo.value=hi.value="";facets.forEach(([,s])=>s.value="");sort.value="lv";refresh();});refresh();
 });
 document.querySelectorAll(".endgame-reward-calculator").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";
  const [ql,qty]=field("交換回数","number",1,"1"),[tl,time]=field("成功1周の所要時間（分）","number",0);time.step="any";panel.append(ql,tl);
  const list=make("div"),add=make("button","必要素材を追加"),status=make("p");add.type="button";add.className="md-button";status.setAttribute("role","status");root.append(panel,list,add,status);
  const rows=[];
  function refresh(){
   const m=time.value.trim()!==""&&time.checkValidity()?Number(time.value):null;
   const result=rewardPlan(rows.map(r=>({need:integer(r.need.value),owned:integer(r.owned.value),yieldPerRun:integer(r.yield.value)})),integer(qty.value),m);
   rows.forEach((r,i)=>{const d=result?.details[i];r.out.textContent=d&&d.total!==null?"必要総数 "+fmt(d.total)+"個 ／ 残り "+fmt(d.left)+"個 ／ "+(d.runs===null?"周回数未確定":fmt(d.runs)+"周"):"必要数・所持数を入力してください。";});
   status.textContent=!result?"交換回数と必要素材を確認してください。":result.runs===null?"必要成功周回数：計算不可（入力条件を確認）":"必要成功周回数："+fmt(result.runs)+"周 ／ 推定時間："+(result.minutes===null?"未入力":fmt(result.minutes)+"分");
  }
  function addRow(){
   const el=make("div");el.className="crafted-fields";
   const [nl,name]=field("素材名","text",0),[al,need]=field("交換1回の必要数","number",1),[bl,owned]=field("所持数","number",0),[cl,yield]=field("成功1周の獲得数","number",0);
   const out=make("span"),del=make("button","削除");del.type="button";del.className="md-button";
   const r={need,owned,yield,out};rows.push(r);el.append(nl,al,bl,cl,out,del);list.append(el);
   del.addEventListener("click",()=>{rows.splice(rows.indexOf(r),1);el.remove();refresh();});refresh();
  }
  root.addEventListener("input",refresh);add.addEventListener("click",addRow);addRow();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initEndgameRewards);else initEndgameRewards();
