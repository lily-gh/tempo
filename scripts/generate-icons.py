"""Rasterize the app's simple metronome mark for home-screen icons."""
from pathlib import Path
import re
from PIL import Image, ImageDraw

project = Path(__file__).resolve().parents[1]
palette = (project / 'src' / 'accent.css').read_text()
accent = re.search(r'--accent:\s*(#[0-9a-fA-F]{6})\s*;', palette).group(1)
favicon = project / 'public' / 'favicon.svg'
favicon.write_text(re.sub(r'(stroke|fill)="(?!#f6f3eb)#[0-9a-fA-F]{6}"',
                          lambda match: f'{match.group(1)}="{accent}"',
                          favicon.read_text()))
root = project / 'public' / 'icons'
root.mkdir(exist_ok=True)
for name, size, maskable in [('icon-192', 192, False), ('icon-512', 512, False), ('maskable-512', 512, True), ('apple-touch-icon', 180, False)]:
    scale = 4
    img = Image.new('RGB', (size * scale, size * scale), '#f6f3eb')
    d = ImageDraw.Draw(img)
    unit = size * scale / 64
    def line(points, width=3):
        coords = [(round(x * unit), round(y * unit)) for x, y in points]
        d.line(coords, fill=accent, width=round(width * unit), joint='curve')
        r = width * unit / 2
        for x, y in [coords[0], coords[-1]]:
            d.ellipse((x-r, y-r, x+r, y+r), fill=accent)
    line([(19, 47), (45, 47), (34, 17), (29, 17), (19, 47)])
    line([(28, 38), (43, 22)])
    line([(25, 30), (34, 30)], 2)
    d.ellipse((36*unit, 24*unit, 42*unit, 30*unit), fill=accent)
    img.resize((size, size), Image.Resampling.LANCZOS).save(root / (name + '.png'))
