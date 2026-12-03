/* C-09: URL policy shared by the browser and B-06; syntax is not build verification. */
(function(root){
"use strict";
const hosts=Object.freeze(["wynnbuilder.github.io","hppeng-wynn.github.io"]);
function buildURL(raw){
 // Require an absolute HTTPS share URL, not a generic link or a short redirect.
 // Preserve the exact hash: v is a builder data selector, not the game version.
 if(typeof raw!=="string"||raw.length>16384||/[\x00-\x20\x7f-\uffff]/.test(raw)||!/^https:\/\/(?:wynnbuilder\.github\.io|hppeng-wynn\.github\.io)\/builder\/?(?:\?v=[0-9]+)?#[A-Za-z0-9_+\-]+$/.test(raw))return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=="https:"||!hosts.includes(u.hostname)||u.port||u.username||u.password||!["/builder","/builder/"].includes(u.pathname))return null;
  return raw;
 }catch{return null;}
}
function init(){
 const copy=root.WikiCopy;
 document.querySelectorAll("a.wynnbuilder-link").forEach(link=>{
  if(link.dataset.copyReady)return;
  link.dataset.copyReady="true";
  const status=document.createElement("span");status.className="wynnbuilder-copy-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  function current(){
   if(!copy||copy.sourceStatus(link)!==undefined)return null;
   return buildURL(link.getAttribute("href"));
  }
  function invalidate(){
   link.removeAttribute("href");link.setAttribute("aria-disabled","true");
   status.textContent="WynnBuilderリンクが未確認、無効、または参照切れです。編集者による再確認が必要です。";
  }
  if(!current()){link.after(status);invalidate();return;}
  const button=document.createElement("button");button.type="button";button.className="md-button wynnbuilder-copy";button.textContent="URLをコピー";
  // Prevent unsafe navigation after an article's link has changed.
  function guard(event){if(!current()){event.preventDefault();invalidate();button.disabled=true;}}
  link.addEventListener("click",guard);link.addEventListener("auxclick",guard);link.addEventListener("contextmenu",guard);
  button.addEventListener("click",async()=>{
   if(button.disabled)return;
   const url=current();
   if(url===null){invalidate();button.disabled=true;return;}
   button.disabled=true;status.textContent="";
   try{
    const result=await copy.write(url);
    status.textContent=result.ok?"コピーしました":"コピーできませんでした。リンクを長押し、または右クリックしてコピーしてください。";
   }finally{if(current())button.disabled=false;else invalidate();}
  });
  link.after(button,status);
 });
}
const api=Object.freeze({hosts,buildURL,init});
if(typeof module==="object"&&module.exports)module.exports=api;else root.WikiWynnBuilder=api;
if(typeof document!=="undefined"){
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
}
})(typeof globalThis!=="undefined"?globalThis:this);
