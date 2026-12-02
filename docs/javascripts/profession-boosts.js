/* Input-based XP modifier arithmetic, not a verified game stacking formula. */
function professionBoostEstimate(base,bonuses,mode){
 if(typeof base!=="number"||!Number.isFinite(base)||base<0||!bonuses.length||bonuses.some(p=>typeof p!=="number"||!Number.isFinite(p))||!["add","multiply"].includes(mode))return null;
 if(mode==="multiply"&&bonuses.some(p=>p< -100))return null;
 const multiplier=mode==="add"?1+bonuses.reduce((a,b)=>a+b,0)/100:bonuses.reduce((a,b)=>a*(1+b/100),1);
 const xp=base*multiplier,total=(multiplier-1)*100;
 return multiplier>=0&&Number.isFinite(xp)&&Number.isFinite(total)?{total,xp}:null;
}
function initProfessionBoosts(){
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const read=e=>e.value.trim()!==""&&e.checkValidity()?Number(e.value):null;
 const fmt=n=>n.toLocaleString("ja-JP",{maximumFractionDigits:6});
 document.querySelectorAll(".profession-boost-calculator").forEach(root=>{
  if(root.dataset.ready)return;root.dataset.ready="1";
  const panel=make("div");panel.className="crafted-fields";
  function field(parent,title,el){const l=make("label",title);l.append(el);parent.append(l);return el;}
  function choice(title,options){const s=make("select");options.forEach(([v,t])=>{const o=make("option",t);o.value=v;s.append(o);});return field(panel,title,s);}
  const kind=choice("XPの種類",[["gather","Gathering XP"],["craft","Crafting XP"]]);
  const mode=choice("確認済みの計算方式を選択",[["","未選択"],["add","単純加算（仮定）"],["multiply","倍率乗算（仮定）"]]);
  const base=make("input");base.type="number";base.min="0";base.step="any";field(panel,"基礎XP（補正前）",base);
  const rows=make("div"),add=make("button","補正を追加"),status=make("p");add.type="button";add.className="md-button";status.setAttribute("role","status");root.append(panel,rows,add,status);
  const data=[];
  function refresh(){const r=professionBoostEstimate(read(base),data.map(x=>read(x.input)),mode.value);status.textContent=r?(kind.value==="gather"?"Gathering XP":"Crafting XP")+"：合計補正 "+fmt(r.total)+"% ／ 適用後XP "+fmt(r.xp)+"（丸め前・参考値）":"基礎XP・補正率・計算方式を確認してください。";}
  function addRow(){const row=make("div");row.className="crafted-fields";const name=make("input");name.placeholder="補正名";name.setAttribute("aria-label","補正名");row.append(name);const input=make("input");input.type="number";input.step="any";field(row,"補正率（%・符号付き）",input);const del=make("button","削除");del.type="button";del.className="md-button";row.append(del);const entry={input};data.push(entry);rows.append(row);del.addEventListener("click",()=>{data.splice(data.indexOf(entry),1);row.remove();refresh();});refresh();}
  root.addEventListener("input",refresh);root.addEventListener("change",refresh);add.addEventListener("click",addRow);addRow();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initProfessionBoosts);else initProfessionBoosts();
