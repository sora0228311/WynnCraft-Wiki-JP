/* Profession leveling estimates; no embedded game XP values. */
function professionLevelPlan(v,materials){
 const int=n=>Number.isSafeInteger(n)&&n>=0,positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
 const {current,target,start,next,goal,progress,xp,minutes,fee}=v;
 if(!int(current)||!int(target)||current<1||target<current||!int(start)||!int(goal)||goal<start||!int(progress))return null;
 if(target===current){if(goal!==start)return null;}
 else if(!int(next)||next<=start||goal<next||progress>=next-start)return null;
 const remaining=target===current?0:Math.max(0,goal-start-progress);
 const actions=remaining===0?0:positive(xp)?Math.ceil(remaining/xp):null;
 if(actions!==null&&!int(actions))return {remaining,actions:null,time:null,cost:null,materials:materials.map(()=>null)};
 const qty=materials.map(m=>actions===null||!int(m.count)||!int(actions*m.count)?null:actions*m.count);
 const time=actions===0?0:actions!==null&&positive(minutes)&&Number.isFinite(actions*minutes)?actions*minutes:null;
 let cost=actions===0?0:actions!==null&&int(fee)&&int(actions*fee)?actions*fee:null;
 if(actions!==0&&cost!==null){materials.forEach((m,i)=>{if(cost!==null){if(qty[i]===null||!int(m.price)||!int(qty[i]*m.price)||!int(cost+qty[i]*m.price))cost=null;else cost+=qty[i]*m.price;}});}
 return {remaining,actions,time,cost,materials:qty};
}
function initProfessionLeveling(){
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const fmt=n=>n===null||!Number.isFinite(n)?"未算出":n.toLocaleString("ja-JP",{maximumFractionDigits:2});
 const parse=(e)=>e.value.trim()!==""&&e.checkValidity()?Number(e.value):null;
 document.querySelectorAll(".profession-level-calculator").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";const inputs={};
  function field(parent,label,key,min=0,step="1"){const l=make("label",label),i=make("input");i.type="number";i.min=String(min);i.step=step;l.append(i);parent.append(l);if(key)inputs[key]=i;return i;}
  const skill=make("select"),label=make("label","XPデータの選択");label.append(skill);panel.append(label);
  const manual=make("option","手動入力（確認済み値・仮定）");manual.value="";skill.append(manual);
  const tables=Array.from(document.querySelectorAll(".profession-xp-table[data-skill]")).map(t=>({key:t.dataset.skill,rows:Array.from(t.querySelectorAll("tbody tr"))})).filter(t=>t.rows.length);
  tables.forEach(t=>{const op=make("option",t.key);op.value=t.key;skill.append(op);});
  [["current","現在の生活スキルレベル",1],["target","目標レベル",1],["start","現在レベル到達時の累計XP",0],["next","次レベル到達時の累計XP",0],["goal","目標レベル到達時の累計XP",0],["progress","現在レベル内の獲得XP",0],["xp","1回の獲得XP",0,"any"],["minutes","1回の所要時間（分）",0,"any"],["fee","1回の追加費用（E）",0]].forEach(([key,title,min,step])=>field(panel,title,key,min,step||"1"));
  const list=make("div"),add=make("button","材料を追加"),status=make("p"),output=make("div");add.type="button";add.className="md-button";status.setAttribute("role","status");root.append(panel,list,add,status,output);const materials=[];
  function tableXP(lv){const rows=tables.find(t=>t.key===skill.value)?.rows||[];const match=rows.filter(r=>/^\d+$/.test(r.cells[0]?.textContent.trim()||"")&&Number(r.cells[0].textContent.trim())===lv);if(match.length!==1)return "";const raw=match[0].cells[1]?.textContent.trim().replace(/,/g,"")||"";return /^\d+$/.test(raw)&&Number.isSafeInteger(Number(raw))?raw:"";}
  function refresh(){
   const auto=skill.value!=="";["start","next","goal"].forEach(k=>inputs[k].readOnly=auto);
   if(auto){const c=parse(inputs.current),g=parse(inputs.target);inputs.start.value=tableXP(c);inputs.next.value=c===null?"":tableXP(c+1);inputs.goal.value=tableXP(g);}
   const r=professionLevelPlan(Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,parse(i)])),materials.map(m=>({count:parse(m.count),price:parse(m.price)})));
   output.replaceChildren();materials.forEach((m,i)=>m.out.textContent="必要総数："+fmt(r?.materials[i]??null)+" 個");
   if(!r){status.textContent="レベル・累計XP・現在レベル内XPを確認してください。表に欠損がある場合は手動入力を使用してください。";return;}
   status.textContent="同一条件での参考推定（レシピやXPの変動は区間別に計算）";
   const t=make("table");[["残り必要XP",r.remaining],["必要採集・製作回数",r.actions],["推定時間（分）",r.time],["推定費用（E）",r.cost]].forEach(([k,v])=>{const tr=make("tr"),th=make("th",k);th.scope="row";tr.append(th,make("td",fmt(v)));t.append(tr);});output.append(t);
  }
  function addRow(){const row=make("div");row.className="crafted-fields";const name=make("input");name.placeholder="素材名・Tier";name.setAttribute("aria-label","素材名・Tier");row.append(name);const count=field(row,"1回の必要個数",null),price=field(row,"単価（E）",null),out=make("span"),del=make("button","削除");del.type="button";del.className="md-button";row.append(out,del);const m={count,price,out};materials.push(m);list.append(row);del.addEventListener("click",()=>{materials.splice(materials.indexOf(m),1);row.remove();refresh();});refresh();}
  skill.addEventListener("change",()=>{["start","next","goal"].forEach(k=>inputs[k].value="");refresh();});root.addEventListener("input",refresh);add.addEventListener("click",addRow);refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initProfessionLeveling);else initProfessionLeveling();
