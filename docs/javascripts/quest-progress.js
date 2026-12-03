/* Checklist for quest, preparation, exploration route, equipment and guild tasks. */
function initQuestProgress() {
  const C=WikiChecklist,S=WikiStorage,roots=Array.from(document.querySelectorAll(".quest-progress"));
  const keys=roots.map(root=>C.key(location.pathname,root.dataset.quest,root.dataset.revision));
  const counts=new Map();keys.forEach(k=>{if(k!==null)counts.set(k,(counts.get(k)||0)+1);});
  const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
  roots.forEach((root,index)=>{
    if(root.dataset.ready)return;
    root.dataset.ready="1";
    const key=keys[index];
    const entries=Array.from(root.querySelectorAll("li")).filter(li=>li.closest(".quest-progress")===root&&(li.hasAttribute("data-step")||li.parentElement?.parentElement===root));
    const inspected=C.inspect(entries.map(li=>li.dataset.step)),ids=inspected.ids;
    const panel=el("div");panel.className="quest-progress-panel";
    const status=el("p");status.setAttribute("role","status");panel.append(status);
    const note=el("p");note.className="quest-progress-note";
    root.prepend(panel);
    if(!key||counts.get(key)!==1||!ids.length){
      status.textContent=!key?"進捗を開始できません：固有ID・改訂番号を確認してください。":counts.get(key)!==1?"進捗を開始できません：チェックリストID・改訂番号が重複しています。":"進捗：対象なし（未算出）";
      panel.append(note);note.textContent="保存データは変更していません。";return;
    }
    const meter=el("progress");meter.max=ids.length;meter.setAttribute("aria-label",root.dataset.progressLabel||"攻略進捗");
    const buttons=el("div");buttons.className="quest-progress-actions";
    const button=(title)=>{const b=el("button",title);b.type="button";b.className="md-button";buttons.append(b);return b;};
    const all=button("すべて選択"),clear=button("すべて解除"),reset=button("攻略進捗をリセット");
    panel.append(meter,buttons,note);
    if(inspected.duplicates.length||inspected.invalid.length){
      const warn=el("p","手順IDの重複 "+inspected.duplicates.length+" 件・欠落または不正 "+inspected.invalid.length+" 件を集計対象から除外しました。");warn.className="quest-progress-note";panel.append(warn);
    }
    let stored=[],storageOK=true,invalidStored=false;
    function read(){
      try{const state=C.decode(localStorage.getItem(key));if(!state.ok){invalidStored=true;storageOK=false;return null;}invalidStored=false;return state.ids;}
      catch{storageOK=false;return null;}
    }
    const initial=read();if(initial!==null)stored=initial;
    const inputs=inspected.accepted.map(i=>{
      const li=entries[i],id=li.dataset.step,label=el("label"),check=el("input");check.type="checkbox";
      check.setAttribute("aria-label",li.textContent.trim()+" を完了にする");label.append(check);li.prepend(label);
      check.addEventListener("change",()=>apply(check.checked?"check":"uncheck",id));return {li,check,id};
    });
    function render(){
      const p=C.progress(stored,ids),done=new Set(p.done);
      inputs.forEach(({li,check,id})=>{check.checked=done.has(id);li.classList.toggle("quest-step-done",check.checked);});
      meter.value=p.count;status.textContent=(root.dataset.progressLabel||"攻略進捗")+"："+p.count+" / "+p.total+"（"+p.percent.toFixed(1)+"%）";
      all.disabled=p.count===p.total;clear.disabled=reset.disabled=p.count===0;
      note.textContent=invalidStored?"保存形式が不正なため、元の保存データを保護しています。変更はこのページ内のみです。":storageOK?"このブラウザに保存されます。キャラクターや端末間では同期されません。":"保存できないため、このページを開いている間のみ進捗を保持します。";
    }
    let pending=Promise.resolve();
    function apply(action,id){
      pending=pending.then(async()=>{
        if(storageOK){
          try{
            let updated;
            const result=await S.transact(localStorage,[[key,old=>{const state=C.decode(JSON.stringify(old));if(!state.ok){invalidStored=true;throw Error("corrupt");}updated=C.change(state.ids,ids,action,id);return updated;}]]);
            if(!result.ok)throw result;stored=updated;render();return;
          }catch(e){storageOK=false;if(e?.code==="corrupt")invalidStored=true;}
        }
        stored=C.change(stored,ids,action,id);render();
      });
    }
    all.addEventListener("click",()=>apply("all"));
    function confirmClear(){if(!window.confirm("この攻略進捗をリセットしますか？（表示中の手順のみ）"))return;apply("clear");}
    clear.addEventListener("click",confirmClear);reset.addEventListener("click",confirmClear);
    window.addEventListener("storage",event=>{if((event.key!==key&&event.key!==null)||!storageOK)return;const state=C.decode(event.newValue);if(state.ok){stored=state.ids;render();}else{invalidStored=true;storageOK=false;render();}});
    window.addEventListener("wynnwiki-progress",event=>{if(!storageOK||!event.detail.keys.includes(key))return;const latest=read();if(latest!==null)stored=latest;render();});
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
