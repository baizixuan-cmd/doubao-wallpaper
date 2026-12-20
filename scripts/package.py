"""Build the source ZIP from a fixed list. No user media or local settings."""
from hashlib import sha256
from pathlib import Path
import sys
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
FILES = (
    ".gitattributes", ".gitignore", ".github/workflows/checks.yml",
    ".github/ISSUE_TEMPLATE/bug.md", "CONTRIBUTING.md", "LICENSE",
    "README.md", "RELEASE.md", "library.mjs", "main.mjs", "panel.js",
    "windows/Wallpaper.cs", "scripts/windows.py", "test.mjs", "tests/library.test.mjs", "scripts/package.py", "启动豆包主题.cmd",
)


def build():
    output = ROOT / "dist" / "doubao-wallpaper-v0.2.0.zip"
    output.parent.mkdir(exist_ok=True)
    with ZipFile(output, "w") as archive:
        for name in FILES:
            data = (ROOT / name).read_bytes().replace(b"\r\n", b"\n")
            if name.endswith(".cmd"):
                if b'"%NODE%" main.mjs' not in data or b"pause" not in data:
                    raise ValueError("Incomplete launcher")
                data = data.replace(b"\n", b"\r\n")
            entry = ZipInfo("doubao-wallpaper/" + name)
            entry.compress_type = ZIP_DEFLATED
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data)
    with ZipFile(output) as archive:
        if archive.testzip() or len(archive.namelist()) != len(FILES):
            raise ValueError("Archive check failed")
    digest = sha256(output.read_bytes()).hexdigest()
    output.with_suffix(".zip.sha256").write_text(
        f"{digest}  {output.name}\n", encoding="ascii"
    )
    print(output.name, digest)


if __name__ == "__main__":
    if "--release" in sys.argv:
        subprocess.run([sys.executable, ROOT / "scripts/windows.py"], check=True)
    build()
    if "--release" in sys.argv:
        for name in ("DoubaoWallpaper-Setup-0.2.0-x64.exe", "doubao-wallpaper-v0.2.0.zip"):
            path = ROOT / "dist" / name
            expected = path.with_name(name + ".sha256").read_text().split()
            if expected != [sha256(path.read_bytes()).hexdigest(), name]:
                raise ValueError(f"Checksum mismatch: {name}")
        print("PASS both release checksums")
