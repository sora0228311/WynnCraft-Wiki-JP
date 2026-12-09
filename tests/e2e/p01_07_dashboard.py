"""P-01-07 dashboard E2E using locally fulfilled requests only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
ROOT=Path(__file__).resolve().parents[2]/"management"
def main():
    with sync_playwright() as p:
        for browser_type in (p.chromium,p.firefox,p.webkit):
            with browser_type.launch() as browser:
                page=browser.new_page(viewport={"width":390,"height":844})
                errors=[];page.on("pageerror",lambda e: errors.append(str(e)))
                def serve(route):
                    path=route.request.url.split("://",1)[-1].partition("/")[2]
                    allowed={"dashboard/production.html":"text/html","dashboard/production.js":"text/javascript","dashboard/dashboard.css":"text/css","production-tasks.json":"application/json","p01-tasks.json":"application/json","tasks.json":"application/json"}
                    if path not in allowed: route.abort();return
                    route.fulfill(status=200,content_type=allowed[path],body=(ROOT/path).read_bytes())
                page.route("**/*",serve)
                page.goto("http://127.0.0.1/dashboard/production.html")
                page.locator("#view").wait_for(state="visible")
                assert "未算出" in page.locator("#summary").inner_text()
                assert "140" in page.locator("#counts").inner_text()
                page.select_option("#kind","article-unit")
                assert "140候補" in page.locator("#result").inner_text()
                page.fill("#query","ART-01-01-U01")
                assert "1候補" in page.locator("#result").inner_text()
                assert page.locator("#list details").count()==1
                page.locator("#list summary").click()
                assert "保留理由" in page.locator("#list").inner_text()
                assert not errors,errors
                page.close()
    print(json.dumps({"ok":True,"engines":3,"mode":"local intercepted requests","writeAllowed":False}))
if __name__=="__main__": main()
