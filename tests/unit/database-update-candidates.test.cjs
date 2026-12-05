const {test}=require('node:test'),a=require('node:assert/strict');
const load=()=>import('../../scripts/data/database-update-candidates.mjs');
const meta={acquisitionStatus:'complete',sameScopeConfirmed:true,source:'fixture',reason:'fixture',maxChanges:1,baseDigest:'0'.repeat(64)};
test('complete scope gate',async()=>{const {acquisitionGate:g}=await load();a.equal(g(meta),true);for(const s of ['partial','failed','unknown'])a.equal(g({...meta,acquisitionStatus:s}),false);a.equal(g({...meta,sameScopeConfirmed:false}),false);a.throws(()=>g({...meta,maxChanges:0}));});
test('history chained and idempotent',async()=>{const {appendHistory:h}=await load();const x=h([],{n:1}),y=h(x,{n:2});a.equal(y[1].previous,x[0].digest);a.deepEqual(h(y,{n:2}),y);a.equal(x.length,1);a.throws(()=>h([{...x[0],digest:'bad'}],{n:2}));});
test('invalid review has no candidates',async()=>{const {projectReview:p}=await load();a.deepEqual(p({counts:null},[],[],meta,[]).candidates,[]);});
test('large change suppresses candidates',async()=>{const {projectReview:p}=await load();const r={counts:{total:2},blockers:[{code:'LARGE_CHANGE'}],added:[{id:'x'}],changed:[],removed:[]};const x=p(r,[],[],meta,[]);a.deepEqual(x.candidates,[]);a.equal(x.publicationAllowed,false);});
