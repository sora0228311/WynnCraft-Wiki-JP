"""P-01-04 offline DB scope inventory; no real record or ID generation."""
import json
import re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
def load(p):
    return json.loads(p.read_text(encoding="utf-8"))
def require(ok,code):
    if not ok:
        raise ValueError(code)
def extract_targets(obj):
    result=set()
    if isinstance(obj,dict):
        if "datasetType" in obj and isinstance(obj["datasetType"],dict) and isinstance(obj["datasetType"].get("const"),str):
            result.add(obj["datasetType"]["const"])
        for v in obj.values():
            result.update(extract_targets(v))
    elif isinstance(obj,list):
        for v in obj:
            result.update(extract_targets(v))
    return result
def inputs(root=ROOT):
    d=load(root/"data/dataset-types.json")
    schemas={x["key"]:load(root/"data"/x["schema"]) for x in d["types"]}
    datasets={x["key"]:load(root/"data"/x["dataset"]) for x in d["types"]}
    return dict(c=load(root/"management/db-registration-scope.json"),registry=d,fields=(root/"data/category-fields.psv").read_text(encoding="utf-8"),common=load(root/"data/schemas/common.schema.json"),schemas=schemas,datasets=datasets,criteria=load(root/"management/release-criteria.json"),phase=load(root/"management/phase-transition.json"),api=load(root/"management/api-endpoints.json"),sources=load(root/"management/source-policy.json"),version=load(root/"management/game-version-policy.json"),ledger=load(root/"management/p01-tasks.json"))
def evaluate(c,registry,fields,common,schemas,datasets,criteria,phase,api,sources,version,ledger):
    rows=c["types"];original=registry["types"];keys=[x["key"] for x in original]
    require(c["schemaVersion"]==1 and len(rows)==len(original)==len(set(keys))==40 and registry["typeCount"]==40,"TYPE_COUNT")
    require([x["key"] for x in rows]==keys and set(schemas)==set(datasets)==set(keys),"TYPE_SCOPE")
    require(ledger["tasks"][2]["status"]=="完了" and ledger["tasks"][3]["id"]=="P-01-04" and ledger["approval"]["status"]=="承認済み","DEPENDENCY")
    require(c["approvedGameVersion"] is None and version["game"]["approvedTarget"] is None and c["gameVersionCandidate"]==version["game"]["targetCandidate"],"VERSION_APPROVAL")
    require(c["approvedRecordTotal"] is None and c["candidateRecordTotal"] is None and criteria["database"]["recordTotal"] is None,"TOTAL_APPROVAL")
    require(set(c["restrictions"])=={"registrationAllowed","acquisitionAllowed","publicationAllowed","automaticApproval","periodicExecutionAllowed"} and all(v is False for v in c["restrictions"].values()),"APPROVAL")
    require(c["commonRecordRequired"]==common["$defs"]["record"]["required"],"COMMON_FIELDS")
    require(c["idPolicy"]=="datasetType:lowercase UUID v4; assign only after identity review; preserve through revisions","ID_POLICY")
    source_ids={x["id"] for x in sources["sources"]}
    require(len(source_ids)==15 and all(x["permissionStatus"]=="hold" and x["acquisitionAllowed"] is False and x["publicationAllowed"] is False and x["redistributionAllowed"] is False for x in sources["sources"]),"SOURCE_APPROVAL")
    definitions=[line.split("|") for line in fields.splitlines() if line.strip()]
    require(len(definitions)==40 and [x[0] for x in definitions]==keys,"FIELD_SCOPE")
    mappings={x["dataset"]:x for x in api["mapping"]}
    require(len(mappings)==len(api["mapping"])==40 and set(mappings)==set(keys),"API_SCOPE")
    required=optional=known=reference_fields=0
    for i,(row,t,d) in enumerate(zip(rows,original,definitions)):
        k=t["key"];s=schemas[k];ds=datasets[k];crit=criteria["database"]["types"][i];old=phase["datasets"][i];m=mappings[k]
        require(row["specItem"]==t["specItem"]==crit["specItem"]==old["specItem"]==i+15 and row["title"]==t["title"]==crit["title"]==old["title"] and old["key"]==k,"SPEC_ITEM")
        require(row["schema"]=="data/"+t["schema"] and row["dataset"]=="data/"+t["dataset"] and row["specReferences"]==d[1],"PATH")
        require(all(row[x] is None for x in ("targetRecordIds","candidateRecordCount","approvedRecordIds","recordTotal")) and crit["approvedRecordIds"] is None and crit["recordTotal"] is None and old["approvedRecordIds"] is None and old["recordTotal"] is None and row["approvalStatus"]=="hold" and row["registrationAllowed"] is False,"RECORD_APPROVAL")
        require(ds["datasetType"]==k and ds["purpose"]=="game_data" and isinstance(ds["records"],list) and len(ds["records"])==row["observedRegisteredRecords"]==0,"REAL_RECORDS")
        require(s["allOf"][1]["properties"]["datasetType"]["const"]==k,"SCHEMA_TYPE")
        item=s["allOf"][1]["properties"]["records"]["items"]["properties"];facts=item["facts"]
        require(item["id"]["pattern"].startswith("^"+k+":") and "4[0-9a-f]" in item["id"]["pattern"],"ID_SCHEMA")
        for name,definition in (("requiredFields",d[2]),("optionalFields",d[3])):
            expected=[part.split(":",1) for part in definition.split()]
            actual=row[name]
            require([[x["name"],x["code"]] for x in actual]==expected,"FIELD_DEFINITION")
            for x in actual:
                prop=facts["properties"][x["name"]]
                require(x["knownRequired"]==(prop["properties"].get("state",{}).get("const")=="known")==x["code"].startswith("!"),"KNOWN_REQUIRED")
                targets=extract_targets(prop)
                require(len(x["referenceTargets"])==len(set(x["referenceTargets"])) and set(x["referenceTargets"])==targets and targets<=set(keys),"REFERENCE_TARGET")
                known+=int(x["knownRequired"]);reference_fields+=int(bool(targets))
        req=[x["name"] for x in row["requiredFields"]];opt=[x["name"] for x in row["optionalFields"]]
        require(req==facts["required"] and set(req+opt)==set(facts["properties"]) and len(req+opt)==len(set(req+opt)) and len(req)==t["requiredFacts"] and len(opt)==t["optionalFacts"],"SCHEMA_FIELDS")
        required+=len(req);optional+=len(opt)
        require(row["apiCandidateEndpointIds"]==m["endpointIds"] and row["apiCoverage"]==m["status"] and row["apiLimitations"]==m["note"],"API_MAPPING")
        sc=row["sourceCandidates"]
        require(bool(sc) and len(sc)==len(set(sc)) and set(sc)<=source_ids and ("SRC-04" in sc)==bool(m["endpointIds"]),"SOURCE_MAPPING")
        expected_identity={"mythic-items":"index_existing_equipment","market-prices":"item_observedAt_priceType_with_conditions","translations":"category_context_names"}.get(k,"review_identity_before_uuid")
        require(row["recordIdentityRule"]==expected_identity,"IDENTITY")
    require(required==335 and optional==203,"FIELD_TOTALS")
    return dict(datasetTypes=40,requiredFacts=required,optionalFacts=optional,knownRequiredFacts=known,typedReferenceFields=reference_fields,apiCandidateTypes=sum(bool(x["apiCandidateEndpointIds"]) for x in rows),manualOrUnconfirmedTypes=sum(not x["apiCandidateEndpointIds"] for x in rows),realRecords=0,candidateRecordTotal=None,approvedRecordTotal=None,approvedGameVersion=None,registrationAllowed=False,publicationAllowed=False)
if __name__=="__main__":
    print(json.dumps(evaluate(**inputs()),ensure_ascii=False))
