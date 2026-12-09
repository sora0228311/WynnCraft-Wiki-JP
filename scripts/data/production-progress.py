"""P-01-07: read-only candidate inventory and separate progress."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
def load(path):
    return json.loads((ROOT/path).read_text(encoding="utf-8"))
def need(ok,code):
    if not ok: raise ValueError(code)
def review(p,o,d,a,legacy,prep):
    need(p["schemaVersion"]==1,"VERSION")
    need(p["restrictions"]==o["restrictions"] and all(v is False for v in p["restrictions"].values()),"RESTRICTIONS")
    need(p["approvedGameVersion"] is None,"GAME_VERSION")
    for k in ("actualRecordCompletion","actualArticleCompletion","overallCompletion"):
        need(all(p[k][f] is None for f in ("numerator","denominator","percent")) and p[k]["reason"].strip(),"UNKNOWN_TOTAL")
    need(p["statusPolicy"]["values"]==["保留"],"STATUS_POLICY")
    old=legacy["tasks"]
    n=sum(x["status"]=="完了" for x in old)
    req=[x for x in old if x["releaseScope"]=="必須"]
    old_rate=dict(completed=n,total=len(old),requiredCompleted=sum(x["status"]=="完了" for x in req),requiredTotal=len(req))
    need(old_rate==p["legacySnapshot"]==dict(completed=48,total=50,requiredCompleted=41,requiredTotal=41),"LEGACY")
    items=prep["tasks"]; ids=[x["id"] for x in items]
    need(ids==[f"P-01-{i:02d}" for i in range(1,9)] and all(x["status"]=="完了" for x in items[:6]),"PREPARATION")
    completed=sum(x["status"]=="完了" for x in items)
    need(prep["progress"]["completed"]==completed and prep["progress"]["total"]==8 and prep["progress"]["percent"]==round(completed/8*100,1),"PREP_RATE")
    need(prep["restrictions"]==o["restrictions"],"PREP_RESTRICTIONS")
    groups=p["groups"]; types=p["types"]; topics=p["topics"]; units=p["units"]
    all_rows=groups+types+topics+units
    need(len({x["id"] for x in all_rows})==len(all_rows),"DUPLICATE_ID")
    for x in all_rows:
        need(x["status"]=="保留" and x["approval"]=="hold" and all(x[k] is None for k in ("completedAt","approvedIds","actualCount","assignedTo")) and x["evidence"]==[],"HOLD")
        need(x["completionCriteria"] and all(isinstance(v,str) and v.strip() for v in x["completionCriteria"]) and x["holdReasons"],"CRITERIA")
    gm={g["groupId"]:g for g in o["groups"]}
    need([x["id"] for x in groups]==list(gm),"GROUP_SCOPE")
    for x in groups:
        g=gm[x["id"]]
        need(x["kind"]=="db-group" and x["members"]==g["members"] and x["dependencies"]==g["prerequisites"] and x["wave"]==x["priority"]==g["wave"] and x["lockKeys"]==g["lockKeys"],"GROUP_MAPPING")
    need([x["datasetType"] for x in types]==[t["key"] for t in d["types"]],"DB_SCOPE")
    for x,t in zip(types,d["types"]):
        g=gm[x["parentId"]]
        need(x["kind"]=="db-type" and x["id"]==f'DB-T{t["specItem"]:02d}' and x["title"]==t["title"] and t["key"] in g["members"] and x["dependencies"]==g["prerequisites"] and x["wave"]==x["priority"]==g["wave"] and x["lockKeys"]==["dataset:"+t["key"]],"DB_MAPPING")
    refs={t["scopeKey"]:t for c in a["categories"] for t in c["topics"]}
    need([x["id"] for x in topics]==[t["scopeKey"] for t in o["articleTopics"]],"TOPIC_SCOPE")
    expected_units=[]
    for x,t in zip(topics,o["articleTopics"]):
        need(x["kind"]=="article-topic" and x["title"]==refs[x["id"]]["topic"] and x["dependencies"]==t["prerequisiteGroups"] and x["wave"]==t["wave"] and x["priority"]==t["priorityWithinWave"] and x["lockKeys"]==t["lockKeys"],"TOPIC_MAPPING")
        need(x["completionCriteria"]==[t["completionCriteria"]]+a["commonCompletionCriteria"],"TOPIC_CRITERIA")
        expected_units.extend((t,u) for u in t["units"])
    need([x["id"] for x in units]==[u["unitKey"] for t,u in expected_units],"UNIT_SCOPE")
    for x,(t,u) in zip(units,expected_units):
        need(x["kind"]=="article-unit" and x["parentId"]==t["scopeKey"] and x["title"]==refs[t["scopeKey"]]["topic"] and x["candidateKind"]==u["kind"] and x["path"]==u["path"] and x["dependencies"]==t["prerequisiteGroups"] and x["wave"]==t["wave"] and x["priority"]==t["priorityWithinWave"] and x["lockKeys"]==u["lockKeys"],"UNIT_MAPPING")
    paths={v for t in refs.values() for v in t["existingPaths"]}
    need(p["sharedExistingPaths"]==a["sharedExistingPaths"] and p["conceptualOverlapCandidates"]==a["conceptualOverlapCandidates"],"OVERLAP")
    counts=dict(dbGroups=len(groups),dbTypes=len(types),articleTopics=len(topics),articleUnits=len(units),distinctExistingPaths=len(paths),sharedPaths=len(a["sharedExistingPaths"]))
    need(counts==p["planningInventory"],"INVENTORY")
    return dict(ok=True,planningInventory=counts,legacy=old_rate,preparation=prep["progress"],actualRecordCompletion=p["actualRecordCompletion"],actualArticleCompletion=p["actualArticleCompletion"],overallCompletion=p["overallCompletion"],heldRows=len(all_rows),registrationAllowed=False,publicationAllowed=False,writeAllowed=False)
def main():
    print(json.dumps(review(*[load("management/"+p) for p in ("production-tasks.json","production-order.json","db-registration-scope.json","article-scope.json","tasks.json","p01-tasks.json")]),ensure_ascii=False))
if __name__=="__main__": main()
