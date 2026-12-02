/* Guild references: search verified editorial rows; copy commands without execution. */
function initGuildReference(){
 const make=(t,s)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;return e;};
 const norm=s=>String(s??"").normalize("NFKC").toLowerCase().trim();
 document.querySelectorAll(".guild-reference").forEach(root=>{
  if(root.dataset.ready)return;const tbody=root.querySelector("tbody");if(!tbody)return;root.dataset.ready="1";
  const rows=Array.from(tbody.rows),texts=new Map(rows.map(r=>[r,norm(r.textContent)]));
  const controls=make("div");controls.className="quest-controls";
  const label=make("label",root.dataset.kind==="commands"?"コマンド・用途・使用条件の検索":"用語・意味（日英）の検索");
  const search=make("input");search.type="search";label.append(search);controls.append(label);
  const reset=make("button","検索を解除");reset.type="button";reset.className="md-button";controls.append(reset);
  const status=make("p");status.setAttribute("role","status");root.prepend(controls,status);
  if(root.dataset.kind==="commands")rows.forEach(row=>{
   const code=row.cells[0]?.querySelector("code.guild-command"),value=code?.textContent.trim();
   if(!value||!value.startsWith("/")||/[\r\n]/.test(value))return;
   const b=make("button","コマンドをコピー");b.type="button";b.className="md-button";b.setAttribute("aria-label",value+" をコピー");
   const msg=make("span");msg.setAttribute("role","status");
   b.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(value);msg.textContent=" コピーしました。引数・使用条件を確認してください。";}catch{msg.textContent=" コピーできません。構文を選択してコピーしてください。";}});
   code.after(b,msg);
  });
  function refresh(){const q=norm(search.value);let n=0;rows.forEach(r=>{r.hidden=!texts.get(r).includes(q);if(!r.hidden)n++;});status.textContent=rows.length?n+" / "+rows.length+" 件":"確認済みデータは登録準備中です。";}
  search.addEventListener("input",refresh);reset.addEventListener("click",()=>{search.value="";refresh();});refresh();
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initGuildReference);else initGuildReference();
