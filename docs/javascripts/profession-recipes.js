/* Recipe planning: arithmetic and editable layout only, no game stat assumptions. */
function recipeStockPlan(count,fee,rows){
 const safe=WikiCalc.integer;
 if(!safe(count)||count<1||!Array.isArray(rows)||!rows.length||rows.some(r=>!r||typeof r!=="object"))return null;
 const feeTotal=safe(fee)&&safe(count*fee)?count*fee:null;
 let gross=feeTotal,purchase=feeTotal;
 const details=rows.map(r=>{
  const total=safe(r.need)&&r.need>0&&safe(r.need*count)?r.need*count:null;
  const short=total!==null&&safe(r.owned)?Math.max(0,total-r.owned):null;
  const add=(sum,n)=>sum!==null&&n!==null&&(n===0||safe(r.price))&&safe(sum+n*(n===0?0:r.price))?sum+n*(n===0?0:r.price):null;
  gross=add(gross,total);purchase=add(purchase,short);
  return {total,short};
 });
 return {details,gross,purchase};
}
function initProfessionRecipes(){
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const read=WikiCalc.read;
 const fmt=n=>WikiCalc.format(n,0);
 function number(parent,label,min,value=""){const l=make("label",label),e=make("input");e.type="number";e.min=String(min);e.step="1";e.value=value;l.append(e);parent.append(l);return e;}
 function btn(t){const e=make("button",t);e.type="button";e.className="md-button";return e;}
 document.querySelectorAll(".profession-recipe-stock").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";const count=number(panel,"作成回数",1,"1"),fee=number(panel,"1回の追加費用（E）",0);
  const list=make("div"),add=btn("材料を追加"),status=make("p");status.setAttribute("role","status");root.append(panel,list,add,status);const rows=[];
  function refresh(){
   const keys=rows.map(r=>r.name.value.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase()),duplicate=keys.some((k,i)=>k&&keys.indexOf(k)!==i);
   const r=recipeStockPlan(read(count),read(fee),rows.map(x=>({need:read(x.need),owned:read(x.owned),price:read(x.price)})));
   rows.forEach((x,i)=>{const d=duplicate?null:r?.details[i];x.out.textContent=d?"必要総数 "+fmt(d.total)+" 個 ／ 不足 "+fmt(d.short)+" 個":"必要数：未算出";});
   status.textContent=duplicate?"同じ素材・品質の行を合算してください。":!r?"作成回数と材料を確認してください。":"全量購入相当費用 "+fmt(r.gross)+" E ／ 不足分購入支出 "+fmt(r.purchase)+" E";
  }
  function addRow(){const el=make("div");el.className="crafted-fields";const name=make("input");name.placeholder="素材名・Tier（同じものは1行に集約）";name.setAttribute("aria-label","素材名・Tier");el.append(name);const need=number(el,"1回の必要個数",1),owned=number(el,"所持個数",0),price=number(el,"単価（E）",0),out=make("span"),del=btn("削除");el.append(out,del);const x={name,need,owned,price,out};rows.push(x);list.append(el);del.addEventListener("click",()=>{rows.splice(rows.indexOf(x),1);el.remove();refresh();});refresh();}
  add.addEventListener("click",addRow);root.addEventListener("input",refresh);addRow();
 });
 document.querySelectorAll(".profession-recipe-layout").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";const nr=number(panel,"行数（任意の書式）",1),nc=number(panel,"列数（任意の書式）",1);nr.max=nc.max="8";
  const generate=btn("配置案を作成"),output=make("div"),status=make("p");status.setAttribute("role","status");panel.append(generate);root.append(panel,status,output);
  generate.addEventListener("click",()=>{
   const r=read(nr),c=read(nc);if(!Number.isInteger(r)||!Number.isInteger(c)||r<1||r>8||c<1||c>8){output.replaceChildren();status.textContent="行・列を1～8の整数で指定してください。";return;}
   output.replaceChildren();status.textContent="任意の配置書式です。ゲーム内の枠数・性能・有効性は判定しません。";
   ["A","B"].forEach(k=>{output.append(make("h4","配置案 "+k));const wrap=make("div");wrap.className="gathering-table-scroll";const table=make("table");for(let i=1;i<=r;i++){const tr=make("tr");for(let j=1;j<=c;j++){const td=make("td"),e=make("input");e.type="text";e.placeholder="空き／材料名";e.setAttribute("aria-label","配置案"+k+" "+i+"行"+j+"列");td.append(e);tr.append(td);}table.append(tr);}wrap.append(table);output.append(wrap);});
  });
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initProfessionRecipes);else initProfessionRecipes();
