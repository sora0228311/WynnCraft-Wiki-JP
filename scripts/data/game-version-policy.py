"""P-01-03: offline metadata review; candidate version is not a registration approval."""
import datetime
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
def day(v):
    try:
        return datetime.date.fromisoformat(v).isoformat()==v
    except (ValueError,TypeError):
        return False
def game_key(v):
    if not isinstance(v,str):
        return None
    m=re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:_([1-9]\d*))?",v)
    return tuple(int(x or 0) for x in m.groups()) if m else None
def classify_version(value,target):
    # A match is a version label match only, never verification of the record itself.
    if value is None or target is None:
        return "unknown"
    a,b=game_key(value),game_key(target)
    if a is None or b is None:
        return "unrecognized"
    return "same_label" if a==b else "older" if a<b else "newer"
def url_ok(v,hosts):
    if not isinstance(v,str):
        return False
    u=urlsplit(v)
    return u.scheme=="https" and u.netloc in hosts and not u.query and not u.fragment and bool(u.path)
def evaluate(c,source,api,ledger):
    require(c["schemaVersion"]==1 and day(c["reviewedOn"]),"METADATA")
    require(ledger["approval"]["status"]=="承認済み" and ledger["tasks"][2]["id"]=="P-01-03","PREPARATION_SCOPE")
    require(ledger["tasks"][1]["status"]=="完了","DEPENDENCY")
    require(c["approval"]=={"status":"hold","evidence":None,"approvedOn":None},"TARGET_APPROVAL")
    require(source["gameVersion"] is None and api["gameVersion"] is None,"LEGACY_UNKNOWN")
    require(len(source["sources"])==15 and all(x["permissionStatus"]=="hold" and not x["acquisitionAllowed"] and not x["publicationAllowed"] and not x["redistributionAllowed"] for x in source["sources"]),"SOURCE_PERMISSION")
    require(re.fullmatch(r"ver\.\d+\.\d+\.\d+",c["wikiVersionAtReview"]) is not None,"WIKI_VERSION")
    g=c["game"]
    require(g["approvedTarget"] is None and g["observedLiveVersion"] is None and g["status"]=="candidate_only","GAME_APPROVAL")
    require(game_key(g["latestDocumentedMain"]) is not None and "_" not in g["latestDocumentedMain"] and game_key(g["latestAnnouncedHotfix"]) is not None and "_" in g["latestAnnouncedHotfix"],"GAME_FORMAT")
    require(game_key(g["latestAnnouncedHotfix"])[:3]==game_key(g["latestDocumentedMain"])[:3] and g["targetCandidate"]==g["latestAnnouncedHotfix"],"CANDIDATE_RELATION")
    require(g["limitations"],"LIMITATIONS")
    e=g["evidence"]
    require(len(e)>=3 and len({x["url"] for x in e})==len(e),"GAME_EVIDENCE")
    for x in e:
        hosts={"SRC-05":{"wynncraft.com"},"SRC-02":{"wynncraft.wiki.gg"}}.get(x["sourceId"],set())
        require(url_ok(x["url"],hosts) and game_key(x["version"]) is not None and day(x["date"]) and x["date"]<=c["reviewedOn"] and x["dateKind"] in ("announced_release_day","listed_release_day","publication_day") and x["access"] in ("indexed_announcement","indexed_history") and x["note"],"GAME_EVIDENCE")
    require(any(x["version"]==g["targetCandidate"] and x["sourceId"]=="SRC-05" and x["dateKind"]=="publication_day" for x in e) and any(x["version"]==g["latestDocumentedMain"] and x["sourceId"]=="SRC-02" for x in e),"CANDIDATE_EVIDENCE")
    require(max(game_key(x["version"]) for x in e)==game_key(g["targetCandidate"]),"CANDIDATE_ORDER")
    m=c["minecraft"]
    require(m["edition"]=="Java Edition" and re.fullmatch(r"\d+\.\d+\.\d+",m["minimum"]) is not None and m["upperBound"] is None and m["exactLatestClient"] is None and m["bedrockSupported"] is False and m["recommendation"]=="latest_client_per_official_faq" and m["sourceId"]=="SRC-01" and url_ok(m["url"],{"wynncraft.com"}),"MINECRAFT_METADATA")
    a=c["api"]
    require(a["major"]==api["apiVersion"]=="v3" and re.fullmatch(r"v3\.\d+\.\d+",a["latestDocumentedRevision"]) is not None and day(a["revisionDate"]) and a["revisionDate"]<=c["reviewedOn"] and a["liveRevision"] is None and a["legacy"]==["v1","v2"] and a["sourceId"]=="SRC-04" and url_ok(a["introUrl"],{"docs.wynncraft.com"}) and url_ok(a["changelogUrl"],{"docs.wynncraft.com"}),"API_METADATA")
    r=c["rules"]
    require(r["versionAxes"]==["wynncraft","minecraft","api","wiki"] and r["preserveExactGameVersion"] is True and r["unknownAsNull"] is True,"VERSION_AXES")
    require(set(r)=={"versionAxes","preserveExactGameVersion","unknownAsNull","crossVersionCarryForward","automaticTargetApproval","automaticRecordUpdate","registrationAllowed","acquisitionAllowed","publicationAllowed","periodicExecutionAllowed"} and all(r[k] is False for k in r if k not in ("versionAxes","preserveExactGameVersion","unknownAsNull")),"APPROVAL_BOUNDARY")
    return dict(gameCandidate=g["targetCandidate"],documentedMain=g["latestDocumentedMain"],approvedGameVersion=None,observedLiveVersion=None,minecraftMinimum=m["minimum"],apiMajor=a["major"],documentedApiRevision=a["latestDocumentedRevision"],wikiVersionAtReview=c["wikiVersionAtReview"],sourcePermissionsHeld=15,registrationAllowed=False,acquisitionAllowed=False,publicationAllowed=False)
if __name__=="__main__":
    print(json.dumps(evaluate(*(load(ROOT/"management"/x) for x in ("game-version-policy.json","source-policy.json","api-endpoints.json","p01-tasks.json"))),ensure_ascii=False))
