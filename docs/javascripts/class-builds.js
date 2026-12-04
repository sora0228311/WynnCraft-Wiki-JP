/* D-02: approved projection; reference checks are not game simulation. */
(function(root){
"use strict";
const S=typeof module==="object"&&module.exports?require("./search-core.js"):root.WikiSearch;
const C=typeof module==="object"&&module.exports?require("./comparison-core.js"):root.WikiCompare;
const config={"classes":[["Archer",["Boltslinger","Sharpshooter","Trapper"]],["Warrior",["Fallen","Battle Monk","Paladin"]],["Mage",["Riftwalker","Light Bender","Arcanist"]],["Assassin",["Shadestepper","Trickster","Acrobat"]],["Shaman",["Summoner","Ritualist","Acolyte"]]],"bands":[[1,30],[31,50],[51,70],[71,90],[91,105],[106,110]],"purposes":["汎用ビルド","レベリング特化ビルド","低予算ビルド","Mythic武器なしビルド","ボス戦特化ビルド","ダンジョン攻略ビルド","レイド攻略ビルド","Lootrun特化ビルド","ギルド戦特化ビルド","素材集め・モブ狩り特化ビルド","火力特化ビルド","耐久特化ビルド","移動速度特化ビルド","スペル攻撃特化ビルド","通常攻撃特化ビルド","回復・支援特化ビルド","ソロ向けビルド","パーティー向けビルド"]};

const known=(r,k)=>r?.facts?.[k]?.state==="known"?r.facts[k].value:null;
const ver=r=>r?.gameVersion?.status==="known"&&typeof r.gameVersion.value==="string"&&r.gameVersion.value.trim()?r.gameVersion.value:null;
const current=r=>r?.verificationStatus==="verified"&&r.lifecycle==="current"&&!!ver(r);
const label=b=>"Lv."+b[0]+"～"+b[1];
function lookup(index,v,type){if(!v||typeof type!=="string"||v.datasetType!==type||typeof v.id!=="string")return null;const r=index.get(v.id);return r&&r.datasetType===type&&!r.spoilerExcluded?r:null;}
function named(rows,type,name){const found=rows.filter(r=>r.datasetType===type&&!r.spoilerExcluded&&r.names.english===name);return found.length===1?found[0]:null;}
function band(r){const b=known(r,"levelBand");return config.bands.find(x=>b?.min===x[0]&&b?.max===x[1])||null;}
function mythic(r,index){const e=known(r,"equipment");return Array.isArray(e)&&e.some(v=>{const w=lookup(index,v,"weapons");return current(w)&&ver(w)===ver(r)&&S.normalize(known(w,"rarity"))==="mythic";});}
function select(rows,type,q={}){
 if(!["builds","abilities"].includes(type))return [];
 const index=new Map(rows.map(r=>[r.id,r])),cl=q.className?named(rows,"classes",q.className):null,ar=q.archetype?named(rows,"archetypes",q.archetype):null;
 if(q.className&&!cl||q.archetype&&!ar)return [];
 return rows.filter(r=>{
 if(r.datasetType!==type||r.spoilerExcluded)return false;
 const rc=lookup(index,known(r,"class"),"classes"),aa=known(r,"archetypes");
 if(cl&&rc?.id!==cl.id)return false;
 if(ar&&(!rc||lookup(index,known(ar,"class"),"classes")?.id!==rc.id||!Array.isArray(aa)||!aa.some(x=>lookup(index,x,"archetypes")?.id===ar.id)))return false;
 const b=band(r),p=known(r,"purposes");
 return S.matchesTerms([r.id,r.names.english,r.names.japanese,r.names.reading,...(r.names.aliases||[])],q.query||"")&&(!q.band||b&&label(b)===q.band)&&(!q.purpose||Array.isArray(p)&&p.includes(q.purpose))&&(!q.mythic||mythic(r,index));
 });
}
function audit(r,index){
 const issues=[],unknown=[],v=ver(r),b=band(r),cl=lookup(index,known(r,"class"),"classes");
 const bad=x=>issues.push(x),miss=x=>unknown.push(x);
 function check(x,n){if(!x){miss(n+"：公開参照未確認");return false;}if(!v||!ver(x))miss(n+"：対応版未確認");else if(v!==ver(x))bad(n+"：対応版不一致");if(!current(x))miss(n+"：現行性・確認状態");return true;}
 if(!current(r))miss("ビルド現行版・確認状態");check(cl,"職業");if(!b)miss("育成区分");
 const e=known(r,"equipment"),slots={weapon:0,helmet:0,chestplate:0,leggings:0,boots:0,ring:0,bracelet:0,necklace:0};
 const required={weapon:1,helmet:1,chestplate:1,leggings:1,boots:1,ring:2,bracelet:1,necklace:1};
 if(!Array.isArray(e)||!e.length)miss("装備構成");
 else{
 for(const a of e){const type=a?.datasetType;if(!["weapons","armour","accessories","crafted-items"].includes(type)){bad("装備参照種別");continue;}
 const x=lookup(index,a,type),n=x?S.nameLabel(x.names):"装備";if(!check(x,n))continue;
 const slot=type==="weapons"?"weapon":S.normalize(known(x,type==="crafted-items"?"itemType":"slot"));
 const allowed=type==="armour"?["helmet","chestplate","leggings","boots"]:type==="accessories"?["ring","bracelet","necklace"]:type==="weapons"?["weapon"]:Object.keys(slots);
 if(!allowed.includes(slot))miss(n+"：部位未確認");else slots[slot]++;
 const lv=known(x,"requiredLevel");if(!Number.isSafeInteger(lv)||lv<0||!b)miss(n+"：必要レベル未確認");else if(lv>b[1])bad(n+"：育成区分上限超過");else if(lv>b[0])miss(n+"：区分途中の更新条件");
 const cs=known(x,"classes");if(Array.isArray(cs)&&cs.length&&cl){const resolved=cs.map(c=>lookup(index,c,"classes"));if(resolved.some(c=>!c))miss(n+"：職業参照未確認");else if(!resolved.some(c=>c.id===cl.id))bad(n+"：職業不一致");}else miss(n+"：職業条件未確認");
 }
 for(const [k,n] of Object.entries(required))if(slots[k]>n)bad(k+"：枠数超過");else if(slots[k]<n)miss(k+"：枠未確認");
 }
 const ar=known(r,"archetypes");if(!Array.isArray(ar)||!ar.length)miss("アーキタイプ未確認");else for(const a of ar){const x=lookup(index,a,"archetypes");if(check(x,"アーキタイプ")){const rc=lookup(index,known(x,"class"),"classes");if(!rc||!cl)miss("所属職業未確認");else if(rc.id!==cl.id)bad("アーキタイプ職業不一致");}}
 const ab=known(r,"abilities");if(!Array.isArray(ab)||!ab.length)miss("アビリティ未確認");else{
 const ids=new Set(ab.map(a=>a?.id));if(ids.size!==ab.length)bad("アビリティ重複");
 for(const a of ab){const x=lookup(index,a,"abilities");if(!check(x,"アビリティ"))continue;const rc=lookup(index,known(x,"class"),"classes");if(!rc||!cl)miss("アビリティ職業未確認");else if(rc.id!==cl.id)bad("アビリティ職業不一致");
 const pre=known(x,"prerequisites");if(!Array.isArray(pre))miss("前提アビリティ未確認");else for(const p of pre){if(!lookup(index,p,"abilities"))miss("前提参照未確認");else if(!ids.has(p.id))bad("前提アビリティが構成にない");}
 }}
 const sp=known(r,"skillPoints");if(!sp||typeof sp!=="object"||Array.isArray(sp)||!Object.keys(sp).length||Object.values(sp).some(f=>f?.state!=="known"||!Number.isSafeInteger(f.value)||f.value<0))miss("SP配分未確認");
 if(!Array.isArray(ab)||!ab.length||ab.some(a=>{const n=known(lookup(index,a,"abilities"),"abilityPoints");return !Number.isSafeInteger(n)||n<0;}))miss("必要AP未確認");
 return {state:issues.length?"不一致あり":unknown.length?"確認不足":"限定参照検査で不一致なし",issues,unknown,gameVerified:false};
}
const api={config,known,select,band,mythic,audit};
if(typeof module==="object"&&module.exports){module.exports=api;return;}
const script=document.currentScript;if(!script?.src||!S||!C)return;
const base=new URL("../",new URL(".",script.src)),url=new URL("assets/data/b06-records.json",base);
let request;
function load(){if(!request)request=fetch(url.href,{credentials:"same-origin",cache:"no-cache"}).then(async r=>{if(r.status===404)return {kind:"missing",rows:[]};if(!r.ok)throw Error("HTTP");return {kind:"ready",rows:C.publicRecords(await r.json())};}).catch(()=>{request=null;return {kind:"error",rows:[]};});return request;}
function init(){for(const box of document.querySelectorAll("[data-class-catalogue]")){
 if(box.dataset.ready)continue;box.dataset.ready="1";
 const type=box.dataset.classCatalogue,cf=box.dataset.className||"",af=box.dataset.archetypeName||"";
 const el=(t,v)=>{const n=document.createElement(t);if(v!==undefined)n.textContent=v;return n;};
 const controls=el("div"),status=el("p"),results=el("div");controls.className="quest-controls class-build-controls";status.setAttribute("role","status");results.className="class-build-results";box.append(controls,status,results);
 function field(n,e){const l=el("label",n);e.setAttribute("aria-label",n);l.append(e);controls.append(l);return e;}
 function options(e,vals,old=""){e.replaceChildren();for(const v of ["",...vals]){const o=el("option",v||"すべて");o.value=v;e.append(o);}if(vals.includes(old))e.value=old;}
 const q=field("名称（日英）・固有ID",el("input"));q.type="search";
 const c=field("職業",el("select")),a=field("アーキタイプ",el("select"));options(c,config.classes.map(x=>x[0]),cf);c.disabled=!!cf;
 function archetypes(){options(a,config.classes.filter(x=>!c.value||x[0]===c.value).flatMap(x=>x[1]),af||a.value);a.disabled=!!af;}archetypes();
 let b,p,m;if(type==="builds"){b=field("育成区分",el("select"));options(b,config.bands.map(label));p=field("用途",el("select"));options(p,config.purposes);m=el("input");m.type="checkbox";field("確認済みMythic武器参照のみ",m);}
 const reset=el("button","検索条件をリセット"),retry=el("button","再読み込み");for(const x of [reset,retry]){x.type="button";x.className="md-button";controls.append(x);}retry.hidden=true;
 let rows=[],kind="loading";
 function render(){results.replaceChildren();if(kind!=="ready"){status.textContent=kind==="loading"?"公開用データを読み込み中です。":kind==="missing"?"公開用データ未生成・登録準備中。":"公開用データ取得・形式確認に失敗しました。";return;}
 const scoped=select(rows,type,{className:cf,archetype:af}),selected=select(rows,type,{className:cf||c.value,archetype:af||a.value,query:q.value,band:b?.value,purpose:p?.value,mythic:m?.checked});
 status.textContent=selected.length+" / "+scoped.length+" 件"+(!scoped.length?"（公開済みデータは未登録）":!selected.length?"（該当なし）":"");
 const index=new Map(rows.map(r=>[r.id,r]));
 for(const r of selected.slice(0,50)){const d=el("details"),link=el("a","個別記事を開く");link.href=S.articleURL(r.article,base.href,r.datasetType);
 d.append(el("summary",S.nameLabel(r.names)),el("p",(ver(r)||"対応ゲーム版未確認")+"／"+S.verificationLabels[r.verificationStatus]+"／"+S.lifecycleLabels[r.lifecycle]),link);
 if(type==="builds"){const x=audit(r,index),u=el("ul");d.append(el("p","限定参照検査："+x.state+"。ゲーム内成立は未確認。"));for(const s of [...x.issues,...x.unknown])u.append(el("li",s));d.append(u);
 for(const key of ["equipment","abilities"]){const values=known(r,key),list=el("ul");for(const v of Array.isArray(values)?values:[]){const item=lookup(index,v,v?.datasetType);list.append(el("li",item?S.nameLabel(item.names):"公開参照未確認"));}d.append(el("p",key==="equipment"?"装備参照":"アビリティ参照"),list);}
 const sp=known(r,"skillPoints"),spList=el("ul");if(sp&&typeof sp==="object"&&!Array.isArray(sp))for(const [k,f] of Object.entries(sp))spList.append(el("li",k+"："+(f?.state==="known"&&Number.isSafeInteger(f.value)&&f.value>=0?String(f.value):"未確認")));if(!spList.children.length)spList.append(el("li","未確認"));d.append(el("p","登録済みSP配分（実際の装備可能性は別途確認）"),spList);
 d.append(el("p","評価理由・レーダー・WynnBuilder・AP配分成立は個別記事で確認。参照検査だけで成立とは判定しません。"));
 }else{const list=el("ul");for(const [key,name] of [["abilityType","種類"],["effect","効果"],["abilityPoints","必要AP"],["manaCost","Mana消費"],["cooldown","クールダウン"],["duration","効果時間"]]){const f=r.facts[key],v=known(r,key);list.append(el("li",name+"："+(typeof v==="string"&&v.trim()?v:typeof v==="number"&&Number.isFinite(v)&&v>=0?String(v)+(f?.unit?" "+f.unit:"（単位未確認）"):"未確認")));}const pre=known(r,"prerequisites");list.append(el("li","前提アビリティ："+(Array.isArray(pre)?pre.length?pre.map(v=>{const x=lookup(index,v,"abilities");return x?S.nameLabel(x.names):"公開参照未確認";}).join("、"):"登録上なし":"未確認")));d.append(list);}results.append(d);}
 if(selected.length>50)results.append(el("p","先頭50件を表示。条件を絞ってください。"));
 }
 c.addEventListener("change",()=>{archetypes();render();});controls.addEventListener("input",render);controls.addEventListener("change",render);
 reset.addEventListener("click",()=>{q.value="";c.value=cf;archetypes();a.value=af;if(b){b.value=p.value="";m.checked=false;}render();q.focus();});
 async function start(){kind="loading";render();const data=await load();if(!box.isConnected)return;rows=data.rows;kind=data.kind;retry.hidden=kind==="ready";render();}
 retry.addEventListener("click",()=>{request=null;start();});start();
}}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
if(typeof document$!=="undefined"&&document$?.subscribe)document$.subscribe(init);
})(typeof globalThis!=="undefined"?globalThis:this);
