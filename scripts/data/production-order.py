"""P-01-06: read-only validation of a conservative planning graph."""
import json
from pathlib import Path
from collections import defaultdict
ROOT=Path(__file__).resolve().parents[2]

def load(p,root=ROOT):
    return json.loads((root/p).read_text(encoding="utf-8"))

def need(ok,code):
    if not ok:
        raise ValueError(code)

def unique(xs):
    return list(dict.fromkeys(xs))

def validate(p,d,a):
    keys=[t["key"] for t in d["types"]]
    need(len(keys)==len(set(keys))==40,"DB_SCOPE")
    idx={k:i for i,k in enumerate(keys)}
    need(p["schemaVersion"]==1 and all(p[k] is None for k in ("approvedGameVersion","approvedRecordTotal","approvedArticleTotal")),"APPROVAL")
    flags={"registrationAllowed","articlePublicationAllowed","externalAcquisitionAllowed","billingChangesAllowed","permissionChangesAllowed","periodicExecutionAllowed","automaticApproval","formalReleaseAllowed"}
    need(set(p["restrictions"])==flags and all(v is False for v in p["restrictions"].values()),"RESTRICTIONS")
    need(set(p["edgeSemantics"])=={"required","optional","cycle","waves"} and all(v.strip() for v in p["edgeSemantics"].values()),"EDGE_SEMANTICS")
    expected=[]
    for t in d["types"]:
        e={"type":t["key"]}
        for kind in ("requiredFields","optionalFields"):
            e[kind]=[dict(field=f["name"],code=f["code"],knownRequired=f["knownRequired"],targets=f["referenceTargets"]) for f in t[kind] if f["referenceTargets"]]
        expected.append(e)
    need(p["edges"]==expected,"EDGES")
    adj={e["type"]:set(t for f in e["requiredFields"] for t in f["targets"]) for e in expected}
    need(all(target in idx for targets in adj.values() for target in targets),"TARGET")
    def reach(k):
        seen=set(); todo=[k]
        while todo:
            v=todo.pop()
            if v not in seen:
                seen.add(v);todo.extend(adj[v])
        return seen
    reachs={k:reach(k) for k in keys}
    expected_members=[];seen=set()
    for k in keys:
        if k not in seen:
            members=[v for v in keys if v in reachs[k] and k in reachs[v]]
            expected_members.append(members);seen.update(members)
    groups=p["groups"]
    need([g["members"] for g in groups]==expected_members,"SCC")
    need([g["groupId"] for g in groups]==[f"DB-G{i:02d}" for i in range(1,len(groups)+1)],"GROUP_IDS")
    group_of={k:g["groupId"] for g in groups for k in g["members"]}
    by_id={g["groupId"]:g for g in groups}
    for g in groups:
        gid=g["groupId"];mem=g["members"]
        deps=sorted({group_of[v] for k in mem for v in adj[k]}-{gid})
        optional=sorted({group_of[v] for k in mem for f in expected[idx[k]]["optionalFields"] for v in f["targets"]})
        need(g["prerequisites"]==deps and g["optionalTargetGroups"]==optional,"GROUP_EDGES")
        need(g["cycle"] is (len(mem)>1 or mem[0] in adj[mem[0]]) and g["cyclePolicy"].strip(),"CYCLE")
        need(g["lockKeys"]==["dataset:"+k for k in mem],"DB_LOCKS")
        need(g["approval"]=="hold" and g["recordIds"] is None and g["approvedBatchCount"] is None,"GROUP_APPROVAL")
        need(type(g["wave"]) is int and g["wave"]==(1+max((by_id[v]["wave"] for v in deps),default=0)),"DB_WAVE")
    expected_waves=[dict(wave=i,groupIds=[g["groupId"] for g in groups if g["wave"]==i]) for i in range(1,1+max(g["wave"] for g in groups))]
    need(p["dbWaves"]==expected_waves,"DB_WAVES")
    topics=[t for c in a["categories"] for t in c["topics"]]
    need(len(topics)==65 and len({t["scopeKey"] for t in topics})==65,"TOPIC_SCOPE")
    need(p["sharedExistingPaths"]==a["sharedExistingPaths"] and p["conceptualOverlapCandidates"]==a["conceptualOverlapCandidates"],"OVERLAP")
    work=p["articleTopics"]
    need([t["scopeKey"] for t in work]==[t["scopeKey"] for t in topics],"TOPICS")
    count=0
    for i,(t,w) in enumerate(zip(topics,work),1):
        deps=sorted({group_of[k] for k in t["databaseDependencies"]})
        need(w["prerequisiteGroups"]==deps and w["wave"]==1+max((by_id[k]["wave"] for k in deps),default=0) and w["priorityWithinWave"]==i,"ARTICLE_ORDER")
        need(w["sourceCandidates"]==t["sourceCandidates"] and w["completionCriteria"]==t["completionCriteria"],"ARTICLE_CRITERIA")
        need(w["approvedArticleIds"] is None and w["approvedArticleCount"] is None and w["approval"]=="hold","ARTICLE_APPROVAL")
        overlaps=[f"overlap:{j:02d}" for j,g in enumerate(a["conceptualOverlapCandidates"],1) if t["scopeKey"] in g["scopeKeys"]]
        tk="topic:"+t["scopeKey"]
        need(w["lockKeys"]==unique([tk]+["path:"+v for v in t["existingPaths"]]+overlaps),"ARTICLE_LOCKS")
        need(len(w["units"])==len(t["candidateUnits"]),"UNITS")
        for j,(u,src) in enumerate(zip(w["units"],t["candidateUnits"]),1):
            count+=1
            need(u["unitKey"]==f'{t["scopeKey"]}-U{j:02d}' and u["kind"]==src["kind"] and u["path"]==src["path"],"UNIT_ID")
            need(u["articleId"] is None and u["approval"]=="hold","UNIT_APPROVAL")
            need(u["lockKeys"]==unique([tk]+(["path:"+u["path"]] if u["path"] else ["new-path:unassigned"])+overlaps),"UNIT_LOCKS")
    need(count==sum(len(t["candidateUnits"]) for t in topics),"UNIT_COUNT")
    expected_aw=[dict(wave=i,scopeKeys=[t["scopeKey"] for t in work if t["wave"]==i]) for i in sorted({t["wave"] for t in work})]
    need(p["articleWaves"]==expected_aw,"ARTICLE_WAVES")
    c=p["concurrency"]
    need(c["mode"]=="plan_only" and c["parallelLimit"] is None and c["automaticMerge"] is False and c["productionLockImplementation"] is False,"CONCURRENCY")
    need(all(c[k].strip() for k in ("lockPolicy","revisionPolicy","unknownPathPolicy")) and len(c["stopOn"])>=6,"CONFLICT_STOPS")
    b=p["backup"]
    need(b["policyPath"]=="management/backup-policy.md" and b["status"]=="hold" and b["actualBackupPerformed"] is False and b["approvedDestination"] is None and b["expectedArchiveSha256"] is None,"BACKUP_HOLD")
    need(len(b["requiredBeforeProduction"])>=6 and len(b["stopOn"])>=6,"BACKUP_GATES")
    return dict(ok=True,databaseTypes=len(keys),groups=len(groups),cycleGroups=sum(g["cycle"] for g in groups),requiredTypeEdges=sum(len(v) for v in adj.values()),dbWaves=len(expected_waves),articleTopics=len(topics),articleUnits=count,articleWaves=len(expected_aw),sharedPaths=len(a["sharedExistingPaths"]),conceptualOverlapGroups=len(a["conceptualOverlapCandidates"]),registrationAllowed=False,publicationAllowed=False,backupPerformed=False)

def main():
    print(json.dumps(validate(load("management/production-order.json"),load("management/db-registration-scope.json"),load("management/article-scope.json")),ensure_ascii=False))
if __name__=="__main__":
    main()
