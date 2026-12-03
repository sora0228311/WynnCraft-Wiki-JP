/* Input-based combat run efficiency. All measurements are user-entered. */
function endgameEfficiency(v){
 const {attempts,successes,totalMinutes,successMinutes,xp,revenue,entry,consumables,other,items,plannedMinutes}=v;
 const nonnegative=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
 const valid=Number.isSafeInteger(attempts)&&attempts>0&&Number.isSafeInteger(successes)&&successes>=0&&successes<=attempts&&nonnegative(totalMinutes)&&totalMinutes>0;
 if(!valid)return null;
 const finite=x=>Number.isFinite(x)?x:null;
 const rate=successes/attempts,rawAverage=totalMinutes/attempts,average=rawAverage>0?finite(rawAverage):null;
 const cost=[entry,consumables,other].every(nonnegative)?finite(entry+consumables+other):null;
 const net=nonnegative(revenue)&&cost!==null?finite(revenue-cost):null;
 const hourly=x=>nonnegative(x)?finite(x*60/totalMinutes):null;
 const trials=nonnegative(plannedMinutes)&&average!==null?finite(Math.floor(plannedMinutes/average)):null;
 const project=x=>trials!==null&&nonnegative(x)?finite(x/attempts*trials):null;
 return {rate:rate*100,average,clearAverage:successes>0&&nonnegative(successMinutes)&&successMinutes>0&&successMinutes<=totalMinutes?finite(successMinutes/successes):null,clearsPerHour:hourly(successes),xpPerAttempt:nonnegative(xp)?xp/attempts:null,xpPerHour:hourly(xp),revenuePerAttempt:nonnegative(revenue)?revenue/attempts:null,revenuePerHour:hourly(revenue),cost,net,netPerHour:net!==null?finite(net*60/totalMinutes):null,itemsPerHour:hourly(items),trials,expectedClears:trials!==null?finite(trials*rate):null,projectedXP:project(xp),projectedRevenue:project(revenue),projectedNet:net!==null&&trials!==null?finite(net/attempts*trials):null,projectedItems:project(items)};
}
function initEndgameEfficiency(){
 const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const fields=[["attempts","全試行数",1,true],["successes","成功数",0,true],["totalMinutes","全試行の合計時間（分）",0,false],["successMinutes","成功試行の攻略時間合計（分・任意）",0,false],["xp","通常報酬のCombat XP合計",0,false],["revenue","E収入合計",0,false],["entry","入場費合計（E）",0,false],["consumables","消耗品費合計（E）",0,false],["other","その他費用合計（E）",0,false],["items","同一対象アイテムの獲得合計",0,true],["plannedMinutes","予定時間（分）",0,false]];
 const fmt=n=>typeof n==="number"&&Number.isFinite(n)?n.toLocaleString("ja-JP",{maximumFractionDigits:2}):"未算出";
 document.querySelectorAll(".endgame-efficiency-calculator").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";const inputs={};
  const guildRaid=root.dataset.kind==="guild-raid";
  const activeFields=guildRaid?[...fields.map(f=>f[0]==="xp"?[f[0],"個人の通常報酬Combat XP合計",f[2],f[3]]:f[0]==="revenue"?[f[0],"個人の実収入合計（E）",f[2],f[3]]:f),["guildXP","ギルドXP合計",0,false],["unsold","未売却品の推定売却額合計（E）",0,false]]:fields;
  activeFields.forEach(([key,label,min,int])=>{const l=make("label",label),i=make("input");i.type="number";i.min=String(min);i.step=int?"1":"any";i.placeholder="未入力";l.append(i);panel.append(l);inputs[key]=i;});
  const status=make("p");status.setAttribute("role","status");const result=make("div");root.append(panel,status,result);
  function refresh(){
   const v=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value.trim()!==""&&i.checkValidity()?Number(i.value):null]));
   const r=endgameEfficiency(v);result.replaceChildren();
   if(!r){status.textContent="試行数・成功数・全試行時間を確認してください。";return;}
   status.textContent="入力した測定条件に基づく参考値（将来の獲得量は保証しません）。";
   const table=make("table");const outputs=[["成功率（%）",r.rate],["平均試行時間（分）",r.average],["成功時平均攻略時間（分）",r.clearAverage],["1時間あたり成功周回数",r.clearsPerHour],["1試行あたり平均XP",r.xpPerAttempt],["1時間あたりXP",r.xpPerHour],["1試行あたり平均E収入",r.revenuePerAttempt],["1時間あたりE収入",r.revenuePerHour],["費用合計（E）",r.cost],["純利益合計（E）",r.net],["1時間あたり純利益（E）",r.netPerHour],["1時間あたり対象アイテム数",r.itemsPerHour],["指定時間内の推定試行数",r.trials],["推定成功周回数（期待値）",r.expectedClears],["推定XP",r.projectedXP],["推定E収入",r.projectedRevenue],["推定純利益（E）",r.projectedNet],["推定対象アイテム数",r.projectedItems]];
   if(guildRaid){const perHour=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0?x*60/v.totalMinutes:null;const estimate=[v.revenue,v.unsold].every(x=>typeof x==="number"&&Number.isFinite(x)&&x>=0)?v.revenue+v.unsold:null;outputs.push(["1時間あたりギルドXP",perHour(v.guildXP)],["1時間あたり推定収益（実収入＋未売却推定額、E）",perHour(estimate)],["1試行あたり対象アイテム数",typeof v.items==="number"?v.items/v.attempts:null]);}
   outputs.forEach(([label,value])=>{const tr=make("tr"),th=make("th",label);th.scope="row";tr.append(th,make("td",fmt(value)));table.append(tr);});result.append(table);
  }
  panel.addEventListener("input",refresh);refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initEndgameEfficiency);else initEndgameEfficiency();
