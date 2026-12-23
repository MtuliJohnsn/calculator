"""Build an offline asset snapshot without changing any website source."""
import re
import shutil
import sys
from pathlib import Path
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]).resolve()
if ROOT == OUT or OUT in ROOT.parents:
    raise SystemExit("Output must not replace repository")
OUT.mkdir(parents=True, exist_ok=True)
# Only the app's generated directory is written; no website files are changed.
for old in OUT.iterdir():
    if old.is_file():
        old.unlink()

CSP = """<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'">"""
for source in sorted(ROOT.glob("*.html")):
    html = source.read_text(encoding="utf-8")
    # Remove executable inline/ad scripts, external scripts and all ad/PWA metadata.
    html = re.sub(r'<script\b([^>]*)>[\s\S]*?</script>', lambda m: m.group(0) if re.fullmatch(r'\s+src="(?:app|features|calculators)\.js(?:\?[^"]*)?"\s+defer\s*', m.group(1)) else "", html, flags=re.I)
    html = re.sub(r'<meta\b[^>]*name="(?:google-adsense-account|monetag)"[^>]*>', '', html, flags=re.I)
    html = re.sub(r'<link\b[^>]*rel="manifest"[^>]*>', '', html, flags=re.I)
    html = html.replace("<head>", "<head>\n" + CSP + '\n<script src="android-compat.js" defer></script>', 1).replace("</head>", '<link rel="stylesheet" href="android-app.css">\n<script src="android-app.js" defer></script>\n</head>', 1)
    html = re.sub(r'\s+target="_blank"', '', html)
    if source.name == "privacy.html":
        html = re.sub(r'<main\b[^>]*>[\s\S]*?</main>', '''<main id="main" class="container"><article class="card guide"><h1>App privacy</h1><p>HABARI Calculators runs offline. The app has no Internet permission, advertising, analytics, account sign-in or tracking SDK.</p><h2>Stored on your device</h2><p>Favorites, preferences, recent calculator links and results you choose to save are stored locally. Clear saved results within the app, or clear all app data in Android Settings.</p><h2>Sharing and exports</h2><p>If you choose to share an estimate or open a website link, Android sends the selected content or opens the link in another app. Those apps have their own privacy terms. Image export saves to a location you select.</p><h2>Contact</h2><p><a href="mailto:support@habari.uk">support@habari.uk</a></p><p><a href="https://calculator.habari.uk/privacy.html">Website privacy policy</a></p></article></main>''', html, count=1)
    (OUT/source.name).write_text(html, encoding="utf-8")

for name in ["style.css","calculators.js","app.js","features.js","favicon.svg","favicon.ico","favicon.png","apple-touch-icon.png","pwa-192.png","pwa-512.png"]:
    shutil.copyfile(ROOT/name, OUT/name)

# Android 11 system WebViews may predate Element.replaceChildren (Chrome 86).
# Load a small local compatibility shim before the original deferred scripts.
(OUT/"android-compat.js").write_text("""
(function(){
  if (!Element.prototype.replaceChildren) {
    Object.defineProperty(Element.prototype, 'replaceChildren', {
      configurable:true, writable:true,
      value:function(){
        while(this.firstChild)this.removeChild(this.firstChild);
        this.append.apply(this,arguments);
      }
    });
  }
})();
""")
features = (OUT/"features.js").read_text()
features = features.replace('if(!matchMedia("(display-mode: standalone)").matches&&!navigator.standalone){','if(false){')
features = re.sub(r'if\("serviceWorker" in navigator\)navigator\.serviceWorker\.register\([^;]+;', '', features)
features = features.replace('if(navigator.share){','if(window.HabariAndroid){HabariAndroid.share(shareText());report("Share menu opened.");}\n      else if(navigator.share){')
features = features.replace('canvas.toBlob(blob=>{', 'if(window.HabariAndroid){HabariAndroid.saveImage(canvas.toDataURL("image/png"));report("Choose where to save your result.");return;}\n    canvas.toBlob(blob=>{')
# Direct Android sharing avoids third-party embedded social links.
features = features.replace('actions.append(share,download,save,platforms,actionStatus);', 'actions.append(share,download,save,actionStatus);')
(OUT/"features.js").write_text(features)
app = (OUT/"app.js").read_text().replace('await navigator.clipboard.writeText(content);','if(window.HabariAndroid)HabariAndroid.copy(content);else await navigator.clipboard.writeText(content);')
(OUT/"app.js").write_text(app)
(OUT/"android-app.css").write_text("""
.nav-wrap .brand,.nav-wrap .main-nav,.nav-wrap .header-contact{display:none}
.nav-wrap{justify-content:flex-end;min-height:0;padding-block:5px}
.header-actions{margin-inline-start:auto}
.install-box{display:none!important}
#favorite-list{display:grid;gap:12px}
#favorite-list .card{display:flex;align-items:center;justify-content:space-between;gap:12px}
#favorite-list a{flex:1;font-weight:600}
""")
(OUT/"android-app.js").write_text("""
document.addEventListener('DOMContentLoaded',()=>{
  const list=document.getElementById('favorite-list');if(!list)return;
  const known=new Set(JSON.parse(document.getElementById('known-pages').textContent));
  const read=()=>{try{const x=JSON.parse(localStorage.getItem('habari.favorites')||'[]');return Array.isArray(x)?x.filter(y=>y&&known.has(y.path)&&typeof y.title==='string'):[];}catch{return [];}};
  const render=()=>{
    list.replaceChildren();
    const fav=read();
    if(!fav.length){const p=document.createElement('p');p.textContent='No favorites yet. Tap the star next to any calculator.';list.append(p);return;}
    for(const item of fav){
      const row=document.createElement('div');row.className='card';
      const a=document.createElement('a');a.href=item.path;a.textContent=item.title;
      const b=document.createElement('button');b.className='secondary-action';b.textContent='Remove';b.setAttribute('aria-label','Remove '+item.title);
      b.onclick=()=>{try{localStorage.setItem('habari.favorites',JSON.stringify(read().filter(x=>x.path!==item.path)));render();}catch{b.textContent='Could not remove';}};
      row.append(a,b);list.append(row);
    }
  };render();
});
""")
import json
index=(OUT/"index.html").read_text()
links = re.findall(r'<a class="tool-card" href="([^"]+)"', index)
assert len(links)==34, f"Expected 34 calculators, found {len(links)}"
assert all((OUT/link).is_file() for link in links), "Missing calculator page"
# Put the data in an inert element rather than an inline executable script.
(OUT/"favorites.html").write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">{CSP}<script src="android-compat.js" defer></script><title>Favorites | HABARI</title><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="android-app.css"><script src="features.js" defer></script><script src="android-app.js" defer></script></head><body><main class="container"><h1>Favorites</h1><p>Quick access to the calculators you use most.</p><div id="known-pages" hidden>{json.dumps(["/"+x for x in links])}</div><div id="favorite-list"></div><p><a href="index.html">Explore all calculators</a></p></main></body></html>''')
for html in OUT.glob("*.html"):
    txt=html.read_text()
    assert "nap5k.com" not in txt and "google-adsense-account" not in txt and "monetag" not in txt, html.name
print(f"Bundled {len(links)} calculators and {len(list(OUT.iterdir()))} offline assets.")
