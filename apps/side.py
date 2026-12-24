"""The picture at the side of the Windows installer: the café and the logo, placed on their wall and floor and otherwise left as they are drawn.

    python apps/side.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
A = HERE / "windows" / "AppleDHD" / "Assets"
W, H = 570, 1122                                    # three times 190 x 374
top, foot, ground, ink = (250, 229, 216), (247, 201, 176), (223, 162, 135), (64, 36, 29)

p = Image.new("RGB", (W, H))
d = ImageDraw.Draw(p)
for y in range(H):
    d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * y / H) for a, b in zip(top, foot)))
floor = H - 96
d.rectangle([0, floor, W, H], fill=ground)
d.line([(0, floor), (W, floor)], fill=ink, width=8)
cafe = Image.open(A / "cafe.png").convert("RGBA")
cafe = cafe.crop(cafe.getbbox())
wide = 540
cafe = cafe.resize((wide, round(cafe.height * wide / cafe.width)), Image.LANCZOS)
p.paste(cafe, ((W - wide) // 2, floor + 26 - cafe.height), cafe)
logo = Image.open(A / "logo.png").convert("RGBA")
logo = logo.crop(logo.getbbox())
k = 290 / max(logo.size)
logo = logo.resize((round(logo.width * k), round(logo.height * k)), Image.LANCZOS)
p.paste(logo, ((W - logo.width) // 2, 92), logo)
f = ImageFont.truetype(str(A / "Fredoka-Bold.ttf"), 84)
d.text((W / 2, 452), "appledhd", font=f, fill=ink, anchor="mm")
out = HERE / "windows" / "Setup"
p.save(out / "side.png", optimize=True)
small = Image.open(A / "logo.png").convert("RGBA").crop(Image.open(A / "logo.png").convert("RGBA").getbbox())
small.thumbnail((144, 144), Image.LANCZOS)
small.save(out / "corner.png", optimize=True)
print((out / "side.png").stat().st_size, (out / "corner.png").stat().st_size)
