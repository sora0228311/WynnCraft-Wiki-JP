/* Gathering/crafting efficiency from user-entered totals, not game formulas. */
function professionEfficiency(v){
 const nonneg=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
 const integer=x=>Number.isSafeInteger(x)&&x>=0;
 const finite=x=>Number.isFinite(x)?x:null;
 const t=nonneg(v.active)&&nonneg(v.extra)&&v.active+v.extra>0?finite(v.active+v.extra):null;
 const hourly=x=>t!==null&&nonneg(x)?finite(x*60/t):null;
 const xp=nonneg(v.xp)?v.xp:null,actions=integer(v.actions)?v.actions:null,items=integer(v.items)?v.items:null,cost=nonneg(v.cost)?v.cost:null;
 return {time:t,actions:hourly(actions),items:hourly(items),xp:hourly(xp),cost:hourly(cost),xpAction:xp!==null&&actions>0?finite(xp/actions):null,xpCost:xp!==null&&cost>0?finite(xp/cost):cost===0?"no-cost":null};
}
function initProfessionEfficiency(){
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const fmt=n=>n==="no-cost"?"費用なし（比率は対象外）":typeof n==="number"&&Number.isFinite(n)?n.toLocaleString("ja-JP",{maximumFractionDigits:2}):"未算出";
 document.querySelectorAll(".profession-efficiency-calculator").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";const inputs={};
  const mode=make("select"),ml=make("label","測定対象");[["gather","採集"],["craft","製作"]].forEach(([v,t])=>{const op=make("option",t);op.value=v;mode.append(op);});ml.append(mode);panel.append(ml);
  const fields=[["active","行動時間（分）","any"],["extra","重複しない追加時間（分）","any"],["actions","行動回数","1"],["items","素材・完成品の獲得個数","1"],["xp","生活スキルXP合計","any"],["cost","費用合計（E）","any"]];
  fields.forEach(([k,t,step])=>{const l=make("label",t),e=make("input");e.type="number";e.min="0";e.step=step;e.placeholder="未入力";l.append(e);panel.append(l);inputs[k]=e;});
  const quality=make("div"),add=make("button","品質別の獲得数を追加"),out=make("div"),status=make("p");add.type="button";add.className="md-button";status.setAttribute("role","status");root.append(panel,quality,add,status,out);const rows=[];
  const read=e=>e.value.trim()!==""&&e.checkValidity()?Number(e.value):null;
  function refresh(){
   const v=Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,read(e)])),r=professionEfficiency(v),gather=mode.value==="gather";
   quality.hidden=add.hidden=!gather;
   const qs=rows.map(x=>read(x.n)),known=qs.every(x=>Number.isSafeInteger(x)&&x>=0),duplicate=rows.some((x,i)=>{const k=x.name.value.normalize("NFKC").trim().toLowerCase();return k&&rows.some((y,j)=>j<i&&y.name.value.normalize("NFKC").trim().toLowerCase()===k);});
   const bad=gather&&(duplicate||(known&&v.items!==null&&qs.reduce((a,b)=>a+b,0)>v.items));
   status.textContent=bad?"品質内訳の重複・合計個数を確認してください。":"入力した測定条件による参考値。未入力は未算出になります。";
   const t=make("table"),labels=[["全測定時間（分）",r.time],[(gather?"採集":"製作")+"回数/時",r.actions],[(gather?"素材":"完成品")+"個数/時",r.items],[(gather?"採集":"製作")+"XP/時",r.xp],["費用（E/時）",r.cost],["1回あたりXP",r.xpAction],["XP/E",r.xpCost]];
   if(gather&&!bad)rows.forEach((x,i)=>labels.push([(x.name.value.trim()||"品質 "+(i+1))+" 個数/時",r.time!==null&&qs[i]!==null&&Number.isSafeInteger(qs[i])?qs[i]*60/r.time:null]));
   labels.forEach(([k,n])=>{const tr=make("tr"),th=make("th",k);th.scope="row";tr.append(th,make("td",fmt(n)));t.append(tr);});out.replaceChildren(t);
  }
  add.addEventListener("click",()=>{const el=make("div");el.className="crafted-fields";const name=make("input");name.placeholder="品質名（同一素材）";name.setAttribute("aria-label","品質名");const n=make("input");n.type="number";n.min="0";n.step="1";n.setAttribute("aria-label","品質別の個数");const del=make("button","削除");del.type="button";del.className="md-button";const r={name,n};rows.push(r);el.append(name,n,del);quality.append(el);del.addEventListener("click",()=>{rows.splice(rows.indexOf(r),1);el.remove();refresh();});refresh();});
  root.addEventListener("input",refresh);mode.addEventListener("change",refresh);refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initProfessionEfficiency);else initProfessionEfficiency();
