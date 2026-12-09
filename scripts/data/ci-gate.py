"""F-05 read-only release checks. No network, approval or deploy."""
import argparse,json,re,sys
from pathlib import Path
MARKERS=('Synthetic weapon','Synthetic D04 Quest','E2E_SECRET_SPOILER_TOKEN','D04SECRETSTEPXYZ','D05SYNTH','D06SYNTH','D06SECRETXYZ','D06PUBLICCONTROLXYZ','D07SYNTH','D08SYNTH','D08SECRETXYZ','D08SECRETMARKERXYZ','D09SYNTH','D09SECRETXYZ','D09TAGFIX','E01SYNTH','api-endpoints.json','E02SYNTH','E02_PRIVATE_TOKEN','ingestion-policy.md','ingest-candidates.py','E03SYNTH','E03_PRIVATE_TOKEN','update-impact.mjs','update-impact-policy.md','F03SYNTH','F03_PRIVATE_TOKEN','quality-audit.mjs','quality-articles.py','quality-policy.md','E04SYNTH','article-drafts.mjs','article-draft-policy.md','E05SYNTH','database-update-candidates.mjs','database-update-policy.md','reference-audit.py','reference-audit-policy.md','E06SYNTH','version-candidates.mjs','version-candidate-policy.md','F05SYNTH','ci-gate.py','ci-gate-policy.md','security-audit.py','security-audit-policy.md','F06SYNTH','backup.py','backup-policy.md','F07SYNTH','f08_accessibility.py','accessibility-policy.md','F08SYNTH','G01SYNTH','g01_integration.py','integration-policy.md','g03-ver.0.140.0.json','p01-tasks.json','baseline-separation.md','phase-transition.py','current-phase-review.py','source-policy.json','source-policy.md','source-policy.py','game-version-policy.json','game-version-policy.md','game-version-policy.py','db-registration-scope.json','db-registration-scope.md','db-registration-scope.py','article-scope.json','article-scope.md','article-scope.py','test_article_scope.py','production-order.json','production-order.md','production-order.py','test_production_order.py','production-tasks.json','production-progress.md','production-progress.py','test_production_progress.py','p01_07_dashboard.py','production.html','production.js','preparation-final-review.json','preparation-final-review.md','preparation-final-review.py','test_preparation_final_review.py','monitoring-preview.json','monitoring-preview.py','test_monitoring_preview.py','monitoring-preview.md','pre-release-implementation-plan.json','E07SYNTH_PRIVATE')
def require(ok,code):
    if not ok:raise ValueError(code)
def scan(site):
    require(site.is_dir() and not site.is_symlink() and (site/'index.html').is_file(),'SITE_MISSING')
    count=0
    for p in site.rglob('*'):
        require(not p.is_symlink(),'SITE_SYMLINK')
        rel=p.relative_to(site).as_posix()
        require(not re.search(r'(^|/)(e2e-fixture|d04-test|d06-[^/]+)(/|$)',rel),'FIXTURE_PATH')
        require(not any(x in rel for x in MARKERS),'PRIVATE_PATH')
        if p.is_file() and p.suffix.lower() in ('.html','.json','.js','.css','.svg','.txt','.xml','.md'):
            require(p.stat().st_size<=32*1024*1024,'FILE_LIMIT')
            require(not any(x in p.read_text(encoding='utf-8') for x in MARKERS),'FIXTURE_OR_PRIVATE_CONTENT')
            count+=1
    return count
def evaluate(q,r,v):
    require(isinstance(q,dict) and q.get('publicationAllowed') is False and q.get('writeAllowed') is False and q.get('automatedInspectionCompleted') is True,'QUALITY_REPORT')
    totals=q.get('totals',{});counts=q.get('counts',{})
    require(all(type(totals.get(k)) is int and totals[k]>=0 for k in ('error','warning','unconfirmed','hold')),'QUALITY_TOTALS')
    require(totals['error']==totals['warning']==totals['hold']==0 and counts.get('datasetTypes')==40 and counts.get('publicationChanges')==0,'QUALITY_BLOCK')
    require(isinstance(r,dict) and r.get('externalFetched') is False and r.get('writeAllowed') is False and r.get('publicationAllowed') is False and type(r.get('pages')) is int and r['pages']>0 and r.get('issues')==[],'REFERENCE_BLOCK')
    require(isinstance(v,dict) and re.fullmatch(r'ver\.\d+\.\d+\.\d+',v.get('version','')) and type(v.get('historyEntries')) is int and v['historyEntries']>=5 and v.get('historicalGaps')==[] and v.get('writeAllowed') is False and v.get('publicationAllowed') is False,'VERSION_BLOCK')
    return dict(version=v['version'],unconfirmed=totals['unconfirmed'],referencePages=r['pages'],referenceIssues=0,qualityErrors=0,qualityWarnings=0,publicationChanges=0,publicationApproval=False)
def main():
    p=argparse.ArgumentParser();p.add_argument('--site',type=Path,required=True);p.add_argument('--quality',type=Path);p.add_argument('--references',type=Path);p.add_argument('--version',type=Path);a=p.parse_args()
    try:
        report=dict(scannedFiles=scan(a.site),publicationApproval=False)
        if any((a.quality,a.references,a.version)):
            require(all((a.quality,a.references,a.version)),'REPORT_SET')
            report.update(evaluate(*(json.loads(x.read_text(encoding='utf-8')) for x in (a.quality,a.references,a.version))))
        print(json.dumps(dict(status='pass',**report),ensure_ascii=False))
    except Exception as e:
        code=str(e) if re.fullmatch(r'[A-Z][A-Z_]{0,80}',str(e)) else 'GATE_FAILED'
        print(json.dumps(dict(status='blocked',code=code,publicationApproval=False)));sys.exit(1)
if __name__=='__main__':main()
