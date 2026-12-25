"""Builds the Windows installer: apps/windows/out/AppleDHD-Setup-<version>.exe

    python apps/windows/pack.py            build everything
    python apps/windows/pack.py --quick    keep the app that was built last, only pack it again

Needs the .NET 10 SDK and the C++ build tools of Visual Studio. The first build fetches Microsoft's Windows App SDK from nuget.org.
"""
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
APP, PACK = OUT / "release", OUT / "pack"
DOTNET = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "dotnet" / "dotnet.exe"
VS = Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)")) / "Microsoft Visual Studio" / "Installer"


def dotnet(folder, out):
    env = {**os.environ, "DOTNET_CLI_TELEMETRY_OPTOUT": "1", "DOTNET_NOLOGO": "1", "PATH": f"{DOTNET.parent};{VS};{os.environ['PATH']}"}
    r = subprocess.run([str(DOTNET), "publish", "-c", "Release", "-o", str(out), "--nologo", "-v", "q"], cwd=folder, env=env, capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stdout[-3000:] + r.stderr[-1000:])


def main():
    version = (HERE / "VERSION").read_text().strip()
    if not (HERE.parent / "google-app.json").exists():
        print("apps/google-app.json is missing: people cannot sign in and share a planner in this build. See tools/google-app.py")
    jobs = [(HERE / "Setup", OUT / "setup")]
    if "--quick" not in sys.argv or not APP.exists():
        shutil.rmtree(APP, ignore_errors=True)
        jobs.append((HERE / "AppleDHD", APP))
    with ThreadPoolExecutor() as pool:
        list(pool.map(lambda j: dotnet(*j), jobs))
    shutil.rmtree(PACK, ignore_errors=True)
    shutil.copytree(APP, PACK, ignore=shutil.ignore_patterns("*.winmd", "*.pdb", "*.xml", "createdump.exe"))
    for f in PACK.rglob("*"):
        if f.name.startswith("planner") or f.suffix in (".log", ".jks", ".keystore"):
            sys.exit(f"this does not belong in the installer: {f}")
    final = OUT / f"AppleDHD-Setup-{version}.exe"
    for wait in (3, 10, 0):                     # a virus scanner may still be reading the last one
        r = subprocess.run([str(OUT / "setup" / "Setup.exe"), "--pack", str(PACK), str(final), version])
        if not r.returncode or not wait:
            break
        time.sleep(wait)
    if r.returncode or not final.exists():
        sys.exit("packing failed")
    size = sum(f.stat().st_size for f in PACK.rglob("*") if f.is_file())
    print(f"{final.name}: {final.stat().st_size / 1e6:.1f} MB, {size / 1e6:.0f} MB once installed")


if __name__ == "__main__":
    main()
