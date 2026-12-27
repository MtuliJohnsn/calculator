"""Browser smoke test for the app's exact bundled asset files (not an Android emulator)."""
import mimetypes
import os
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(sys.argv[1])
base="https://appassets.androidplatform.net/"
links=re.findall(r'<a class="tool-card" href="([^"]+)"', (root/"index.html").read_text())
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path=os.environ.get('CHROMIUM_PATH'))
    context=browser.new_context(viewport={"width":390,"height":750})
    external=[]
    def route(r):
        from urllib.parse import urlsplit
        url=urlsplit(r.request.url)
        if url.hostname!="appassets.androidplatform.net":
            external.append(r.request.url);r.abort();return
        name=url.path.lstrip("/") or "index.html"
        f=root/name
        if f.is_file():
            r.fulfill(status=200,content_type=mimetypes.guess_type(f)[0] or "application/octet-stream",body=f.read_bytes())
        else:r.fulfill(status=404,body="")
    context.route("**/*",route)
    context.add_init_script("""delete Element.prototype.replaceChildren; // Exercise Android 11 compatibility fallback.
    window.HabariAndroid={
        copy:text=>window.lastCopied=text,
        share:text=>window.lastShared=text,
        saveImage:data=>window.lastImage=data
    };""")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    for link in links:
        page.goto(base+link)
        assert page.locator("form[data-calculator]").count()==1,link
        page.locator("button.btn-calc").click()
        assert page.locator("#result").is_visible() or page.locator("#error").is_visible(),link
        assert not errors,(link,errors)
    page.goto(base+"currency-converter.html")
    assert page.locator("#from option").count() == 166
    assert page.locator("#to option").count() == 166
    page.locator("#from").select_option("USD")
    page.locator("#to").select_option("UGX")
    page.locator("#amount").fill("100")
    page.locator("#rate").fill("3700")
    page.locator("#fee").fill("0")
    page.locator(".btn-calc").click()
    assert "370,000" in page.locator("[data-key=converted]").inner_text()
    page.goto(base+"salary-calculator.html")
    page.locator("#rate").fill("25")
    page.locator(".btn-calc").click()
    assert page.locator("#result").is_visible()
    page.get_by_role("button",name="Copy results").click()
    assert "Hourly" in page.evaluate("lastCopied")
    page.get_by_role("button",name="Share results").click()
    assert "calculator.habari.uk" in page.evaluate("lastShared")
    page.get_by_role("button",name="Download image").click()
    assert page.evaluate("lastImage.startsWith('data:image/png;base64,')")
    page.get_by_role("button",name="Save result").click()
    page.locator(".page-favorite").click()
    page.goto(base+"favorites.html")
    assert page.locator("#favorite-list a").count()==1
    page.reload()
    assert page.locator("#favorite-list a").count()==1
    page.locator("#favorite-list button").click()
    assert page.locator("#favorite-list").inner_text().startswith("No favorites")
    page.goto(base+"index.html")
    assert page.get_by_text("Saved calculations",exact=True).count()>0
    page.locator("#tool-search").fill("mortgage")
    assert page.locator(".tool-card:visible").count()>0
    page.get_by_role("button",name="Toggle dark mode").click()
    theme=page.locator("html").get_attribute("data-theme")
    page.reload()
    assert page.locator("html").get_attribute("data-theme")==theme
    assert not external,external
    assert not errors,errors
    browser.close()
print(f"Offline smoke test passed for {len(links)} calculator screens, favorites, sharing, export, history, theme and search.")
