"""Makes firmware/hostinfostick/drive.h: a small read-only FAT12 drive with the agents.
Run it after each change in agent/ or drive/. Needs only Python. Option: --img <file> also writes the full image."""
import struct, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEC, TOTAL, FATSZ, ROOTENT = 512, 2048, 6, 64          # 1 MB, one sector for each cluster
DATE, TIME = ((2026 - 1980) << 9) | (12 << 5) | 26, 12 << 11
CRLF = {".cmd", ".ps1", ".txt"}

def load(p):
    b = p.read_bytes().replace(b"\r\n", b"\n")
    b.decode("ascii")                                   # other characters can show wrongly
    return b.replace(b"\n", b"\r\n") if p.suffix in CRLF else b

tree = {p.name: load(p) for p in sorted((ROOT / "drive").iterdir())}
tree["windows"] = {p.name: load(p) for p in sorted((ROOT / "agent/windows").iterdir())}
tree["linux"] = {p.name: load(p) for p in sorted((ROOT / "agent/linux").iterdir())}

fat, data = [0xFF8, 0xFFF], bytearray()

def store(b):
    """Puts bytes in the next free clusters and gives the first cluster."""
    if not b:
        return 0
    first, n = len(fat), (len(b) + SEC - 1) // SEC
    fat.extend([first + i + 1 for i in range(n - 1)] + [0xFFF])
    data.extend(b + bytes(n * SEC - len(b)))
    return first

def short(name, used):
    stem, _, ext = name.rpartition(".") if "." in name else (name, "", "")
    ok = lambda s: "".join(c for c in s.upper() if c.isalnum())
    for i in range(1, 100):
        s = f"{ok(stem)[:8 - len(str(i)) - 1]}~{i}".ljust(8) + ok(ext)[:3].ljust(3)
        if s not in used:
            used.add(s)
            return s.encode()

def entry(s, attr, cl, size):
    return s + struct.pack("<BBBHHHHHHHI", attr, 0, 0, TIME, DATE, DATE, 0, TIME, DATE, cl, size)

def names(name, s):
    ck = 0
    for c in s:
        ck = (((ck & 1) << 7) + (ck >> 1) + c) & 0xFF
    u = [ord(c) for c in name] + [0]
    u += [0xFFFF] * (-len(u) % 13)
    parts = [u[i:i + 13] for i in range(0, len(u), 13)]
    out = b""
    for i in range(len(parts), 0, -1):
        w = struct.pack("<13H", *parts[i - 1])
        out += bytes([i | (0x40 if i == len(parts) else 0)]) + w[:10] + b"\x0f\x00" + bytes([ck]) + w[10:22] + b"\0\0" + w[22:]
    return out

def folder(d, me=None):
    out, used = b"", set()
    for n, v in d.items():
        s = short(n, used)
        if isinstance(v, dict):
            size = SEC * 4
            cl = store(bytes(size))                     # reserve, then fill
            b = entry(b".          ", 0x10, cl, 0) + entry(b"..         ", 0x10, 0, 0) + folder(v)
            assert len(b) <= size
            data[(cl - 2) * SEC:(cl - 2) * SEC + len(b)] = b
            out += names(n, s) + entry(s, 0x11, cl, 0)
        else:
            out += names(n, s) + entry(s, 0x21, store(v), len(v))
    return out

root = entry(b"HOSTINFO   ", 0x08, 0, 0) + folder(tree)
assert len(root) <= ROOTENT * 32
boot = bytearray(SEC)
boot[:62] = b"\xeb\x3c\x90" + b"MSDOS5.0" + struct.pack("<HBHBHHBHHHII", SEC, 1, 1, 2, ROOTENT, TOTAL, 0xF8, FATSZ, 32, 64, 0, 0) \
    + struct.pack("<BBBI", 0x80, 0, 0x29, 0x484B0600) + b"HOSTINFO   " + b"FAT12   "
boot[62:64] = b"\xeb\xfe"                               # not a start disk
boot[510:] = b"\x55\xaa"
f = bytearray(FATSZ * SEC)
for i, v in enumerate(fat):
    o = i * 3 // 2
    if i & 1:
        f[o] |= (v & 15) << 4; f[o + 1] = v >> 4
    else:
        f[o] = v & 255; f[o + 1] |= v >> 8
img = bytes(boot) + bytes(f) * 2 + root.ljust(ROOTENT * 32, b"\0") + bytes(data)
assert len(img) <= TOTAL * SEC and len(fat) < 4085
rows = "\n".join("  " + ",".join(str(b) for b in img[i:i + 32]) + "," for i in range(0, len(img), 32))
(ROOT / "firmware/hostinfostick/drive.h").write_text(
    "// Made by tools/make-drive.py from agent/ and drive/. Do not change this file.\n#pragma once\n#include <stdint.h>\n"
    f"static const uint32_t DRIVE_SECTORS = {TOTAL};\nstatic const uint32_t DRIVE_SIZE = {len(img)};   // the remaining sectors are zero\n"
    f"static const uint8_t DRIVE[] = {{\n{rows}\n}};\n", encoding="ascii", newline="\n")
if "--img" in sys.argv:
    Path(sys.argv[sys.argv.index("--img") + 1]).write_bytes(img.ljust(TOTAL * SEC, b"\0"))
print(f"drive.h: {len(img)} bytes, {len(fat) - 2} clusters")
