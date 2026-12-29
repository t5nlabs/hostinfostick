"""Makes the browser installer: a folder of static files that a website can serve.
Needs only Python. Example:
  python tools/make-installer.py --build build --tools package.tgz --out site
  --build  the output folder of arduino-cli (compile with --build-path to get boot_app0.bin)
  --tools  the npm package esp-web-tools as a .tgz file. "npm pack esp-web-tools@10.5.2" gets it
The four parts do not include the saved settings, so an update keeps them."""
import argparse, hashlib, json, re, tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS_SHA256 = "35681b4f1910a95f51a592ad9701f059ff60d2902ad94df9e1ad7ee59ab6b7ca"   # esp-web-tools 10.5.2
PARTS = [("bootloader.bin", "hostinfostick.ino.bootloader.bin", 0x0), ("partitions.bin", "hostinfostick.ino.partitions.bin", 0x8000),
         ("boot_app0.bin", "boot_app0.bin", 0xE000), ("app.bin", "hostinfostick.ino.bin", 0x10000)]
SETTINGS = (0x9000, 0xE000)     # the "nvs" partition

a = argparse.ArgumentParser()
for n in ("build", "tools", "out"):
    a.add_argument("--" + n, required=True, type=Path)
a = a.parse_args()
ino = (ROOT / "firmware/hostinfostick/hostinfostick.ino").read_text(encoding="utf-8")
one = lambda pattern: re.search(pattern, ino).group(1)
drive = one(r'Open the drive (\w+)"')
version, name = one(r'#define FW_VERSION "([^"]+)"'), re.search(r'#define PRODUCT_NAME "([^"]+)"', (ROOT / "firmware/hostinfostick/layout.h").read_text(encoding="utf-8")).group(1)

if a.out.exists() and any(a.out.iterdir()):
    raise SystemExit(f"{a.out} is not empty")
fw = a.out / "firmware" / version
fw.mkdir(parents=True)

merged = (a.build / "hostinfostick.ino.merged.bin").read_bytes()
sums, parts = [], []
for new, old, at in PARTS:
    b = (a.build / old).read_bytes()
    # The merged image is the reference: each part must be the same at its address.
    if merged[at:at + len(b)] != b:
        raise SystemExit(f"{old} is not equal to the merged image at {at:#x}")
    if at < SETTINGS[1] and at + len(b) > SETTINGS[0]:
        raise SystemExit(f"{old} would overwrite the settings")
    if at == 0x10000 and version.encode() not in b:
        raise SystemExit(f"the compiled program does not contain version {version}")
    (fw / new).write_bytes(b)
    sums.append(f"{hashlib.sha256(b).hexdigest()}  {new}")
    parts.append({"path": f"firmware/{version}/{new}", "offset": at})
(fw / "SHA256SUMS.txt").write_text("\n".join(sums) + "\n", newline="\n")

t = a.tools.read_bytes()
if hashlib.sha256(t).hexdigest() != TOOLS_SHA256:
    raise SystemExit("esp-web-tools is not the expected version")
(a.out / "esp-web-tools").mkdir()
with tarfile.open(a.tools) as tar:
    for m in tar.getmembers():
        p = Path(m.name)
        if m.isfile() and (p.parent.as_posix() == "package/dist/web" or m.name == "package/LICENSE"):
            (a.out / "esp-web-tools" / p.name).write_bytes(tar.extractfile(m).read())

manifest = {"name": name, "version": version, "new_install_prompt_erase": True, "new_install_improv_wait_time": 0,
            "builds": [{"chipFamily": "ESP32-S3", "parts": parts}]}
(a.out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", newline="\n")
page = (ROOT / "installer/index.html").read_text(encoding="utf-8")
for k, v in {"NAME": name, "VERSION": version, "DRIVE": drive}.items():
    page = page.replace("{{" + k + "}}", v)
(a.out / "index.html").write_text(page, encoding="utf-8", newline="\n")
for f in ("installer.css", "connect.js"):
    (a.out / f).write_bytes((ROOT / "installer" / f).read_bytes())
(a.out / "brand").mkdir()
for f in sorted((ROOT / "installer/brand").iterdir()):
    (a.out / "brand" / f.name).write_bytes(f.read_bytes())
for new, old in (("LICENSE.txt", "LICENSE"), ("NAME-AND-LOGO.txt", "NAME-AND-LOGO.md"), ("THIRD-PARTY-NOTICES.txt", "THIRD-PARTY-NOTICES.txt")):
    (a.out / new).write_bytes((ROOT / old).read_bytes())
print(f"{name} {version}: {sum(f.stat().st_size for f in a.out.rglob('*') if f.is_file())} bytes in {a.out}")
