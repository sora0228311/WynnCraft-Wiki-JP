/* C-08: progressively enhanced local guide images. */
function questImageURL(raw,base){
  try{
    if(typeof raw!=="string"||!raw.trim())return null;
    const url=new URL(raw,base),page=new URL(base);
    return ["http:","https:"].includes(url.protocol)&&url.origin===page.origin&&!url.username&&!url.password?url.href:null;
  }catch{return null;}
}
function questImageZoom(scale,delta){
  return Number.isFinite(scale)&&Number.isFinite(delta)?Math.max(1,Math.min(4,Math.round((scale+delta)*100)/100)):1;
}
function initQuestImages(){
  document.querySelectorAll("a.quest-image").forEach(link=>{
    const thumbnail=link.querySelector("img");
    if(link.dataset.zoomReady||!thumbnail)return;
    const url=questImageURL(link.getAttribute("href"),document.baseURI);
    if(!url)return;
    link.dataset.zoomReady="1";
    const alt=thumbnail.getAttribute("alt")?.trim()||"";
    const label=alt||"攻略画像（説明未設定）";
    const note=document.createElement("span");note.className="quest-image-note";note.setAttribute("role","status");
    link.after(note);
    let broken=false;
    function thumbStatus(){
      note.textContent=broken?"画像を読み込めません。"+(!alt?" 代替テキスト未設定。":""):!alt?"代替テキスト未設定。":"";
      note.hidden=!note.textContent;
    }
    thumbnail.addEventListener("error",()=>{broken=true;thumbStatus();});
    thumbnail.addEventListener("load",()=>{broken=false;thumbStatus();});
    broken=thumbnail.complete&&thumbnail.naturalWidth===0;
    thumbStatus();
    if(typeof HTMLDialogElement==="undefined"||typeof HTMLDialogElement.prototype.showModal!=="function")return;
    link.setAttribute("aria-label",label+"を拡大表示");
    link.addEventListener("click",event=>{
      if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
      const current=questImageURL(link.getAttribute("href"),document.baseURI);
      if(!current)return;
      event.preventDefault();
      if(document.querySelector("dialog.quest-image-dialog[open]"))return;
      const dialog=document.createElement("dialog");dialog.className="quest-image-dialog";dialog.setAttribute("aria-label","攻略画像の拡大表示");
      const controls=document.createElement("div");controls.className="quest-image-controls";
      function button(text,fn){const b=document.createElement("button");b.type="button";b.className="md-button";b.textContent=text;b.addEventListener("click",fn);controls.append(b);return b;}
      const close=button("閉じる",()=>dialog.close());
      const minus=button("縮小",()=>change(-.5)),plus=button("拡大",()=>change(.5)),reset=button("倍率リセット",()=>{scale=1;render();});
      const status=document.createElement("span");status.setAttribute("role","status");status.className="quest-image-scale";controls.append(status);
      const viewport=document.createElement("div");viewport.className="quest-image-viewport";viewport.tabIndex=0;viewport.setAttribute("aria-label","画像表示領域");
      const image=document.createElement("img");image.alt=label;viewport.append(image);
      const error=document.createElement("p");error.setAttribute("role","status");error.hidden=true;
      const caption=document.createElement("p");caption.textContent=link.closest("figure")?.querySelector("figcaption")?.textContent||label;
      const original=document.createElement("a");original.href=current;original.target="_blank";original.rel="noopener";original.textContent="元画像を開く";
      let scale=1,loaded=false;
      function render(){
        image.style.width=(scale*100)+"%";image.style.maxWidth="none";
        image.style.maxHeight=scale===1?"70vh":"none";
        status.textContent=Math.round(scale*100)+"%";
        minus.disabled=!loaded||scale<=1;plus.disabled=!loaded||scale>=4;reset.disabled=!loaded||scale===1;
        if(scale===1){viewport.scrollLeft=0;viewport.scrollTop=0;}
      }
      function change(delta){if(!loaded)return;scale=questImageZoom(scale,delta);render();}
      image.addEventListener("load",()=>{loaded=true;image.hidden=false;error.hidden=true;render();});
      image.addEventListener("error",()=>{loaded=false;image.hidden=true;error.hidden=false;error.textContent="元画像を読み込めません。画像の参照先を確認してください。";render();});
      dialog.append(controls,viewport,error,caption,original);document.body.append(dialog);render();
      image.src=current;
      dialog.addEventListener("keydown",e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;if(["+","=","-","0"].includes(e.key)){e.preventDefault();if(e.key==="0"){scale=1;render();}else change(e.key==="-"?-.5:.5);}});
      dialog.addEventListener("click",e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
      dialog.addEventListener("close",()=>{dialog.remove();if(link.isConnected)link.focus();},{once:true});
      try{dialog.showModal();close.focus();}catch{dialog.remove();location.href=current;}
    });
  });
}
if(typeof module!=="undefined"&&module.exports)module.exports={questImageURL,questImageZoom};
if(typeof document!=="undefined"){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initQuestImages);
  else initQuestImages();
}
