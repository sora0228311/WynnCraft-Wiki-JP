/* Recipe search and input-based material/cost calculator. No game formulas assumed. */
function initCraftedTools(){
  const make=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
  const normalize=s=>String(s||"").normalize("NFKC").toLowerCase().trim();
  const tags=s=>String(s||"").split("、").map(x=>x.trim()).filter(Boolean);
  function numberField(label,min,initial=""){
    const l=make("label",label),e=make("input");e.type="number";e.min=String(min);e.step="1";e.value=initial;l.append(e);return [l,e];
  }
  function read(e){if(e.value.trim()===""||!e.checkValidity())return null;const n=Number(e.value);return Number.isSafeInteger(n)?n:null;}
  document.querySelectorAll(".crafted-recipe-catalogue").forEach(root=>{
    if(root.dataset.ready)return;root.dataset.ready="1";
    const rows=Array.from(root.querySelectorAll("tbody tr"));
    const cell=(r,i)=>r.cells[i]?.textContent.trim()||"";
    const controls=make("div");controls.className="crafted-fields";
    const q=make("input");q.type="search";q.placeholder="レシピ名（日英）";q.setAttribute("aria-label","レシピ検索");controls.append(q);
    const levelLabel=root.dataset.levelKind==="profession"?"必要製作レベル":"必要装備レベル";
    const [ll,lo]=numberField(levelLabel+"（下限）",0),[hl,hi]=numberField(levelLabel+"（上限）",0);controls.append(ll,hl);
    const filters=[[2,"種類"],[3,"生活スキル・必要レベル"],[4,"用途"],[5,"職業"]].map(([i,label])=>{
      const l=make("label",label),s=make("select"),o=make("option","すべて");o.value="";s.append(o);
      [...new Set(rows.flatMap(r=>tags(cell(r,i))))].sort().forEach(v=>{const op=make("option",v);op.value=v;s.append(op);});
      l.append(s);controls.append(l);return [i,s];
    });
    const result=make("p");result.setAttribute("role","status");root.prepend(controls,result);
    function refresh(){
      const min=read(lo),max=read(hi);let n=0;
      if((lo.value!==""&&min===null)||(hi.value!==""&&max===null)||(min!==null&&max!==null&&min>max)){rows.forEach(r=>r.hidden=true);result.textContent="レベル範囲を確認してください。";return;}
      rows.forEach(r=>{const raw=cell(r,1),lv=/^\d+$/.test(raw)?Number(raw):null;r.hidden=!(normalize(cell(r,0)).includes(normalize(q.value))&&(min===null||(lv!==null&&lv>=min))&&(max===null||(lv!==null&&lv<=max))&&filters.every(([i,s])=>!s.value||tags(cell(r,i)).includes(s.value)));if(!r.hidden)n++;});
      result.textContent=rows.length?n+" / "+rows.length+" 件":"レシピは登録準備中です。";
    }
    controls.addEventListener("input",refresh);controls.addEventListener("change",refresh);refresh();
  });
  document.querySelectorAll(".crafted-cost-calculator").forEach(root=>{
    if(root.dataset.ready)return;root.dataset.ready="1";
    const head=make("div");head.className="crafted-fields";
    const [ql,qty]=numberField("作成回数",1,"1"),[fl,fee]=numberField("1回の追加費用（Emerald）",0);head.append(ql,fl);
    const list=make("div"),add=make("button","材料を追加");add.type="button";add.className="md-button";
    const result=make("p");result.setAttribute("role","status");root.append(head,list,add,result);
    const rows=[];
    function refresh(){
      const count=read(qty),extra=read(fee);let total=extra===null||count===null?null:extra*count,missing=false,overflow=false;
      rows.forEach(r=>{const n=read(r.num),p=read(r.price),required=count===null||n===null?null:count*n;
        if(required!==null&&!Number.isSafeInteger(required)){overflow=true;r.out.textContent="計算範囲外";}else r.out.textContent=required===null?"必要数：未入力":"必要数："+required.toLocaleString("ja-JP")+"個";
        if(required===null||p===null){missing=true;}else if(total!==null)total+=required*p;
      });
      result.textContent=count===null?"作成回数を確認してください。":!rows.length?"材料を追加してください。":overflow||total!==null&&!Number.isSafeInteger(total)?"計算範囲外です。":missing||total===null?"合計費用：未入力・無効な値があります。":"合計費用："+total.toLocaleString("ja-JP")+" Emerald";
    }
    function addRow(){
      const row=make("div");row.className="crafted-fields";
      const name=make("input");name.placeholder="材料名・Tier";name.setAttribute("aria-label","材料名・Tier");
      const [nl,num]=numberField("1回の必要個数",1),[pl,price]=numberField("単価（Emerald）",0);
      const out=make("span"),del=make("button","削除");del.type="button";del.className="md-button";
      const r={num,price,out};rows.push(r);row.append(name,nl,pl,out,del);list.append(row);
      del.addEventListener("click",()=>{rows.splice(rows.indexOf(r),1);row.remove();refresh();});refresh();
    }
    root.addEventListener("input",refresh);add.addEventListener("click",addRow);addRow();
  });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initCraftedTools);else initCraftedTools();
