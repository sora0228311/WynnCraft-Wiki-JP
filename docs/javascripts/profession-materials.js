/* Filter verified profession materials and ingredients; no assumed game data. */
function initProfessionMaterials(){
 const make=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const norm=s=>String(s??"").normalize("NFKC").toLowerCase().trim(),tags=s=>String(s??"").split("、").map(v=>v.trim()).filter(Boolean),collator=new Intl.Collator("ja",{numeric:true,sensitivity:"base"});
 const int=s=>/^\d+$/.test(String(s??"").trim())&&Number.isSafeInteger(Number(s))?Number(s):null;
 const obj=s=>{try{const v=JSON.parse(s||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return {};}};
 const finite=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
 document.querySelectorAll(".profession-material-catalogue").forEach(root=>{
  if(root.dataset.ready)return;const body=root.querySelector("tbody");if(!body)return;root.dataset.ready="1";
  const boost=root.dataset.kind==="boost";
  const rows=Array.from(body.rows),cell=(r,i)=>r.cells[i]?.textContent.trim()||"",effects=r=>obj(r.cells[5]?.dataset.effects);
  const price=r=>int(r.cells[9]?.dataset.price),rating=r=>{const v=int(r.cells[11]?.dataset.rating);return v!==null&&v>=1&&v<=5?v:null;};
  const controls=make("div");controls.className="quest-controls";
  function field(title,el){const l=make("label"),s=make("span",title);l.append(s,el);controls.append(l);return el;}
  function input(title,type,min){const e=make("input");e.type=type;if(type==="number"){e.step=min===null?"any":"1";if(min!==null)e.min=String(min);}return field(title,e);}
  function select(title,options){const e=make("select");options.forEach(([v,t])=>{const o=make("option",t);o.value=v;e.append(o);});return field(title,e);}
  function facet(i,title,split=true){const values=[...new Set(rows.flatMap(r=>split?tags(cell(r,i)):[cell(r,i)]).filter(Boolean))].sort(collator.compare);return select(title,[["","すべて"],...values.map(v=>[v,v])]);}
  const q=input("名称（日英）","search",null),lo=input("必要レベル下限","number",0),hi=input("必要レベル上限","number",0);
  const facets=[[2,"種類"],[3,"Tier・品質"],[4,"生活スキル"],[6,"入手方法"],[7,"用途"],[8,"取引可否"]].map(([i,label])=>[i,facet(i,label)]);
  const effect=select("効果・ステータス",[["","すべて"],...[...new Set(rows.flatMap(r=>Object.keys(effects(r))))].sort(collator.compare).map(v=>[v,v])]);
  const threshold=input("選択効果の数値下限","number",null);
  const priceType=facet(10,"価格区分",false),group=facet(12,"比較条件",false),pl=input("単価下限（E）","number",0),ph=input("単価上限（E）","number",0);
  const sort=select("並べ替え",[["level","必要レベル：低い順"],["name","名称順"],["effect","選択効果：数値が高い順"],["price","単価：低い順"],["price-desc","単価：高い順"],["rating","総合おすすめ度：高い順"]]);
  const reset=make("button","絞り込みを解除");reset.type="button";reset.className="md-button";controls.append(reset);
  const status=make("p");status.setAttribute("role","status");root.prepend(controls,status);
  function refresh(){
   const canPrice=!!(priceType.value&&group.value),canEffect=!!(effect.value&&group.value),canRate=!!group.value,canLevel=!boost||!!group.value;
   lo.disabled=hi.disabled=!canLevel;
   [pl,ph].forEach(e=>e.disabled=!canPrice);threshold.disabled=!canEffect;
   Array.from(sort.options).forEach(o=>o.disabled=o.value.startsWith("price")?!canPrice:o.value==="effect"?!canEffect:o.value==="rating"?!canRate:o.value==="level"?!canLevel:false);
   if(sort.selectedOptions[0]?.disabled)sort.value=canLevel?"level":"name";
   const l=canLevel?int(lo.value):null,h=canLevel?int(hi.value):null,p=canPrice?int(pl.value):null,P=canPrice?int(ph.value):null,T=canEffect&&threshold.value!==""&&threshold.checkValidity()?Number(threshold.value):null;
   const invalid=[...(canLevel?[lo,hi]:[]),...(canPrice?[pl,ph]:[])].some(e=>e.value!==""&&(!e.checkValidity()||int(e.value)===null))||(l!==null&&h!==null&&l>h)||(p!==null&&P!==null&&p>P)||(canEffect&&threshold.value!==""&&(!threshold.checkValidity()||!Number.isFinite(T)));
   const ev=r=>Object.hasOwn(effects(r),effect.value)?finite(effects(r)[effect.value]):null;
   const value=r=>sort.value==="effect"?ev(r):sort.value.startsWith("price")?price(r):sort.value==="rating"?rating(r):int(cell(r,1));
   rows.sort((a,b)=>{const byName=collator.compare(a.cells[0]?.dataset.yomi||cell(a,0),b.cells[0]?.dataset.yomi||cell(b,0));if(sort.value==="name")return byName;const x=value(a),y=value(b);if(x===null||y===null)return x===y?byName:x===null?1:-1;return (["effect","price-desc","rating"].includes(sort.value)?y-x:x-y)||byName;});
   let n=0;rows.forEach(r=>{const level=int(cell(r,1)),v=ev(r),c=price(r);r.hidden=invalid||!norm(cell(r,0)+" "+(r.cells[0]?.dataset.yomi||"")).includes(norm(q.value))||(l!==null&&(level===null||level<l))||(h!==null&&(level===null||level>h))||!facets.every(([i,s])=>!s.value||tags(cell(r,i)).includes(s.value))||(effect.value!==""&&v===null)||(T!==null&&(v===null||v<T))||(priceType.value!==""&&cell(r,10)!==priceType.value)||(group.value!==""&&cell(r,12)!==group.value)||(p!==null&&(c===null||c<p))||(P!==null&&(c===null||c>P))||(["effect","price","price-desc","rating"].includes(sort.value)&&value(r)===null);if(!r.hidden)n++;body.append(r);});
   status.textContent=invalid?"入力範囲を確認してください。":rows.length?n+" / "+rows.length+" 件":"確認済みデータは登録準備中です。";
  }
  controls.addEventListener("input",refresh);controls.addEventListener("change",refresh);reset.addEventListener("click",()=>{[q,lo,hi,pl,ph,threshold,effect,priceType,group,...facets.map(x=>x[1])].forEach(e=>e.value="");sort.value="level";refresh();});refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initProfessionMaterials);else initProfessionMaterials();
