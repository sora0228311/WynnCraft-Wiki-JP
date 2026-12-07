"""Read-only P-01-02 source policy integrity check. No network or permission grants."""
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[2]
def load(path):
    return json.loads(path.read_text(encoding="utf-8"))
def require(ok,code):
    if not ok:
        raise ValueError(code)
def evaluate(catalog,agents,ledger):
    section=agents.split("### 攻略情報の調査・収集（決定済み）",1)[1].split("#### A. 情報収集先",1)[1].split("#### B. 調査対象",1)[0]
    expected=re.findall(r"(?m)^\d+\. (.+)$",section)
    rows=catalog["sources"]
    require(len(expected)==len(rows)==catalog["sourceCount"]==15,"SOURCE_COUNT")
    require([x["name"] for x in rows]==expected and [x["id"] for x in rows]==[f"SRC-{i:02d}" for i in range(1,16)],"SOURCE_IDENTITIES")
    require(ledger["approval"]["status"]=="承認済み" and ledger["tasks"][1]["id"]=="P-01-02","PREPARATION_SCOPE")
    require(catalog["gameVersion"] is None,"GAME_VERSION_UNCONFIRMED")
    require(all(catalog[k] is False for k in ("acquisitionAllowed","publicationAllowed","automaticApproval")),"CATALOG_APPROVAL")
    for x in rows:
        require(x["reviewState"] in ("partial","conflict","unresolved"),"REVIEW_STATE")
        require(x["permissionStatus"]=="hold" and x["permissionEvidence"] is None and x["approvedOn"] is None and all(x[k] is False for k in ("acquisitionAllowed","redistributionAllowed","publicationAllowed")),"SOURCE_APPROVAL")
        require(x["remaining"] and x["reviewSummary"] and x["verifiedOn"]==catalog["reviewedOn"],"EVIDENCE")
        require(x["evidenceUrls"] or x["reviewState"]=="unresolved","EVIDENCE_URL")
        for url in x["evidenceUrls"]:
            u=urlsplit(url)
            require(u.scheme=="https" and u.hostname and not u.username and not u.password and not u.query and not u.fragment,"SOURCE_URL")
    require(rows[1]["reviewState"]=="conflict" and rows[3]["reviewState"]=="unresolved","UNRESOLVED_TERMS")
    api=catalog["api"]
    require(api["version"]=="v3" and api["canonicalReadable"] is False and api["redistribution"]=="unconfirmed","API_TERMS")
    require(api["buckets"]==["SHARED","PLAYER","GUILD","ITEMS","LEADERBOARDS","MAP"] and api["guestRpmPerBucket"]==50 and api["authenticatedRpmPerBucket"]==120,"API_DOCUMENTED_LIMIT")
    require(all(api[k] is False for k in ("networkAllowed","authAllowed","bulkAllowed","scheduleAllowed","rawPublicationAllowed")),"API_APPROVAL")
    return dict(sourceCount=15,reviewStates={k:sum(x["reviewState"]==k for x in rows) for k in ("partial","conflict","unresolved")},permissionHeld=15,canonicalApiTermsReadable=False,acquisitionAllowed=False,publicationAllowed=False,gameVersion=None)
if __name__=="__main__":
    print(json.dumps(evaluate(load(ROOT/"management/source-policy.json"),(ROOT/"AGENTS.md").read_text(encoding="utf-8"),load(ROOT/"management/p01-tasks.json")),ensure_ascii=False))
