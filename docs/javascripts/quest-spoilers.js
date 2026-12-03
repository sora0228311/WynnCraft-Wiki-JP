/* Spoilers are collapsed by default; preferences stay in this browser. */
function initQuestSpoilers(){
  const root=document.querySelector(".md-content__inner");
  if(!root||root.dataset.spoilersReady)return;
  const blocks=Array.from(root.querySelectorAll("details.quest-spoiler[id]"));
  if(!blocks.length)return;
  root.dataset.spoilersReady="1";
  const key="wynnwiki:spoilers:"+location.pathname;
  let storageOK=true;
  let states={};
  const valid=x=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.values(x).every(v=>typeof v==="boolean");
  try {
    const saved=JSON.parse(localStorage.getItem(key)||"{}");
    if(valid(saved))states=saved;else storageOK=false;
  }catch{storageOK=false;}
  blocks.forEach(block=>{block.open=states[block.id]===true;});
  const panel=document.createElement("div");panel.className="quest-spoiler-controls";
  const show=document.createElement("button");show.type="button";show.className="md-button";show.textContent="ネタバレをすべて表示";
  const hide=document.createElement("button");hide.type="button";hide.className="md-button";hide.textContent="ネタバレをすべて隠す";
  const note=document.createElement("p");note.setAttribute("role","status");
  panel.append(show,hide,note);
  const warning=root.querySelector(".quest-spoiler-notice");
  if(warning)warning.after(panel);else blocks[0].before(panel);
  function save(){
    try{if(!storageOK)throw Error();const current=JSON.parse(localStorage.getItem(key)||"{}");if(!valid(current))throw Error();localStorage.setItem(key,JSON.stringify({...current,...Object.fromEntries(blocks.map(b=>[b.id,b.open]))}));}catch{storageOK=false;}
    note.textContent=storageOK?"表示設定はこのページ・ブラウザに保存されます。":"表示設定を保存できません。このページ内でのみ切り替えられます。";
  }
  blocks.forEach(block=>block.addEventListener("toggle",save));
  show.addEventListener("click",()=>{blocks.forEach(b=>b.open=true);save();});
  hide.addEventListener("click",()=>{blocks.forEach(b=>b.open=false);save();});
  note.textContent=storageOK?"表示設定はこのページ・ブラウザに保存されます。":"表示設定を保存できません。このページ内でのみ切り替えられます。";
  root.addEventListener("click",event=>{
    const link=event.target.closest?.('a[href^="#"]');
    if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    let id;try{id=decodeURIComponent(link.getAttribute("href").slice(1));}catch{return;}
    const target=document.getElementById(id);
    if(!target)return;
    for(let el=target;el&&el!==root;el=el.parentElement){
      if(el.matches("details.quest-spoiler"))el.open=true;
    }
  });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initQuestSpoilers);
else initQuestSpoilers();
