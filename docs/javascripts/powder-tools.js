/* Generic one-output upgrade calculator: all conversion rules supplied by the reader. */
function initPowderTools(){
  document.querySelectorAll(".powder-upgrade-calculator").forEach(root=>{
    if(root.dataset.ready)return;
    root.dataset.ready="1";
    const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
    function field(parent,label,min,max,value){
      const wrap=make("label",label),input=make("input");input.type="number";input.min=String(min);input.max=String(max);input.step="1";input.value=value;wrap.append(input);parent.append(wrap);return input;
    }
    const base=make("div");base.className="powder-fields";
    const from=field(base,"開始Tier",1,20,"1"),to=field(base,"目標Tier",1,20,"2"),qty=field(base,"目標個数",1,1000000,"1");
    const stages=make("div"),result=make("p");result.setAttribute("role","status");root.append(base,stages,result);
    let inputs=[];
    function read(e){if(e.value.trim()===""||!e.checkValidity())return null;const n=Number(e.value);return Number.isSafeInteger(n)?n:null;}
    function calc(){
      const a=read(from),b=read(to),q=read(qty);
      if(a===null||b===null||q===null||b<a){result.textContent="Tierと目標個数を確認してください。";return;}
      if(inputs.length!==b-a){result.textContent="合成条件を確認してください。";return;}
      let count=q,cost=0;
      for(let i=inputs.length-1;i>=0;i--){
        const ratio=read(inputs[i][0]),fee=read(inputs[i][1]);
        if(ratio===null||fee===null){result.textContent="各段階の確認済み必要個数と費用を入力してください。";return;}
        cost+=count*fee;count*=ratio;
        if(!Number.isSafeInteger(count)||!Number.isSafeInteger(cost)){result.textContent="計算可能な範囲を超えています。";return;}
      }
      result.textContent="必要な開始TierのPowder："+count.toLocaleString("ja-JP")+"個 ／ 合成費用："+cost.toLocaleString("ja-JP")+" Emerald（購入費・装着費を除く）";
    }
    function build(){
      const prev=new Map(inputs.map(x=>[x[2],[x[0].value,x[1].value]]));inputs=[];stages.replaceChildren();
      const a=read(from),b=read(to);
      if(a!==null&&b!==null&&b>=a){
        for(let t=a;t<b;t++){
          const row=make("div");row.className="powder-fields";
          row.append(make("strong","Tier "+t+" → "+(t+1)));
          const saved=prev.get(t)||["",""];
          const ratio=field(row,"1個の合成に必要な個数",1,1000000,saved[0]),fee=field(row,"1回の合成費（Emerald）",0,1000000000,saved[1]);
          inputs.push([ratio,fee,t]);stages.append(row);
        }
      }
      calc();
    }
    from.addEventListener("input",build);to.addEventListener("input",build);qty.addEventListener("input",calc);stages.addEventListener("input",calc);build();
  });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initPowderTools);else initPowderTools();
