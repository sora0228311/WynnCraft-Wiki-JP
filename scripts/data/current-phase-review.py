"""P-01: live audit, distinct from immutable G-03 evidence. No writes or approvals."""
import argparse
from collections import Counter
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
def load(path):
    return json.loads(path.read_text(encoding="utf-8"))
def require(ok,code):
    if not ok:
        raise ValueError(code)
def integer(n):
    return type(n) is int and n>=0
def evaluate(ledger,tasks,progress,criteria,audit):
    require(tasks["wikiVersion"]==progress["wikiVersion"]==audit["version"],"VERSION")
    require(ledger["approval"]["status"]=="承認済み","PREPARATION_APPROVAL")
    rows=tasks["tasks"]
    require(len(rows)==len({x["id"] for x in rows})==50 and all(x["status"]=="完了" for x in rows if x["releaseScope"]=="必須"),"LEGACY_PREREQUISITES")
    require(ledger["legacy"]=={"completed":48,"total":50,"requiredCompleted":41,"requiredTotal":41} and sum(x["status"]=="完了" for x in rows)==48,"LEGACY_BASELINE")
    require(audit["completion"]==progress["taskProgress"]["completion"] and {x["id"] for x in audit["tasks"]}=={x["id"] for x in rows},"AUDIT_SCOPE")
    require(not any(x["evidenceStatus"]=="要確認" or x["missingPaths"] for x in audit["tasks"]),"EVIDENCE")
    items=ledger["tasks"]
    require([x["id"] for x in items]==[f"P-01-{i:02d}" for i in range(1,9)],"PREPARATION_IDS")
    prior=set()
    for x in items:
        require(set(x["dependencies"])<=prior,"DEPENDENCIES")
        if x["status"] in ("作業中","完了"):
            require(all(y["status"]=="完了" for y in items if y["id"] in x["dependencies"]),"DEPENDENCY_STATUS")
        prior.add(x["id"])
    n=sum(x["status"]=="完了" for x in items)
    require(ledger["progress"]["completed"]==n and ledger["progress"]["total"]==8 and ledger["progress"]["percent"]==round(n/8*100,1),"PREPARATION_PROGRESS")
    require(all(v is False for v in ledger["restrictions"].values()) and set(ledger["restrictions"])=={"registrationAllowed","articlePublicationAllowed","externalAcquisitionAllowed","billingChangesAllowed","permissionChangesAllowed","periodicExecutionAllowed","automaticApproval","formalReleaseAllowed"},"APPROVAL_BOUNDARY")
    require(audit["writeAllowed"] is False and audit["publicationAllowed"] is False,"AUDIT_APPROVAL")
    require(audit["specifications"]["total"]==6857 and len(audit["categories"])==9,"SPECIFICATION")
    db=audit["databases"]
    require(len(db)==len({x["key"] for x in db})==40 and all(integer(x["records"]) for x in db),"DATABASE")
    records=sum(x["records"] for x in db)
    q=audit["quality"]["totals"]
    require(all(integer(q[k]) for k in ("error","warning","hold","unconfirmed")),"QUALITY_FORMAT")
    require(q["error"]==q["warning"]==q["hold"]==0,"QUALITY_BLOCK")
    sec=audit["security"]
    require(all(x["severity"]=="review" and integer(x["count"]) for x in sec),"SECURITY_BLOCK")
    gates=[c for g in criteria["gates"]["groups"] for c in g["conditions"]]
    require(len(gates)==len({x["id"] for x in gates})==54 and criteria["formalReleaseApproval"]=="未承認","RELEASE_BOUNDARY")
    # Counts are observations, not a permanent zero/242/11 condition.
    # During approved preparation only, a nonempty production database is a separate authorization stop.
    blockers=[]
    if records: blockers.append("PREPARATION_REAL_RECORDS_NOT_AUTHORIZED")
    if criteria["articles"]["articleTotal"] is not None or criteria["database"]["recordTotal"] is not None: blockers.append("SCOPE_TOTALS_REQUIRE_SEPARATE_APPROVAL")
    if any(x["approvedArticleIds"] is not None for x in criteria["articles"]["categories"]) or any(x["approvedRecordIds"] is not None for x in criteria["database"]["types"]): blockers.append("SCOPE_IDS_REQUIRE_SEPARATE_APPROVAL")
    if any(c["status"]!="未評価" or c["verifiedAt"] is not None for c in gates): blockers.append("RELEASE_EVALUATION_NOT_AUTHORIZED")
    return dict(version=audit["version"],preparationCompletion=ledger["progress"],gameRecords=records,qualityUnconfirmed=q["unconfirmed"],securityReview=sum(x["count"] for x in sec),unevaluatedReleaseGates=sum(c["status"]=="未評価" for c in gates),articleTotal=criteria["articles"]["articleTotal"],recordTotal=criteria["database"]["recordTotal"],blockers=blockers,writeAllowed=False,publicationAllowed=False,registrationAllowed=False,formalReleaseAllowed=False)
def main():
    p=argparse.ArgumentParser();p.add_argument("--inventory",type=Path,required=True);a=p.parse_args()
    v=evaluate(load(ROOT/"management/p01-tasks.json"),load(ROOT/"management/tasks.json"),load(ROOT/"management/progress.json"),load(ROOT/"management/release-criteria.json"),load(a.inventory))
    print(json.dumps(v,ensure_ascii=False))
    if v["blockers"]:
        raise SystemExit(1)
if __name__=="__main__":
    main()
