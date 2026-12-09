"""E-07 offline simulated monitoring/notification preview. No adapters executed, no delivery."""
import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import re
ROOT=Path(__file__).resolve().parents[2]
JST=timezone(timedelta(hours=9))
FLAGS=("activationAllowed","acquisitionAllowed","deliveryAllowed","writeAllowed","publicationAllowed","periodicExecutionAllowed","automaticApproval","billingChangesAllowed","permissionChangesAllowed")
LIMITS=dict(maxEvents=100,maxHistory=1000,maxInputBytes=262144,maxAttempts=2,maxElapsedSeconds=60,maxCandidateChanges=100)
TYPES={"MON-01":("version","external",("UPDATE","HOTFIX","VERSION_CHANGE"),("SRC-01","SRC-03","SRC-05","SRC-06")),"MON-02":("database","external",("DB_CHANGE","LARGE_CHANGE"),("SRC-04",)),"MON-03":("impact","local",("ARTICLE_REVIEW","LARGE_CHANGE"),()),"MON-04":("quality","local",("QUALITY_ERROR","LINK_ERROR"),()),"MON-05":("ci","local",("BUILD_FAILURE","DEPLOY_FAILURE"),()),"MON-06":("security","local",("SECURITY_REVIEW","SECURITY_BLOCK"),()),"MON-07":("backup","local",("BACKUP_FAILURE",),()),"MON-08":("approval","local",("APPROVAL_HOLD",),())}
STOP={"LARGE_CHANGE","SECURITY_BLOCK","QUALITY_ERROR","BUILD_FAILURE","DEPLOY_FAILURE","BACKUP_FAILURE"}
STATES={"success","partial","failure","skipped","not_run","timeout","conflict"}
KEYS={"jobId","event","observation","observedAt","status","count","attempts","elapsedSeconds"}
def need(ok,code):
    if not ok: raise ValueError(code)
def integer(v,lo,hi):
    return type(v) is int and lo<=v<=hi
def read_json(path):
    with Path(path).open("rb") as f: data=f.read(LIMITS["maxInputBytes"]+1)
    need(len(data)<=LIMITS["maxInputBytes"],"INPUT_SIZE")
    def pairs(xs):
        d={}
        for k,v in xs:
            need(k not in d,"DUPLICATE_KEY");d[k]=v
        return d
    return json.loads(data,object_pairs_hook=pairs,parse_constant=lambda v:need(False,"NONFINITE"))
def times(value):
    need(isinstance(value,str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})",value),"TIMESTAMP")
    d=datetime.fromisoformat(value.replace("Z","+00:00"));return d.astimezone(timezone.utc).isoformat(),d.astimezone(JST).isoformat()
def config(c,s,root=ROOT):
    need(c["schemaVersion"]==1 and c["mode"]=="offline_fixture_preview" and c["task"]=="E-07","MODE")
    need(all(c[k] is False for k in FLAGS) and c["limits"]==LIMITS,"BOUNDARY")
    rows=c["jobs"];need([x["id"] for x in rows]==list(TYPES),"JOBS")
    src={x["id"]:x for x in s["sources"]}
    need(len(src)==15 and all(x["permissionStatus"]=="hold" and x["acquisitionAllowed"] is False for x in src.values()),"SOURCE_HOLD")
    for i,x in enumerate(rows):
        k,e,events,sources=TYPES[x["id"]]
        need(x["kind"]==k and x["environment"]==e and tuple(x["events"])==events and tuple(x["sources"])==sources and x["priority"]==i+1,"MAPPING")
        need(x["enabled"] is False and all(x[v] is None for v in ("schedule","notificationChannel","approval")),"ACTIVATION")
        path=root/x["adapter"]
        need(x["adapter"].startswith("scripts/data/") and ".." not in Path(x["adapter"]).parts and path.is_file() and path.resolve().is_relative_to((root/"scripts/data").resolve()),"ADAPTER")
    return {x["id"]:x for x in rows}
def preview(c,s,fixture):
    jobs=config(c,s)
    need(set(fixture)=={"synthetic","events","seen"} and fixture["synthetic"] is True,"FIXTURE_ONLY")
    events,seen=fixture["events"],fixture["seen"]
    need(isinstance(events,list) and len(events)<=LIMITS["maxEvents"] and isinstance(seen,list) and len(seen)<=LIMITS["maxHistory"],"BOUNDS")
    need(all(isinstance(x,str) and re.fullmatch("[0-9a-f]{64}",x) for x in seen) and len(set(seen))==len(seen),"HISTORY")
    checked=[]
    for x in events:
        need(isinstance(x,dict) and set(x)==KEYS and x["jobId"] in jobs,"EVENT_SCHEMA")
        j=jobs[x["jobId"]]
        need(x["event"] in j["events"]+["NO_CHANGE","RUN_STATUS"] and x["status"] in STATES,"EVENT_KIND")
        need(isinstance(x["observation"],str) and re.fullmatch("[0-9a-f]{64}",x["observation"]),"OBSERVATION")
        u,t=times(x["observedAt"])
        need(integer(x["count"],0,1000000) and integer(x["attempts"],0,100) and integer(x["elapsedSeconds"],0,86400),"COUNTS")
        need(x["event"]!="NO_CHANGE" or x["count"]==0,"NO_CHANGE")
        need(x["status"] not in ("not_run","skipped") or (x["count"]==x["attempts"]==x["elapsedSeconds"]==0 and x["event"]=="RUN_STATUS"),"NOT_RUN")
        key=hashlib.sha256(json.dumps([x["jobId"],x["event"],x["observation"]],separators=(",",":")).encode()).hexdigest()
        checked.append((x,j,u,t,key))
    # Reject inconsistent reuse of an observation key instead of silently ignoring it.
    signatures={}
    for x,j,u,t,key in checked:
        sig=(x["status"],x["count"],x["attempts"],x["elapsedSeconds"])
        need(key not in signatures or signatures[key]==sig,"OBSERVATION_CONFLICT")
        signatures[key]=sig
    output=[];seen=set(seen);stopped=False
    for x,j,u,t,key in sorted(checked,key=lambda a:(a[2],a[1]["priority"],a[4])):
        reason=None;kind="candidate"
        if x["status"] in ("not_run","skipped"):kind="skipped"
        elif x["attempts"]>LIMITS["maxAttempts"] or x["elapsedSeconds"]>LIMITS["maxElapsedSeconds"] or x["status"] in ("failure","timeout","conflict") or x["event"] in STOP or (x["event"]=="DB_CHANGE" and x["count"]>LIMITS["maxCandidateChanges"]):
            kind="stop";stopped=True;reason="limit_or_failure"
        elif x["status"]=="partial":kind="review";reason="partial_result"
        elif x["event"] in ("NO_CHANGE","RUN_STATUS"):kind="suppressed"
        if key in seen:kind="duplicate"
        else:seen.add(key)
        output.append(dict(jobId=x["jobId"],event=x["event"],observedUtc=u,observedJst=t,status=x["status"],count=x["count"],attempts=x["attempts"],elapsedSeconds=x["elapsedSeconds"],key=key,disposition=kind,reason=reason,notificationDelivered=False))
    return dict(ok=True,synthetic=True,mode=c["mode"],configuredJobs=len(jobs),activeJobs=0,observations=len(output),stopRequired=stopped,preview=output,actualRuns=0,actualNotifications=0,**{k:False for k in FLAGS})
def main():
    ap=argparse.ArgumentParser();ap.add_argument("--fixture",type=Path,required=True);a=ap.parse_args()
    try:
        v=preview(read_json(ROOT/"management/monitoring-preview.json"),read_json(ROOT/"management/source-policy.json"),read_json(a.fixture))
    except (ValueError,KeyError,TypeError,OverflowError,OSError):
        # Never echo untrusted input or paths.
        ap.exit(1,"E07_PREVIEW_REJECTED\n")
    print(json.dumps(v,ensure_ascii=False))
if __name__=="__main__":main()
