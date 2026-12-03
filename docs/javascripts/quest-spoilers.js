/* C-08: keep existing page-local boolean map; never repair corrupt storage silently. */
function questSpoilerParse(raw){
  if(raw===null)return Object.create(null);
  try{
    const data=JSON.parse(raw);
    if(!data||typeof data!=="object"||Array.isArray(data)||!Object.values(data).every(v=>typeof v==="boolean"))return null;
    return Object.assign(Object.create(null),data);
  }catch{return null;}
}
function questSpoilerMerge(raw,changes){
  const data=questSpoilerParse(raw);
  if(data===null)return null;
  for(const [id,value] of changes)if(typeof id==="string"&&id&&typeof value==="boolean")data[id]=value;
  return JSON.stringify(data);
}
function initQuestSpoilers(){
  const root=document.querySelector(".md-content__inner");
  if(!root||root.dataset.spoilersReady)return;
  const blocks=Array.from(root.querySelectorAll("details.quest-spoiler"));
  if(!blocks.length)return;
  root.dataset.spoilersReady="1";
  const counts=new Map();
  root.querySelectorAll("[id]").forEach(e=>counts.set(e.id,(counts.get(e.id)||0)+1));
  const eligible=blocks.filter(b=>b.id&&counts.get(b.id)===1);
  const key="wynnwiki:spoilers:"+location.pathname;
  let storageOK=true,states=Object.create(null);
  try{const saved=questSpoilerParse(localStorage.getItem(key));if(saved===null)storageOK=false;else states=saved;}catch{storageOK=false;}
  const previous=new Map();
  blocks.forEach(b=>{b.open=eligible.includes(b)&&states[b.id]===true;previous.set(b,b.open);});
  const panel=document.createElement("div");panel.className="quest-spoiler-controls";
  const show=document.createElement("button");show.type="button";show.className="md-button";show.textContent="ネタバレをすべて表示";
  const hide=document.createElement("button");hide.type="button";hide.className="md-button";hide.textContent="ネタバレをすべて隠す";
  const note=document.createElement("p");note.setAttribute("role","status");
  panel.append(show,hide,note);
  const warning=root.querySelector(".quest-spoiler-notice");
  if(warning)warning.after(panel);else blocks[0].before(panel);
  function report(){note.textContent=(storageOK?"表示設定はこのページ・ブラウザに保存されます。":"表示設定を保存できません。このページ内でのみ切り替えられます。")+(eligible.length!==blocks.length?" ID欠落・重複の項目は保存対象外です。":"");}
  function save(changed){
    const entries=changed.filter(b=>eligible.includes(b)).map(b=>[b.id,b.open]);
    if(entries.length&&storageOK){
      try{const updated=questSpoilerMerge(localStorage.getItem(key),entries);if(updated===null)throw Error();localStorage.setItem(key,updated);}catch{storageOK=false;}
    }
    report();
  }
  blocks.forEach(block=>block.addEventListener("toggle",()=>{
    if(previous.get(block)===block.open)return;
    previous.set(block,block.open);save([block]);
  }));
  function bulk(open){
    blocks.forEach(b=>{b.open=open;previous.set(b,open);});
    save(blocks);
  }
  show.addEventListener("click",()=>bulk(true));
  hide.addEventListener("click",()=>bulk(false));
  report();
  root.addEventListener("click",event=>{
    const link=event.target.closest?.('a[href^="#"]');
    if(!link||event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    let id;try{id=decodeURIComponent(link.getAttribute("href").slice(1));}catch{return;}
    const target=document.getElementById(id);
    if(!target||!root.contains(target))return;
    for(let el=target;el&&el!==root;el=el.parentElement)if(el.matches("details.quest-spoiler"))el.open=true;
  });
}
if(typeof module!=="undefined"&&module.exports)module.exports={questSpoilerParse,questSpoilerMerge};
if(typeof document!=="undefined"){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initQuestSpoilers);
  else initQuestSpoilers();
}
