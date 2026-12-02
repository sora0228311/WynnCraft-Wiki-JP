/* Search verified gathering materials and places. */
function initGatheringCatalogues(){
 const norm=s=>String(s??"").normalize("NFKC").toLowerCase().trim();
 const tags=s=>String(s??"").split("、").map(x=>x.trim()).filter(Boolean);
 const num=s=>/^\d+$/.test(String(s).trim())&&Number.isSafeInteger(Number(s))?Number(s):null;
 const collator=new Intl.Collator("ja",{numeric:true,sensitivity:"base"});
 const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 document.querySelectorAll(".gathering-catalogue").forEach(root=>{
  const body=root.querySelector("tbody");if(!body||root.dataset.ready)return;root.dataset.ready="1";
  const material=root.dataset.kind==="material",rows=Array.from(body.rows),cell=(r,i)=>r.cells[i]?.textContent.trim()||"";
  const controls=make("div");controls.className="quest-controls";
  function field(title,el){const l=make("label"),span=make("span",title);l.append(span,el);controls.append(l);return el;}
  function input(title,type){const e=make("input");e.type=type;if(type==="number"){e.min="0";e.step="1";}return field(title,e);}
  function select(title,opts){const e=make("select");opts.forEach(([v,t])=>{const op=make("option",t);op.value=v;e.append(op);});return field(title,e);}
  const q=input(material?"素材名（日英）":"場所・素材・地域・街","search"),lo=input("必要採集レベル下限","number"),hi=input("必要採集レベル上限","number");
  const filters=(material?[[2,"Tier・品質"],[3,"製作スキル"],[4,"用途"],[5,"取引可否"]]:[[2,"素材"],[3,"地域"],[4,"最寄りの街・移動拠点"]]).map(([i,label])=>[i,select(label,[["","すべて"],...[...new Set(rows.flatMap(r=>tags(cell(r,i))))].sort(collator.compare).map(x=>[x,x])])]);
  const compareGroup=material?null:select("効率比較条件",[["","指定なし"],...[...new Set(rows.map(r=>cell(r,11)).filter(Boolean))].sort(collator.compare).map(x=>[x,x])]);
  const sort=select("並べ替え",[["asc","必要レベル：低い順"],["desc","必要レベル：高い順"],["name","名称順"],...(!material?[["eff8","採集素材数/時：多い順"],["eff9","採集XP/時：多い順"],["eff10","推定売却額/時：高い順"]]:[])]);
  const efficiency=r=>{const raw=r.cells[Number(sort.value.slice(3))]?.dataset.value;return raw!==undefined&&raw.trim()!==""&&Number.isFinite(Number(raw))&&Number(raw)>=0?Number(raw):null;};
  const reset=make("button","絞り込みを解除");reset.type="button";reset.className="md-button";controls.append(reset);
  const count=make("p");count.setAttribute("role","status");root.prepend(controls,count);
  function refresh(){
   const l=num(lo.value),h=num(hi.value),query=norm(q.value);
   const invalid=[lo,hi].some(e=>e.value!==""&&(!e.checkValidity()||num(e.value)===null))||(l!==null&&h!==null&&l>h);
   const name=r=>r.cells[1]?.dataset.yomi||cell(r,1);
   const comparable=!!compareGroup?.value;
   Array.from(sort.options).filter(o=>o.value.startsWith("eff")).forEach(o=>o.disabled=!comparable);
   if(sort.value.startsWith("eff")&&!comparable)sort.value="asc";
   rows.sort((a,b)=>{if(sort.value==="name")return collator.compare(name(a),name(b));const eff=sort.value.startsWith("eff"),x=eff?efficiency(a):num(cell(a,0)),y=eff?efficiency(b):num(cell(b,0));return (x===null||y===null?x===y?0:x===null?1:-1:eff||sort.value==="desc"?y-x:x-y)||collator.compare(name(a),name(b));});
   let n=0;rows.forEach(r=>{const level=num(cell(r,0)),text=(material?[1]:[1,2,3,4]).map(i=>cell(r,i)+" "+(r.cells[i]?.dataset.yomi||"")).join(" ");r.hidden=invalid||(comparable&&cell(r,11)!==compareGroup.value)||(sort.value.startsWith("eff")&&efficiency(r)===null)||!norm(text).includes(query)||(l!==null&&(level===null||level<l))||(h!==null&&(level===null||level>h))||!filters.every(([i,s])=>!s.value||tags(cell(r,i)).includes(s.value));if(!r.hidden)n++;body.append(r);});
   count.textContent=invalid?"必要採集レベルの範囲を確認してください。":rows.length?n+" / "+rows.length+" 件":"確認済みデータは登録準備中です。";
  }
  controls.addEventListener("input",refresh);controls.addEventListener("change",refresh);reset.addEventListener("click",()=>{q.value=lo.value=hi.value="";if(compareGroup)compareGroup.value="";filters.forEach(([,s])=>s.value="");sort.value="asc";refresh();});refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initGatheringCatalogues);else initGatheringCatalogues();
