"""Build the Windows x64 installer with .NET Framework and verified Node binaries."""
import hashlib
import os
from pathlib import Path
import subprocess
from urllib.request import urlopen
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
out = root / "dist"
out.mkdir(exist_ok=True)
csc = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
version = "v24.21.0"


def fetch(name, url, digest):
    path = out / name
    if not path.exists():
        with urlopen(url, timeout=90) as response:
            path.write_bytes(response.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Incorrect checksum for {name}")
    return path


node = fetch("node.exe", f"https://nodejs.org/dist/{version}/win-x64/node.exe",
             "ba4e6d110e8c1592a1ecd390f6b05f3da124b13871a5be62b341a07a853c6c32")
license_file = fetch("NODE-LICENSE.txt", f"https://raw.githubusercontent.com/nodejs/node/{version}/LICENSE",
                     "5888dbb9a1d2b18f2c3e6c5f6af1b39de658372b402a0577b002777f14c62ace")


def compile_app(name, *options):
    subprocess.run([csc, "/nologo", "/target:winexe", "/platform:x64", "/optimize+",
                    "/r:System.IO.Compression.dll", "/r:System.IO.Compression.FileSystem.dll",
                    "/r:Microsoft.CSharp.dll", "/r:System.Windows.Forms.dll",
                    "/out:" + name, *options, root / "windows/Wallpaper.cs"], cwd=out, check=True)


compile_app("Wallpaper.exe")
with ZipFile(out / "payload.zip", "w", ZIP_DEFLATED) as payload:
    for file in [node, license_file, out / "Wallpaper.exe", root / "LICENSE",
                 root / "panel.js", root / "main.mjs", root / "library.mjs"]:
        payload.write(file, file.name)

setup = out / "DoubaoWallpaper-Setup-0.2.0-x64.exe"
compile_app(setup.name, "/define:INSTALLER", "/resource:payload.zip,payload.zip")
subprocess.run([setup, "--verify-package"], timeout=60, check=True)
digest = hashlib.sha256(setup.read_bytes()).hexdigest()
setup.with_suffix(".exe.sha256").write_text(f"{digest}  {setup.name}\n", encoding="ascii")
print("PASS setup and restore", digest)
