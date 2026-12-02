/* Progressive enhancement: linked quest images open in an accessible modal. */
function initQuestImages() {
  if(typeof HTMLDialogElement==="undefined" || typeof HTMLDialogElement.prototype.showModal!=="function")return;
  document.querySelectorAll("a.quest-image").forEach(link=>{
    if(link.dataset.zoomReady || !link.querySelector("img"))return;
    let url;
    try{url=new URL(link.href);}catch{return;}
    if(url.origin!==location.origin || !["https:","http:"].includes(url.protocol))return;
    link.dataset.zoomReady="1";
    const thumbnail=link.querySelector("img");
    link.setAttribute("aria-label",(thumbnail.alt||"攻略画像")+"を拡大表示");
    link.addEventListener("click",event=>{
      if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
      event.preventDefault();
      const dialog=document.createElement("dialog");dialog.className="quest-image-dialog";dialog.setAttribute("aria-label","攻略画像の拡大表示");
      const close=document.createElement("button");close.type="button";close.className="md-button";close.textContent="閉じる";
      const image=document.createElement("img");image.src=url.href;image.alt=thumbnail.alt;
      const caption=document.createElement("p");caption.textContent=link.closest("figure")?.querySelector("figcaption")?.textContent||thumbnail.alt;
      const original=document.createElement("a");original.href=url.href;original.target="_blank";original.rel="noopener";original.textContent="元画像を開く";
      dialog.append(close,image,caption,original);document.body.append(dialog);
      close.addEventListener("click",()=>dialog.close());
      dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
      dialog.addEventListener("close",()=>{dialog.remove();link.focus();},{once:true});
      try{dialog.showModal();close.focus();}catch{dialog.remove();location.href=url.href;}
    });
  });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initQuestImages);
else initQuestImages();
