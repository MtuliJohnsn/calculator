"""Assemble and validate Google Play submission materials from the successful CI jobs."""
from pathlib import Path
import hashlib, json, re, shutil, sys, zipfile
from PIL import Image
import cairosvg

source=Path(__file__).resolve().parent
build, emulator, out=map(Path,sys.argv[1:])
out.mkdir(parents=True,exist_ok=True)
shots=out/"screenshots";shots.mkdir(exist_ok=True)
def exactly_one(root, pattern):
    items=list(root.rglob(pattern))
    assert len(items)==1,(pattern,items)
    return items[0]
def check_png(p, size=None, mode=None):
    with Image.open(p) as im:
        assert im.format=="PNG",p
        if size: assert im.size==size,(p,im.size)
        if mode: assert im.mode==mode,(p,im.mode)
        im.verify()
    with Image.open(p) as im: im.load()

listing=json.loads((source/"listing.json").read_text())
assert len(listing["appName"])<=30 and len(listing["shortDescription"])<=80 and len(listing["fullDescription"])<=4000
assert listing["packageName"]=="uk.habari.calculator" and listing["versionCode"]==1
for name in ["README.md","listing.json","DISCLOSURES.md","privacy-policy.html","sign-release.ps1"]:
    shutil.copyfile(source/name,out/name)
cairosvg.svg2png(url=str(source/"icon.svg"),write_to=str(out/"app-icon.png"))
cairosvg.svg2png(url=str(source/"feature.svg"),write_to=str(out/"feature-graphic.png"))
# Normalize encoding only (no crop, overlay or changes to screenshot contents).
with Image.open(out/"app-icon.png") as im: im.convert("RGBA").save(out/"app-icon.png")
with Image.open(out/"feature-graphic.png") as im: im.convert("RGB").save(out/"feature-graphic.png")
check_png(out/"app-icon.png",(512,512),"RGBA")
check_png(out/"feature-graphic.png",(1024,500),"RGB")
assert (out/"app-icon.png").stat().st_size<=1024*1024
for i,name in enumerate(["home","salary","fuel","favorites","theme"],1):
    shot=exactly_one(emulator,f"emulator-{name}.png")
    check_png(shot)
    with Image.open(shot) as im:
        w,h=im.size
        assert min(w,h)>=1080 and max(w,h)<=2*min(w,h) and h>w,(shot,w,h)
        dest=shots/f"{i:02}-{name}.png"
        im.convert("RGB").save(dest)
    check_png(dest,mode="RGB")
    assert dest.stat().st_size<8*1024*1024
assert len(list(shots.glob("*.png")))==5
for src,dst in [("app-debug.apk","app-debug.apk"),("app-release.aab","app-release-unsigned.aab")]:
    shutil.copyfile(exactly_one(build,src),out/dst)
with zipfile.ZipFile(out/"app-release-unsigned.aab") as z:
    assert z.testzip() is None
    names=z.namelist()
    assert not any(re.match(r'META-INF/.*\.(RSA|DSA|EC)$',n,re.I) for n in names),"Expected unsigned bundle"
    index=z.read("base/assets/index.html").decode()
    assert len(re.findall(r'<a class="tool-card" href="[^"]+"',index))==34
    assert "HABARI Calculators Android App Privacy Policy" in z.read("base/assets/privacy.html").decode()
    assert not any(n.endswith(".so") for n in names),"Native libraries need additional page-size validation"
    assert "nap5k.com" not in index
with (out/"validation.txt").open("w") as report:
    report.write("Listing character limits: PASS\n512x512 RGBA app icon: PASS\n1024x500 RGB feature graphic: PASS\n5 actual emulator PNG screenshots: PASS\nAAB archive, 34 tool links, app-specific privacy text and unsigned state: PASS\nNo native shared libraries in AAB: PASS\n")
    for name in ["app-debug.apk","app-release-unsigned.aab","app-icon.png","feature-graphic.png"]:
        p=out/name
        report.write(f"SHA256 {name}: {hashlib.sha256(p.read_bytes()).hexdigest()}\n")
print("Store listing, graphics, real emulator screenshots and unsigned AAB validated.")
