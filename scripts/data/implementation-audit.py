"""G-02: offline read-only evidence inventory, not a release approval."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[2]
def require(ok, message):
    if not ok:
        raise ValueError(message)
def load(path):
    return json.loads(path.read_text(encoding="utf-8"))
def specs(text):
    guides = {}
    ops = {}
    major = section = None
    in_ops = False
    for line in text.splitlines():
        if line.startswith("## "):
            name = line[3:]
            major = name if name.endswith("の仕様") else None
            in_ops = name == "運営・自動化の仕様"
            if major and not in_ops:
                guides[major] = 0
            section = None
        elif line.startswith("### "):
            section = line[4:]
            if in_ops and section == "仕様決定工程の記録":
                break
            if in_ops and section != "中項目構成（決定済み）":
                ops[section.removesuffix("（決定済み）")] = 0
        elif in_ops and section and section != "中項目構成（決定済み）" and re.match(r"^\d+\. ", line):
            ops[section.removesuffix("（決定済み）")] += 1
        elif major and not in_ops:
            if section == "カテゴリー構成（決定済み）":
                continue
            if major == "職業・ビルドの仕様" and section == "レベル帯別ビルド（決定済み）" and re.fullmatch(r"- Lv\.\d+～\d+", line):
                continue
            if line.startswith("- ") or (major == "ギルドの仕様" and re.match(r"^\d+\. ", line)):
                guides[major] += 1
    return guides, ops
def rate(rows):
    n = sum(x["status"] == "完了" for x in rows)
    d = sum(x["status"] != "対象外" for x in rows)
    return {"numerator": n, "denominator": d, "percent": round(n / d * 100, 1) if d else None}
def reconcile(t, p, release, tracked):
    rows = t["tasks"]
    ids = {x["id"]: x for x in rows}
    require(len(rows) == len(ids) == 50, "TASK_IDS")
    require(t["wikiVersion"] == p["wikiVersion"], "VERSION")
    scopes = {x["id"]: x["scope"] for x in release["taskClassifications"]}
    require(len(scopes) == 50 and scopes == {x["id"]: x["releaseScope"] for x in rows}, "SCOPE")
    require(Counter(scopes.values()) == {"必須":41,"任意":3,"リリース後":6}, "SCOPE_COUNTS")
    require(rate(rows) == p["taskProgress"]["completion"], "TOTAL")
    require(set(p["taskProgress"]["completedIds"]) == {x["id"] for x in rows if x["status"] == "完了"}, "DONE_IDS")
    for group in p["taskProgress"]["groups"]:
        members = [x for x in rows if x["group"] == group["id"]]
        require(rate(members) == group["completion"], "GROUP")
        require(all(group["statusCounts"][s] == sum(x["status"] == s for x in members) for s in t["rules"]["statusValues"]), "GROUP_STATES")
    require(all(p["taskProgress"]["statusCounts"][s] == sum(x["status"] == s for x in rows) for s in t["rules"]["statusValues"]), "STATES")
    for scope,key in [("必須","requiredTaskCompletion"),("任意","optionalTaskCompletion"),("リリース後","postReleaseTaskCompletion")]:
        require(rate([x for x in rows if x["releaseScope"] == scope]) == p["release"][key], "SCOPE_PROGRESS")
    visited, active = set(), set()
    def visit(id):
        require(id in ids and id not in active, "DEPENDENCY")
        if id in visited:
            return
        active.add(id)
        for dep in ids[id]["dependencies"]:
            visit(dep)
            if ids[id]["status"] == "完了":
                require(ids[dep]["status"] == "完了", "INCOMPLETE_DEPENDENCY")
        active.remove(id)
        visited.add(id)
    for id in ids:
        visit(id)
    def exists(path):
        return path in tracked or any(f.startswith(path.rstrip("/")+"/") for f in tracked)
    result = []
    for row in rows:
        missing = [x for x in row["relatedPaths"] if not exists(x)]
        result.append(dict(id=row["id"], title=row["title"], taskStatus=row["status"], scope=row["releaseScope"], implementation=row["implementationStatus"], verification=row["verificationStatus"], publication=row["publicationStatus"], dependencies=row["dependencies"], ready=row["status"] != "完了" and all(ids[d]["status"] == "完了" for d in row["dependencies"]), separateApproval=row["requiresSeparateApproval"], specificationRefs=row["specificationRefs"], relatedPaths=row["relatedPaths"], missingPaths=missing, evidence=row["evidence"], evidenceStatus="要確認" if missing or (row["status"]=="完了" and not row["evidence"]) else "台帳参照あり"))
    return result
def assess(root, quality, security_source, security_site):
    t=load(root/"management/tasks.json");p=load(root/"management/progress.json");release=load(root/"management/release-criteria.json")
    tracked=set(subprocess.check_output(["git","ls-files","-z"],cwd=root).decode().split("\0"))-{""}
    guides,ops=specs((root/"AGENTS.md").read_text(encoding="utf-8"))
    expected_guides={x["title"]+"の仕様":x["approvedItems"] for x in p["specifications"]["majorItems"] if x["title"] not in ("Wiki全体の仕様","運営・自動化")}
    expected_ops={x["title"]:x["approvedItems"] for x in p["specifications"]["operations"]}
    require(guides == expected_guides and ops == expected_ops, "SPEC_COUNTS")
    rows=reconcile(t,p,release,tracked)
    types=load(root/"data/dataset-types.json")["types"]
    require(len(types)==len({x["key"] for x in types})==40,"DATASET_TYPES")
    db=[]
    for x in types:
        schema="data/"+x["schema"];dataset="data/"+x["dataset"]
        require(schema in tracked and dataset in tracked,"DATASET_FILES")
        data=load(root/dataset)
        db.append(dict(key=x["key"],title=x["title"],schema=schema,dataset=dataset,records=len(data["records"]),quality="実データ未登録" if not data["records"] else "個別品質要確認"))
    cats=[]
    for x in p["articles"]["categories"]:
        pages=sorted(f for f in tracked if f.startswith(x["path"]) and f.endswith(".md"))
        cats.append(dict(title=x["title"],path=x["path"],markdownPages=len(pages),articleCompletion=None))
    require(len(cats)==9,"CATEGORIES")
    counts=Counter((x["severity"],x["code"]) for x in quality["issues"])
    for k,v in quality["totals"].items():
        require(sum(n for (severity,_),n in counts.items() if severity==k)==v,"QUALITY_COUNTS")
    require(quality["counts"]["datasetTypes"]==len(db) and quality["counts"]["records"]==sum(x["records"] for x in db),"QUALITY_DATASET_COUNTS")
    require(not quality["publicationAllowed"],"QUALITY_APPROVAL")
    security=Counter((x["severity"],x["code"]) for doc in (security_source,security_site) for x in doc["findings"])
    return dict(schemaVersion=1,version=t["wikiVersion"],specifications=dict(guides=guides,operations=ops,total=sum(guides.values())+sum(ops.values()),individualImplementationCompletion=None),tasks=rows,completion=rate(t["tasks"]),databases=db,categories=cats,quality=dict(totals=quality["totals"],byCode=[dict(severity=s,code=c,count=n) for (s,c),n in sorted(counts.items())]),security=[dict(severity=s,code=c,count=n) for (s,c),n in sorted(security.items())],formalReleaseApproval=release["formalReleaseApproval"],releaseReadiness=None,writeAllowed=False,publicationAllowed=False,limitations="関連ファイルの存在・証跡の台帳照合は全項目の意味的適合を保証しない。未確認・要確認を維持。")
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--quality",type=Path,required=True);parser.add_argument("--security-source",type=Path,required=True);parser.add_argument("--security-site",type=Path,required=True)
    args=parser.parse_args()
    result=assess(ROOT,load(args.quality),load(args.security_source),load(args.security_site))
    print(json.dumps(result,ensure_ascii=False))
if __name__=="__main__":
    main()
