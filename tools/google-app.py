"""Puts the app's registration at Google where the builds look for it: apps/google-app.json.

    python tools/google-app.py [folder]      the folder with the downloaded files, Downloads by default

It reads client_*.json and client_*.plist as they come from console.cloud.google.com and says which
kinds it found, never what is in them. The file it writes holds a secret and stays out of git.
"""
import json
import plistlib
import sys
from pathlib import Path

home = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / "Downloads"
to = Path(__file__).resolve().parent.parent / "apps" / "google-app.json"
app = json.loads(to.read_text("utf8")) if to.exists() else {}
web = False

# The newest file of a kind wins.
for f in sorted([*home.glob("client_*.json"), *home.glob("client_*.plist")], key=lambda f: f.stat().st_mtime):
    try:
        if f.suffix == ".plist":
            is_ = plistlib.loads(f.read_bytes())
            if is_.get("BUNDLE_ID") == "com.appledhd.planner":
                app["ios"] = {"id": is_["CLIENT_ID"]}
            continue
        is_ = json.loads(f.read_text("utf8"))
        if any("appledhd" in u for u in is_.get("web", {}).get("redirect_uris", [])):
            web = True
        desk = is_.get("installed", {})
        # Another app's registration may lie in the same folder.
        if desk.get("client_secret") and "appledhd" in desk.get("project_id", "").lower():
            app["desktop"] = {"id": desk["client_id"], "secret": desk["client_secret"]}
    except (ValueError, KeyError, plistlib.InvalidFileException) as e:
        print(f"{f.name}: could not be read ({type(e).__name__})")

if app:
    to.write_text(json.dumps(app, indent=2), "utf8")
print("windows:", "ready" if "desktop" in app else "missing, download the JSON of the desktop client")
print("iphone and ipad:", "ready" if "ios" in app else "missing, download the plist of the iOS client")
print("android:", "ready, it needs no file of its own" if app else "waits for one of the others")
print("website:", "the file is there. its two values go into Vercel by hand" if web else "missing, download the JSON of the web client")
