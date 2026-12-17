"""Crop the generated game sprites and place them in a sparse panorama strip."""
import json
from pathlib import Path
from PIL import Image

here = Path(__file__).resolve().parent
layout = json.loads((here / 'cloud-layout.json').read_text())
src = Image.open(here / 'cloud-source.png').convert('RGBA')
width, height = src.size
sprites = []
for row in range(2):
    for col in range(2):
        cell = src.crop((col*width//2,row*height//2,(col+1)*width//2,(row+1)*height//2))
        alpha = cell.getchannel('A').point(lambda value: 0 if value < 18 else value)
        cell.putalpha(alpha)
        sprites.append(cell.crop(alpha.getbbox()))
strip = layout['strip']
out = Image.new('RGBA', (layout['textureSize'][0], strip['height']))
for c in layout['clusters']:
    w, h = c['size']
    sprite = sprites[c['sprite']].resize((w,h), Image.Resampling.LANCZOS)
    sprite.putalpha(sprite.getchannel('A').point(lambda n: round(n*c['opacity'])))
    x, y = c['center']
    out.alpha_composite(sprite, (x-w//2,y-h//2-strip['top']))
out.save(here / 'increment/art/weather-clouds/cloud-belt.png', optimize=True)
