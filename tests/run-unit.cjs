#!/usr/bin/env node
"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),cp=require("node:child_process"),crypto=require("node:crypto");
const root=path.resolve(__dirname,".."),major=Number(process.versions.node.split(".")[0]);
if(major!==22){console.error("Node.js 22.x required; found "+process.version);process.exit(2);}
const suites=[
 {id:"F01-calculations",file:"tests/unit/calculations.test.cjs",native:true},
 {id:"B02-id",file:"tests/data/test_id_integrity.mjs"},
 {id:"B03-translation",file:"tests/data/test_translations.mjs"},
 {id:"B05-review",file:"tests/data/test_database_review.mjs"},
 {id:"C01-search",file:"tests/search/test_search.cjs"},
 {id:"C02-comparison",file:"tests/comparison/test_comparison.cjs"},
 {id:"C03-charts",file:"tests/unit/charts.test.cjs",native:true},
 {id:"C04-calculation",file:"tests/unit/calculation-core.test.cjs",native:true},
 {id:"C05-checklist",file:"tests/unit/checklist.test.cjs",native:true},
 {id:"C06-storage",file:"tests/unit/storage.test.cjs",native:true},
 {id:"C07-copy",file:"tests/unit/copy.test.cjs",native:true},
 {id:"C08-media",file:"tests/unit/media.test.cjs",native:true},
 {id:"C09-wynnbuilder",file:"tests/unit/wynnbuilder.test.cjs",native:true},
 {id:"C10-exploration",file:"tests/unit/exploration.test.cjs",native:true},
 {id:"C11-changelog",file:"tests/unit/changelog.test.cjs",native:true},
 {id:"D01-guide",file:"tests/unit/guide-topics.test.cjs",native:true},
 {id:"D02-builds",file:"tests/unit/class-builds.test.cjs",native:true},
 {id:"D03-leveling",file:"tests/unit/leveling-tools.test.cjs",native:true},
 {id:"D04-quests",file:"tests/unit/quest-integration.test.cjs",native:true},
 {id:"D05-items",file:"tests/unit/item-cost-tools.test.cjs",native:true},
 {id:"D06-endgame",file:"tests/unit/endgame-rules.test.cjs",native:true},
 {id:"D07-professions",file:"tests/unit/profession-compare.test.cjs",native:true},
 {id:"D08-exploration",file:"tests/unit/exploration-compare.test.cjs",native:true},
 {id:"D09-guild",file:"tests/unit/guild-calculations.test.cjs",native:true},
 {id:"E01-api",file:"tests/unit/wynn-api.test.cjs",native:true},
 {id:"E03-impact",file:"tests/unit/update-impact.test.cjs",native:true},
 {id:"F03-quality",file:"tests/unit/quality-audit.test.cjs",native:true},
 {id:"E04-drafts",file:"tests/unit/article-drafts.test.cjs",native:true},
 {id:"E05-updates",file:"tests/unit/database-update-candidates.test.cjs",native:true}
];
const args=process.argv.slice(2);
if(args.length>1||(args.length===1&&!args[0].startsWith("--output="))){console.error("Usage: node tests/run-unit.cjs [--output=/absolute/new/directory]");process.exit(2);}
let out;
if(args.length){
 const requested=args[0].slice(9);
 if(!path.isAbsolute(requested)){console.error("Output directory must be absolute and new.");process.exit(2);}
 const parent=fs.realpathSync(path.dirname(requested));out=path.join(parent,path.basename(requested));
 const rel=path.relative(fs.realpathSync(root),out);
 if(!rel||(!rel.startsWith(".."+path.sep)&&rel!==".."&&!path.isAbsolute(rel)))throw Error("Output must be outside the repository");
 fs.mkdirSync(out,{mode:0o700});
}else out=fs.mkdtempSync(path.join(os.tmpdir(),"wynn-unit-"));
const started=new Date().toISOString();
const git=cp.spawnSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8",timeout:10000});
const results=[];
for(const suite of suites){
 const t=Date.now(),a=suite.native?["--test","--test-reporter=tap",suite.file]:[suite.file];
 const run=cp.spawnSync(process.execPath,a,{cwd:root,encoding:"utf8",timeout:60000,maxBuffer:4*1024*1024,env:{...process.env,TZ:"UTC"}});
 const stdout=run.stdout??"",stderr=run.stderr??"";
 const readCount=k=>{const m=stdout.match(new RegExp("^# "+k+" (\\d+)\\s*$","m"));return m?Number(m[1]):null;};
 const passed=suite.native?readCount("pass"):stdout.split(/\r?\n/).filter(l=>l.startsWith("PASS ")).length;
 const failed=suite.native?readCount("fail"):null;
 const total=suite.native?readCount("tests"):null;
 const skipped=suite.native?readCount("skipped"):null;
 const ok=run.status===0&&!run.error&&passed>0&&(!suite.native||(failed===0&&skipped===0&&total===passed));
 const log=stdout+(stderr?"\n--- stderr ---\n"+stderr:"")+(run.error?"\n"+run.error.message:"");
 const logName=suite.id+".log";fs.writeFileSync(path.join(out,logName),log,{flag:"wx",mode:0o600});
 results.push({id:suite.id,file:suite.file,kind:suite.native?"node:test":"legacy assertion script",status:ok?"pass":"fail",exitCode:run.status,signal:run.signal??null,passed,failed,total,skipped,elapsedMs:Date.now()-t,log:logName,sha256:crypto.createHash("sha256").update(log).digest("hex")});
 console.log((ok?"PASS ":"FAIL ")+suite.id+": "+passed+" checks");
 if(!ok)console.error(log.slice(-4000));
}
const report={schemaVersion:1,scope:"unit only; no DOM/E2E, real game values, or schema integration",startedAt:started,finishedAt:new Date().toISOString(),environment:{node:process.version,platform:process.platform,arch:process.arch,tz:"UTC",commit:git.status===0?git.stdout.trim():null},suites:results,summary:{suites:results.length,passedSuites:results.filter(r=>r.status==="pass").length,failedSuites:results.filter(r=>r.status==="fail").length,passedChecks:results.reduce((a,r)=>a+(r.passed??0),0)}};
fs.writeFileSync(path.join(out,"report.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx",mode:0o600});
console.log(JSON.stringify(report.summary));console.log("Report: "+path.join(out,"report.json"));
process.exitCode=report.summary.failedSuites?1:0;
