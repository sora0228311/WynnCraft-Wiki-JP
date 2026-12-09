"""P-01-08: offline cross-stage review, no real acquisition or approval."""
import argparse
import hashlib
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
NAMES=("current-phase-review","source-policy","game-version-policy","db-registration-scope","article-scope","production-order","production-progress","release-gate","security-archive","implementation-audit","dashboard")
def load(path):
    return json.loads(path.read_text(encoding="utf-8"))
def need(ok,code):
    if not ok: raise ValueError(code)
def blob(path):
    data=path.read_bytes()
    return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
def inputs(reports,browser):
    return (load(ROOT/"management/preparation-final-review.json"),load(ROOT/"management/p01-tasks.json"),load(ROOT/"management/release-criteria.json"),{**{n:load(reports/(n+".json")) for n in NAMES if n!="dashboard"},"dashboard":load(browser/"p01-07-dashboard.json")})
def review(s,p,c,r,root=ROOT):
    need(s["schemaVersion"]==1,"SCHEMA")
    need(s["baselineWikiVersion"]=="ver.0.147.0" and s["baselineCommit"]=="03386cfa05caf85dc688575444c943d64f419524","BASELINE")
    need(blob(root/"management/baselines/g03-ver.0.140.0.json")==s["baselineBlob"]=="60a94cf7ed2a6ea3071be5b80e3139aced6787d6","FIXED_BASELINE")
    need(blob(root/"management/release-criteria.json")==s["criteriaBlob"]=="f8f76e6d0791c2d70f88d7bff6e93f9cb38f1c6c","FIXED_CRITERIA")
    need(s["restrictions"]==p["restrictions"] and all(v is False for v in p["restrictions"].values()) and len(p["restrictions"])==8,"RESTRICTIONS")
    rows=p["tasks"]
    need([x["id"] for x in rows]==[f"P-01-{i:02d}" for i in range(1,9)],"TASK_IDS")
    need(all(x["status"]=="完了" for x in rows[:7]),"PREDECESSORS")
    need(p["approval"]["status"]=="承認済み","PREP_APPROVAL")
    for x in rows[:7]:
        need(x["relatedPaths"] and all((root/v).is_file() for v in x["relatedPaths"]),"EVIDENCE_PATH")
    hist=s["historicalRuns"]
    need(len(hist)==len({x["runId"] for x in hist})==14,"HISTORY_COUNT")
    for i,x in enumerate(hist):
        t=rows[i//2]
        need(x["taskId"]==t["id"] and x["kind"]==("production" if i%2 else "isolated"),"HISTORY_ORDER")
        need(x["conclusion"]=="success" and x["workflowUrl"]==f'https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/{x["runId"]}',"HISTORY_STATUS")
        need(any(y["runId"]==x["runId"] and y["commit"]==x["commit"] and y["conclusion"]=="success" for y in t["attempts"]),"HISTORY_LEDGER")
        expected=[dict(name="checks / verify",steps=48+i//2,conclusion="success")]
        if i%2: expected.extend([dict(name="build",steps=11,conclusion="success"),dict(name="deploy",steps=3,conclusion="success")])
        need(x["jobs"]==expected,"HISTORY_JOBS")
    need(hist[-1]["commit"]==s["baselineCommit"],"HISTORY_BASELINE")
    need(set(r)==set(NAMES),"REPORTS")
    phase=r["current-phase-review"];audit=r["implementation-audit"];gate=r["release-gate"];archive=r["security-archive"]
    need(phase["version"]==p["wikiVersion"]==audit["version"]==gate["version"],"CURRENT_VERSION")
    need(phase["preparationCompletion"]==p["progress"] and phase["blockers"]==[],"PHASE")
    need(audit["specifications"]["total"]==6857 and len(audit["categories"])==9 and audit["completion"]==dict(numerator=48,denominator=50,percent=96),"SPECIFICATION_INVENTORY")
    need(len(audit["tasks"])==50 and all(not x["missingPaths"] and x["evidenceStatus"]!="要確認" for x in audit["tasks"]),"LEGACY_EVIDENCE")
    need(len(audit["databases"])==40 and sum(x["records"] for x in audit["databases"])==0 and phase["gameRecords"]==0,"REAL_RECORDS")
    need(phase["qualityUnconfirmed"]==gate["unconfirmed"]==242 and phase["securityReview"]==11,"UNRESOLVED")
    need(gate["status"]=="pass" and gate["qualityErrors"]==gate["qualityWarnings"]==gate["publicationChanges"]==gate["referenceIssues"]==0,"PUBLIC_GATE")
    need(archive["status"]=="pass" and archive["secretValuesIncluded"] is False and archive["archiveMembers"]>0,"ARCHIVE")
    need(c["formalReleaseApproval"]=="未承認" and c["finalDecision"]=="未判定","RELEASE_HOLD")
    conditions=[v for g in c["gates"]["groups"] for v in g["conditions"]]
    need(len(conditions)==phase["unevaluatedReleaseGates"]==54 and all(x["status"]=="未評価" and x["verifiedAt"] is None for x in conditions),"RELEASE_GATES")
    need(c["articles"]["articleTotal"] is None and c["database"]["recordTotal"] is None and phase["articleTotal"] is None and phase["recordTotal"] is None,"SCOPE_HOLD")
    source=r["source-policy"];game=r["game-version-policy"];db=r["db-registration-scope"];article=r["article-scope"];order=r["production-order"];tasks=r["production-progress"]
    need(source["sourceCount"]==source["permissionHeld"]==game["sourcePermissionsHeld"]==15 and source["canonicalApiTermsReadable"] is False,"SOURCES")
    need(game["gameCandidate"]=="2.2.6_1" and game["approvedGameVersion"] is None and game["observedLiveVersion"] is None,"GAME")
    need(db["datasetTypes"]==order["databaseTypes"]==40 and db["realRecords"]==0 and db["approvedRecordTotal"] is None and db["candidateRecordTotal"] is None,"DATABASE")
    need(article["ok"] and article["categories"]==9 and article["topics"]==order["articleTopics"]==65 and article["candidateUnits"]==order["articleUnits"]==140 and article["approvedArticleTotal"] is None,"ARTICLES")
    need(order["ok"] and order["groups"]==23 and order["cycleGroups"]==4 and order["requiredTypeEdges"]==193 and order["dbWaves"]==5 and order["articleWaves"]==6 and order["backupPerformed"] is False,"ORDER")
    need(tasks["ok"] and tasks["heldRows"]==268 and tasks["planningInventory"]==dict(dbGroups=23,dbTypes=40,articleTopics=65,articleUnits=140,distinctExistingPaths=72,sharedPaths=5) and tasks["preparation"]==p["progress"],"TASK_PROGRESS")
    need(tasks["legacy"]==dict(completed=48,total=50,requiredCompleted=41,requiredTotal=41),"LEGACY_PROGRESS")
    for k in ("actualRecordCompletion","actualArticleCompletion","overallCompletion"):
        need(all(tasks[k][f] is None for f in ("numerator","denominator","percent")),"UNKNOWN_PROGRESS")
    need(r["dashboard"]["ok"] is True and r["dashboard"]["engines"]==3 and r["dashboard"]["writeAllowed"] is False,"DASHBOARD")
    for report in (phase,source,game,db,article,order,tasks,audit):
        for k in ("registrationAllowed","publicationAllowed","acquisitionAllowed","writeAllowed","formalReleaseAllowed"):
            if k in report: need(report[k] is False,"REPORT_APPROVAL")
    need(gate["publicationApproval"] is False and archive["publicationApproval"] is False,"PUBLICATION_APPROVAL")
    need([v["id"] for v in s["remaining"]]==[f"R-{i:02d}" for i in range(1,9)] and all(v["status"]=="hold" and v["condition"].strip() for v in s["remaining"]),"REMAINING")
    return dict(ok=True,decision="準備範囲の総合検証合格・実登録等は保留",historicalRuns=14,predecessorTasks=7,specificationItems=6857,individualSpecificationConformance=None,legacy=tasks["legacy"],preparation=p["progress"],databaseTypes=40,articleTopics=65,articleUnits=140,heldRows=268,gameRecords=0,qualityUnconfirmed=242,securityReview=11,sourcePermissionsHeld=15,approvedGameVersion=None,recordTotal=None,articleTotal=None,releaseGatesUnevaluated=54,remainingGroups=8,writeAllowed=False,registrationAllowed=False,acquisitionAllowed=False,publicationAllowed=False,formalReleaseAllowed=False)
def main():
    parser=argparse.ArgumentParser();parser.add_argument("--reports",type=Path,required=True);parser.add_argument("--browser",type=Path,required=True);args=parser.parse_args()
    print(json.dumps(review(*inputs(args.reports,args.browser)),ensure_ascii=False))
if __name__=="__main__": main()
