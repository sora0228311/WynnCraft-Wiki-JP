"""P-01-05 read-only candidate scope review; never writes to docs or data."""
import json
from pathlib import Path
from collections import Counter, defaultdict

ROOT = Path(__file__).resolve().parents[2]
def load(path, root=ROOT):
    return json.loads((root / path).read_text(encoding="utf-8"))

def require(ok, code):
    if not ok:
        raise ValueError(code)

def review(s, r, d, root=ROOT):
    cs=s["categories"]; expected=r["articles"]["categories"]
    require(s["schemaVersion"]==1 and len(cs)==len(expected)==9, "CATEGORIES")
    require(all(s[k] is None for k in ("approvedGameVersion","articleTotal","approvedArticleIds","completedArticleCount")), "SCOPE_APPROVAL")
    flags={"registrationAllowed","articlePublicationAllowed","acquisitionAllowed","automaticApproval","periodicExecutionAllowed","formalReleaseAllowed"}
    require(set(s["restrictions"])==flags and all(v is False for v in s["restrictions"].values()), "RESTRICTIONS")
    require(len(s["commonCompletionCriteria"])>=6 and all(isinstance(v,str) and v.strip() for v in s["commonCompletionCriteria"]), "CRITERIA")
    db={t["key"]:t for t in d["types"]}
    require(len(db)==40, "DB_TYPES")
    topics=[]; paths=defaultdict(list)
    dirs=["guide","classes","leveling","quests","items","endgame","professions","exploration","guilds"]
    for c,e,folder in zip(cs,expected,dirs):
        require(c["id"]==e["id"] and c["title"]==e["title"] and c["directory"]=="docs/"+folder+"/", "CATEGORY_ID")
        require(all(c[k] is None for k in ("approvedArticleIds","articleTotal","completedArticleCount")), "CATEGORY_APPROVAL")
        require([t["topic"] for t in c["topics"]]==e["topics"], "TOPIC_COVERAGE")
        for n,t in enumerate(c["topics"],1):
            require(t["scopeKey"]==f'{c["id"]}-{n:02d}', "TOPIC_ID")
            topics.append(t)
            require(t["approval"]=="hold" and all(t[k] is None for k in ("approvedArticleIds","candidateArticleCount","articleTotal","completedArticleCount")), "TOPIC_APPROVAL")
            require(t["completionCriteria"].strip() and t["existingPaths"] and t["candidateUnits"], "TOPIC_FIELDS")
            for p in t["existingPaths"]:
                require(p.startswith(c["directory"]) and ".." not in Path(p).parts and p.endswith(".md") and (root/p).is_file(), "ARTICLE_PATH")
                paths[p].append(t["scopeKey"])
            for p in t["templateCandidates"]:
                require(p.startswith("templates/") and ".." not in Path(p).parts and p.endswith(".md") and (root/p).is_file(), "TEMPLATE_PATH")
            deps=t["databaseDependencies"]
            require(len(deps)==len(set(deps)) and all(k in db for k in deps), "DEPENDENCIES")
            require(t["sourceCandidates"]==sorted({v for k in deps for v in db[k]["sourceCandidates"]}), "SOURCE_CANDIDATES")
            observed=[]
            for u in t["candidateUnits"]:
                require(u["approval"]=="hold" and u["articleId"] is None, "UNIT_APPROVAL")
                if u["kind"]=="existing_page_review":
                    require(u["path"] in t["existingPaths"], "UNIT_PATH")
                    observed.append(u["path"])
                else:
                    require(u["kind"]=="future_individual_expansion" and u["path"] is None and u["subject"]==t["topic"], "UNIT_EXPANSION")
            require(observed==t["existingPaths"] and len(observed)==len(set(observed)), "UNIT_COVERAGE")
    require(len(topics)==65==r["articles"]["topicCount"], "TOPIC_COUNT")
    keys={t["scopeKey"] for t in topics}
    require(len(keys)==65, "DUPLICATE_TOPIC")
    shared={p:k for p,k in paths.items() if len(k)>1}
    require({g["path"]:g["scopeKeys"] for g in s["sharedExistingPaths"]}==shared and len(s["sharedExistingPaths"])==len(shared), "SHARED_PATHS")
    for t in topics:
        require(t["duplicateGroupKeys"]==[p for p,k in shared.items() if t["scopeKey"] in k], "DUPLICATE_MAPPING")
    for group in s["conceptualOverlapCandidates"]:
        require(len(set(group["scopeKeys"]))>=2 and set(group["scopeKeys"])<=keys and group["rule"].strip(), "OVERLAP")
    require(len(s["conceptualOverlapCandidates"])>0, "OVERLAP_EMPTY")
    return {"ok":True,"categories":len(cs),"topics":len(topics),"existingDistinctPaths":len(paths),"sharedPaths":len(shared),"candidateUnits":sum(len(t["candidateUnits"]) for t in topics),"approvedArticleTotal":None,"publicationAllowed":False,"registrationAllowed":False}

def main():
    print(json.dumps(review(load("management/article-scope.json"),load("management/release-criteria.json"),load("management/db-registration-scope.json")),ensure_ascii=False))
if __name__=="__main__":
    main()
