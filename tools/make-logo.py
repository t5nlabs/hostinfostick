"""Makes firmware/hostinfostick/logo.h, the picture of the boot splash, from a PNG file with a transparent background.
Use: python tools/make-logo.py <stacked-on-dark.png>   (needs Pillow)
To use a different logo, run it with a different file. The colours come from COLOURS below."""
import sys
from pathlib import Path
from PIL import Image
BACK = (0x05, 0x0B, 0x17)                                                    # Midnight
COLOURS = [(0x00, 0xE4, 0xFF), (0xF4, 0xF9, 0xFE), (0xBC, 0xD2, 0xE7)]       # the colours of the logo
PALETTE = [BACK] + [tuple(round(b + (c - b) * i / 5) for b, c in zip(BACK, col)) for col in COLOURS for i in range(1, 6)]
src = Image.open(sys.argv[1]).convert("RGBA")
flat = Image.new("RGB", src.size, BACK); flat.paste(src, mask=src.getchannel("A"))
near = {}
def index(p):
    if p not in near: near[p] = min(range(16), key=lambda i: sum((a - b) ** 2 for a, b in zip(p, PALETTE[i])))
    return near[p]
out = ["// The T5N Labs logo for the boot splash. Made by tools/make-logo.py. Do not change this file by hand.",
       "// The logo identifies T5N Labs. The licence of the code does not include it: see NAME-AND-LOGO.md.",
       "// If you publish a changed version, use your own logo: see tools/make-logo.py.",
       "#pragma once", "#include <stdint.h>", "",
       "struct Logo { int w, h; const uint8_t *data; };   // 4 bits for each pixel, each row starts on a new byte",
       "static const uint16_t LOGO_COLOURS[16] = {" + ", ".join(f"0x{(r >> 3) << 11 | (g >> 2) << 5 | b >> 3:04X}" for r, g, b in PALETTE) + "};"]
# A maximum of 84% of the width and 76% of the height of the screen, with the original proportions.
for name, W, H in (("WIDE", 320, 172), ("TALL", 172, 320)):
    k = min(int(W * .84) / src.width, int(H * .76) / src.height)
    w, h = int(src.width * k), int(src.height * k)
    im = flat.resize((w, h), Image.LANCZOS); px = im.load(); data = bytearray()
    for y in range(h):
        row = [index(px[x, y]) for x in range(w)] + [0] * (w % 2)
        data += bytes(row[i] << 4 | row[i + 1] for i in range(0, len(row), 2))
    out.append(f"static const uint8_t LOGO_{name}_DATA[] = {{")
    out += ["  " + ",".join(map(str, data[i:i + 40])) + "," for i in range(0, len(data), 40)]
    out += ["};", f"static const Logo LOGO_{name} = {{{w}, {h}, LOGO_{name}_DATA}};"]
    print(name, w, "x", h, len(data), "bytes")
p = Path(__file__).resolve().parent.parent / "firmware" / "hostinfostick" / "logo.h"
p.write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")
