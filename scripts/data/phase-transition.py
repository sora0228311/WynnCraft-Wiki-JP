"""G-03 read-only phase transition review; no registration or publication permission."""
import argparse
import hashlib
from collections import Counter
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
def load(path):
    return json.loads(path.read_text(encoding="utf-8"))
def require(ok, code):
    if not ok:
        raise ValueError(code)
def evaluate(plan, tasks, progress, criteria, audit):
    rows = {x["id"]: x for x in tasks["tasks"]}
    require(len(rows) == len(tasks["tasks"]) == 50, "TASKS")
    require(tasks["wikiVersion"] == progress["wikiVersion"] == audit["version"], "VERSION")
    required = [x for x in rows.values() if x["releaseScope"] == "必須"]
    require(len(required) == 41 and rows["G-03"]["status"] in ("作業中","完了"), "TASK_SCOPE")
    require(all(x["status"] == "完了" for x in required if x["id"] != "G-03"), "PREREQUISITES")
    require(set(x["id"] for x in rows.values() if x["status"] != "完了" and x["id"] != "G-03") == set(plan["remainingTasks"]) == {"E-07","E-08"}, "REMAINING")
    require(all(rows[k]["releaseScope"] == "リリース後" for k in plan["remainingTasks"]), "POST_RELEASE")
    require(audit["completion"] == progress["taskProgress"]["completion"] and {x["id"] for x in audit["tasks"]} == set(rows), "AUDIT_SCOPE")
    require(not any(x["evidenceStatus"] == "要確認" or x["missingPaths"] for x in audit["tasks"]), "EVIDENCE")
    require(audit["specifications"]["total"] == plan["specificationItems"] == 6857 and audit["specifications"]["individualImplementationCompletion"] is None, "SPECIFICATION")
    require(plan["baselinePublication"] == progress["sources"]["publication"] and plan["baselinePublication"]["commit"] == plan["baselineCommit"] and plan["baselinePublication"]["conclusion"] == "success", "PUBLICATION_EVIDENCE")
    require(criteria["scopeApproval"] == "承認済み" and criteria["formalReleaseApproval"] == "未承認" and criteria["finalDecision"] == "未判定", "RELEASE_APPROVAL")
    conditions = [c for g in criteria["gates"]["groups"] for c in g["conditions"]]
    require(len(conditions) == len({x["id"] for x in conditions}) == plan["releaseGatesUnevaluated"] == 54 and all(x["status"] == "未評価" and x["verifiedAt"] is None for x in conditions), "RELEASE_GATES")
    require(criteria["articles"]["articleTotal"] is None and criteria["database"]["recordTotal"] is None and plan["articleTotal"] is None and plan["recordTotal"] is None, "UNKNOWN_TOTALS")
    expected = [(x["id"], x["title"], x["topics"]) for x in criteria["articles"]["categories"]]
    actual = [(x["id"], x["title"], x["topics"]) for x in plan["articleCategories"]]
    require(actual == expected and len(actual) == len(audit["categories"]) == 9 and sum(len(x[2]) for x in actual) == plan["articleTopicCount"] == 65, "ARTICLE_SCOPE")
    require(all(x["approvedArticleIds"] is None and x["articleTotal"] is None for x in plan["articleCategories"]) and all(x["approvedArticleIds"] is None and x["articleTotal"] is None for x in criteria["articles"]["categories"]), "ARTICLE_APPROVAL")
    require(len(plan["datasets"]) == len(audit["databases"]) == plan["datasetTypeCount"] == 40, "DATABASE_SCOPE")
    require({(x["specItem"],x["title"]) for x in plan["datasets"]} == {(x["specItem"],x["title"]) for x in criteria["database"]["types"]} and {x["key"] for x in plan["datasets"]} == {x["key"] for x in audit["databases"]}, "DATABASE_IDENTITIES")
    require(all(x["approvedRecordIds"] is None and x["recordTotal"] is None for x in plan["datasets"]+criteria["database"]["types"]), "DATABASE_APPROVAL")
    require(all(x["records"] == 0 for x in audit["databases"]), "UNEXPECTED_RECORDS")
    seen = set()
    for stage in plan["order"]:
        require(stage["id"] not in seen and set(stage["dependencies"]) <= seen, "ORDER_DEPENDENCIES")
        seen.add(stage["id"])
    require(Counter(n for stage in plan["order"] for n in stage["datasetSpecItems"]) == Counter(x["specItem"] for x in plan["datasets"]), "ORDER_COVERAGE")
    quality = audit["quality"]["totals"]
    require(quality["error"] == quality["warning"] == quality["hold"] == 0 and quality["unconfirmed"] == plan["qualityUnconfirmed"] == 242, "QUALITY")
    require(all(x["severity"] == "review" for x in audit["security"]) and sum(x["count"] for x in audit["security"]) == plan["securityReview"] == 11, "SECURITY")
    forbidden = ("registrationAllowed","publicationAllowed","formalReleaseAllowed","automaticApproval","periodicExecutionAllowed","externalAcquisitionAllowed")
    require(all(plan[k] is False for k in forbidden) and audit["writeAllowed"] is False and audit["publicationAllowed"] is False, "APPROVAL_BOUNDARY")
    require(plan["decision"] == "条件付き移行可（調査・対象候補・隔離準備のみ）" and plan["phaseApproval"].startswith("未承認"), "DECISION")
    require(len(plan["registrationConditions"]) >= 6 and len(plan["releaseHold"]) >= 5, "CONDITIONS")
    return dict(decision=plan["decision"], prerequisiteRequiredTasks=40, reviewedTasks=50, completedTasks=audit["completion"]["numerator"], remainingPostRelease=plan["remainingTasks"], articleCategories=9, articleTopics=65, datasetTypes=40, articleTotal=None, recordTotal=None, gameRecords=0, qualityUnconfirmed=242, securityReview=11, unevaluatedReleaseGates=54, orderedStages=len(seen), baselinePublication=plan["baselinePublication"], writeAllowed=False, **{k:False for k in forbidden})
# Exact Git blob hash of the historical projection; changing this requires explicit review.
SNAPSHOT = ROOT/"management/baselines/g03-ver.0.140.0.json"
SNAPSHOT_BLOB = "60a94cf7ed2a6ea3071be5b80e3139aced6787d6"
def historical_inputs(path=SNAPSHOT):
    raw=path.read_bytes()
    require(hashlib.sha1(b"blob "+str(len(raw)).encode("ascii")+b"\0"+raw).hexdigest()==SNAPSHOT_BLOB,"HISTORICAL_SNAPSHOT_HASH")
    s=json.loads(raw)
    require(s["baselineVersion"]=="ver.0.140.0" and s["publication"]["commit"]=="e4d845427a84592e686bf296cb34dbeceaf70b81" and s["publication"]["conclusion"]=="success","HISTORICAL_PROVENANCE")
    return s
def main():
    s=historical_inputs()
    result=evaluate(*(s[k] for k in ("plan","tasks","progress","criteria","audit")))
    require(result==s["originalG03Result"],"HISTORICAL_RESULT")
    print(json.dumps(result,ensure_ascii=False))
if __name__=="__main__":
    main()
