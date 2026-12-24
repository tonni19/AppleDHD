"""Makes the pictures, letters and icons the native apps carry, out of what the web app already has.

    npm run build && python apps/assets.py      needs Pillow, fonttools and brotli

  drawings   public/*.png, smaller, each with a silhouette for its hard shadow
  the cafe   the foot of public/artwork/home_bg.png
  letters    the web build's own font files (all under the SIL Open Font License), one file for each weight
  icons      the paths in src/components/icons/Icon.tsx, spelled the way every platform can read them
"""
import io
import re
import struct
import sys
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
WIN = ROOT / "apps" / "windows" / "AppleDHD"
DRAWINGS = ("logo", "calendar", "today", "upcoming", "goals", "cycle", "budget", "notes", "settings", "search")
WALL = (0xF9, 0xAB, 0x8A)


def drawing(name, size):
    im = Image.open(ROOT / "public" / f"{name}.png").convert("RGBA")
    return im.resize((size, size), Image.LANCZOS)


def silhouette(im):
    out = Image.new("RGBA", im.size, (80, 26, 18, 0))
    out.putalpha(im.getchannel("A"))
    return out


def artwork():
    im = Image.open(ROOT / "public" / "artwork" / "home_bg.png").convert("RGBA")
    wall = Image.new("RGBA", im.size, WALL + (255,))
    return Image.alpha_composite(wall, im).convert("RGB")


def small(im, colours=256):
    """Flat drawings need few colours, and a tenth of the room."""
    return im.quantize(colours, method=Image.Quantize.FASTOCTREE if im.mode == "RGBA" else Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def icon(to):
    """One .ico with every size Windows asks for, the large ones as they are and none of them blurred from another."""
    sizes = (16, 20, 24, 32, 40, 48, 64, 128, 256)
    pics = []
    for s in sizes:
        b = io.BytesIO()
        drawing("logo", s).save(b, "PNG")
        pics.append(b.getvalue())
    at, head = 6 + 16 * len(sizes), struct.pack("<HHH", 0, 1, len(sizes))
    for s, p in zip(sizes, pics):
        head += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(p), at)
        at += len(p)
    to.write_bytes(head + b"".join(pics))


def fonts(to):
    parts = {}
    for f in sorted((ROOT / "out" / "_next" / "static" / "media").glob("*.woff2")):
        t = TTFont(f)
        cmap = t.getBestCmap()
        name = t["name"].getDebugName(1).replace(" ExtraLight", "").replace(" Light", "")
        if 0x61 in cmap:
            parts.setdefault(name, [None, None])[0] = f                     # plain latin
        elif 0x101 in cmap and 0x142 in cmap:
            parts.setdefault(name, [None, None])[1] = f                     # the letters with marks, and the currency signs
    for name, weights in (("Fredoka", (600, 700)), ("Nunito", (700, 800)), ("Patrick Hand", (400,))):
        for w in weights:
            files = []
            for i, f in enumerate(x for x in parts[name] if x):
                t = TTFont(f)
                if "fvar" in t:
                    t = instancer.instantiateVariableFont(t, {"wght": w})
                for tag in ("STAT", "avar", "HVAR", "MVAR", "GDEF", "GSUB", "GPOS") if i else ("STAT",):
                    if tag in t:
                        del t[tag]
                if i:
                    have = set(TTFont(parts[name][0]).getBestCmap())
                    cut = subset.Subsetter(subset.Options(notdef_outline=True, layout_features=[]))
                    cut.populate(unicodes=set(t.getBestCmap()) - have)
                    cut.subset(t)
                t.flavor = None
                tmp = to / f"~{i}.ttf"
                t.save(tmp)
                files.append(str(tmp))
            merged = Merger().merge(files) if len(files) > 1 else TTFont(files[0])
            style = {400: "Regular", 600: "SemiBold", 700: "Bold", 800: "ExtraBold"}[w]
            merged["OS/2"].usWeightClass = 400
            merged["OS/2"].fsSelection = 0x40
            merged["head"].macStyle = 0
            n = merged["name"]
            n.names = [r for r in n.names if r.nameID in (0, 7, 8, 9, 11, 13, 14)]
            family = {"Fredoka Bold": "Dhd Show", "Fredoka SemiBold": "Dhd Soft", "Nunito Bold": "Dhd Text", "Nunito ExtraBold": "Dhd Strong", "Patrick Hand Regular": "Dhd Hand"}.get(f"{name} {style}", name)          # each weight is a family of its own, and none has a weight in its name: Windows' text fields drop a font whose name says bold
            for i, v in ((1, family), (2, "Regular"), (3, f"{family} appledhd"), (4, family), (6, family.replace(" ", "")), (13, "Licensed under the SIL Open Font License, Version 1.1"), (14, "https://openfontlicense.org")):
                n.setName(v, i, 3, 1, 0x409)
            merged.save(to / f"{name.replace(' ', '')}-{style}.ttf")
            for f in files:
                Path(f).unlink()


# ---------------------------------------------------------------- icons
NUMBER = re.compile(r"[+-]?(?:\d+\.?\d*|\.\d+)")
TAKES = {"m": 2, "l": 2, "h": 1, "v": 1, "c": 6, "s": 4, "q": 4, "t": 2, "a": 7, "z": 0}


def spell(d):
    """Every letter and number on its own, with a space between: SVG allows them run together, other readers do not."""
    out, i, cmd = [], 0, ""
    while i < len(d):
        ch = d[i]
        if ch in " ,\n\t":
            i += 1
        elif ch.isalpha():
            cmd = ch
            out.append(ch)
            i += 1
            n = 0
        elif cmd.lower() == "a" and n % 7 in (3, 4):
            out.append(ch)
            i += 1
            n += 1
        else:
            m = NUMBER.match(d, i)
            x = float(m.group())
            out.append(f"{x:g}" if x else "0")
            i = m.end()
            n += 1
    return " ".join(out)


def num(x):
    return f"{x:g}"


def icons():
    s = (ROOT / "src" / "components" / "icons" / "Icon.tsx").read_text(encoding="utf-8")
    body = s[s.index("function glyph"):s.index("default:")]
    found = {}
    for names, block in re.findall(r"((?:\s*case '\w+':)+)\s*return (.*?);\n(?=\s*case|\s*$)", body, re.S):
        shapes = []
        for tag, attrs in re.findall(r"<(path|rect|circle|ellipse)\b(.*?)/>", block, re.S):
            a = dict(re.findall(r'(\w+)="([^"]*)"', attrs))
            g = {k: float(v) for k, v in a.items() if re.fullmatch(r"[\d.]+", v)}
            if tag == "path":
                d = spell(a["d"])
            elif tag == "rect":
                x, y, w, h, r = g["x"], g["y"], g["width"], g["height"], g.get("rx", 0)
                d = spell(f"M{x + r} {y}h{w - 2 * r:.4g}a{r} {r} 0 0 1 {r} {r}v{h - 2 * r:.4g}a{r} {r} 0 0 1 {-r} {r}h{-(w - 2 * r):.4g}a{r} {r} 0 0 1 {-r} {-r}v{-(h - 2 * r):.4g}a{r} {r} 0 0 1 {r} {-r}z")
            else:
                rx, ry = (g["r"], g["r"]) if tag == "circle" else (g["rx"], g["ry"])
                d = spell(f"M{g['cx'] - rx:.4g} {g['cy']}a{rx} {ry} 0 1 0 {2 * rx:.4g} 0a{rx} {ry} 0 1 0 {-2 * rx:.4g} 0z")
            if "fill={accent}" in attrs:            # the tinted copy under the line; the native apps draw the line only
                continue
            shapes.append(("fill " if 'fill="currentColor"' in attrs else "") + d)
        for n in re.findall(r"case '(\w+)'", names):
            found[n] = shapes
    return found


def windows():
    a = WIN / "Assets"
    a.mkdir(parents=True, exist_ok=True)
    for n in DRAWINGS:
        im = drawing(n, 224 if n == "logo" else 176)
        (im if n == "logo" else small(im)).save(a / f"{n}.png", optimize=True)     # the painted apple needs all its colours
        small(silhouette(im), 32).save(a / f"{n}-shadow.png", optimize=True)
    full = artwork()
    w, h = full.size
    small(full.crop((0, h - 740, w, h))).save(a / "cafe.png", optimize=True)
    icon(a / "appledhd.ico")
    drawing("logo", 256).save(a / "appledhd.png", optimize=True)
    fonts(a)
    rows = "\n".join(f'        ["{k}"] = [{", ".join(chr(34) + d + chr(34) for d in v)}],' for k, v in sorted(icons().items()))
    (WIN / "Icons.cs").write_text(f"""namespace AppleDHD;

/// The house icons, on a 24 by 24 grid. Made by apps/assets.py from src/components/icons/Icon.tsx; change them there.
public static class Icons
{{
    public static readonly Dictionary<string, string[]> Paths = new()
    {{
{rows}
    }};
}}
""", encoding="utf-8")


if __name__ == "__main__":
    if not (ROOT / "out" / "_next").exists():
        sys.exit("run npm run build first: the letters come from the web build")
    windows()
