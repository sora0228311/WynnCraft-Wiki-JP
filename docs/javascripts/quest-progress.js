/* Quest checklist: local-only progress, independent per quest and revision. */
function initQuestProgress() {
  document.querySelectorAll(".quest-progress").forEach(root=>{
    if(root.dataset.ready) return;
    const seen=new Set();
    const entries=Array.from(root.querySelectorAll("li[data-step]")).filter(li=>{const id=li.dataset.step;if(!id||seen.has(id))return false;seen.add(id);return true;});
    if(!entries.length) return;
    root.dataset.ready="1";
    const key="wynnwiki:quest:"+location.pathname+":"+(root.dataset.quest||"default")+":"+(root.dataset.revision||"1");
    let done=new Set(), storageOK=true;
    try {
      const stored=JSON.parse(localStorage.getItem(key)||"[]");
      if(Array.isArray(stored)) done=new Set(stored.filter(v=>entries.some(li=>li.dataset.step===v)));
    } catch {storageOK=false;}
    const panel=document.createElement("div");panel.className="quest-progress-panel";
    const status=document.createElement("p");status.setAttribute("role","status");
    const meter=document.createElement("progress");meter.max=entries.length;meter.setAttribute("aria-label",root.dataset.progressLabel||"攻略進捗");
    const reset=document.createElement("button");reset.type="button";reset.className="md-button";reset.textContent="攻略進捗をリセット";
    const note=document.createElement("p");note.className="quest-progress-note";
    panel.append(status,meter,reset,note);root.prepend(panel);
    const inputs=entries.map(li=>{
      const label=document.createElement("label");
      const check=document.createElement("input");check.type="checkbox";
      const id=li.dataset.step;
      check.setAttribute("aria-label",li.textContent.trim()+" を完了にする");
      check.checked=done.has(id);
      label.append(check);li.prepend(label);
      check.addEventListener("change",()=>{if(check.checked)done.add(id);else done.delete(id);save();render();});
      return {li,check,id};
    });
    function save(){
      try{localStorage.setItem(key,JSON.stringify([...done]));storageOK=true;}catch{storageOK=false;}
    }
    function render(){
      inputs.forEach(({li,check,id})=>{check.checked=done.has(id);li.classList.toggle("quest-step-done",check.checked);});
      meter.value=done.size;
      status.textContent=(root.dataset.progressLabel||"攻略進捗")+"："+done.size+" / "+entries.length+(root.dataset.progressLabel?"（"+(100*done.size/entries.length).toFixed(1)+"%）":"");
      note.textContent=storageOK?"このブラウザに保存されます。キャラクターや端末間では同期されません。":"保存できないため、このページを開いている間のみ進捗を保持します。";
    }
    reset.addEventListener("click",()=>{if(done.size && !window.confirm("この攻略進捗をリセットしますか？"))return;done.clear();save();render();});
    render();
  });
  document.querySelectorAll(".quest-coords").forEach(el=>{
    if(el.dataset.copyReady) return;
    const value=el.textContent.trim();
    if(!/^-?\d+\s+-?\d+\s+-?\d+$/.test(value))return;
    el.dataset.copyReady="1";
    const button=document.createElement("button");button.type="button";button.className="quest-coordinate-copy";button.textContent="座標コピー";button.setAttribute("aria-label","座標 "+value+" をコピー");
    const status=document.createElement("span");status.setAttribute("role","status");status.className="quest-copy-status";
    button.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(value.replace(/\s+/g," "));status.textContent="コピーしました";}catch{status.textContent="コピーできませんでした。座標を選択してコピーしてください。";}});
    el.after(button,status);
  });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initQuestProgress);
else initQuestProgress();
