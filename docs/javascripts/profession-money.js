/* Reference calculations only; no assumed market fees or sale probability. */
function professionMoneyPlan(v){
 const valid=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
 const q=Number.isSafeInteger(v.quantity)&&v.quantity>0?v.quantity:null;
 const p=valid(v.price)?v.price:null,r=valid(v.rate)&&v.rate<100?v.rate/100:null,c=valid(v.cost)?v.cost:null,t=valid(v.minutes)&&v.minutes>0?v.minutes:null;
 const finite=x=>Number.isFinite(x)?x:null;
 const gross=q!==null&&p!==null?finite(q*p):null;
 const fee=gross!==null&&r!==null?finite(gross*r):null;
 const net=gross!==null&&fee!==null&&c!==null?finite(gross-fee-c):null;
 const hourly=net!==null&&t!==null?finite(net*60/t):null;
 const grossHourly=gross!==null&&t!==null?finite(gross*60/t):null;
 const margin=net!==null&&gross>0?finite(net/gross*100):null;
 const breakEven=q!==null&&r!==null&&c!==null?finite(Math.ceil(c/(q*(1-r)))):null;
 const remaining=valid(v.target)&&valid(v.balance)?Math.max(0,v.target-v.balance):null;
 function time(amount){if(amount===null)return null;if(amount===0)return 0;return hourly===null?null:hourly<=0?"unreachable":finite(amount/hourly);}
 return {gross,fee,net,hourly,grossHourly,margin,breakEven,remaining,goalTime:time(remaining),payback:time(valid(v.investment)?v.investment:null)};
}
function initProfessionMoney(){
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const fmt=n=>n==="unreachable"?"現在の純利益では達成不可":typeof n==="number"&&Number.isFinite(n)?n.toLocaleString("ja-JP",{maximumFractionDigits:2}):"未算出";
 document.querySelectorAll(".profession-money-calculator").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";const inputs={};
  const fields=[["quantity","売却個数",1,"1"],["price","1個の売却単価（E）",0,"1"],["rate","売上比例手数料率（%）",0,"any"],["cost","その他費用合計（E）",0,"1"],["minutes","全所要時間（分）",0,"any"],["investment","未回収の初期投資（E）",0,"1"],["balance","現在の所持金（E）",0,"1"],["target","目標金額（E）",0,"1"]];
  fields.forEach(([key,label,min,step])=>{const l=make("label",label),e=make("input");e.type="number";e.min=String(min);e.step=step;e.placeholder="未入力";if(key==="rate")e.max="100";l.append(e);panel.append(l);inputs[key]=e;});
  const status=make("p");status.setAttribute("role","status");const output=make("div");root.append(panel,status,output);
  function refresh(){
   const v=Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,e.value.trim()!==""&&e.checkValidity()?Number(e.value):null]));
   const r=professionMoneyPlan(v);status.textContent=v.rate===100?"手数料率は100%未満で指定してください。":"すべて売却できた場合の参考値。未知の値は未算出になります。";
   const table=make("table");[["推定売却収益（E）",r.gross],["比例手数料（E）",r.fee],["推定純利益（E）",r.net],["利益率（%）",r.margin],["毎時推定売却収益（E/h）",r.grossHourly],["毎時純利益（E/h）",r.hourly],["損益分岐単価（E/個）",r.breakEven],["目標までの残り金額（E）",r.remaining],["目標金額までの推定時間（h）",r.goalTime],["初期投資回収時間（h）",r.payback]].forEach(([label,value])=>{const tr=make("tr"),th=make("th",label);th.scope="row";tr.append(th,make("td",fmt(value)));table.append(tr);});output.replaceChildren(table);
  }
  panel.addEventListener("input",refresh);refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initProfessionMoney);else initProfessionMoney();
