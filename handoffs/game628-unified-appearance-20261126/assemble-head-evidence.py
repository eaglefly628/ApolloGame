"""Lay out same-scale renders and compare the actual rendered head outlines."""
from itertools import combinations
from pathlib import Path
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
EVIDENCE = HERE / 'evidence'
ANGLE = EVIDENCE / 'angles'
ANGLES = (0, 45, 90)
NAMES = json.loads((HERE / 'appearance-catalog.json').read_text())['fields']['headShape']['options']
FONT = '/System/Library/Fonts/STHeiti Medium.ttc'


def capture(sex, shape, mode, angle):
    suffix = 'png' if mode == 'outline' else 'jpg'
    return Image.open(ANGLE / f'{sex}-{shape}-{mode}-{angle}.{suffix}')


def sheet(filename, title, groups, columns, size=128):
    margin, header, row_gap = 16, 49, 31
    width = size * 3 + margin
    height = size + row_gap
    canvas = Image.new('RGB', (columns * width + margin, header + height * ((len(groups) + columns - 1) // columns)), '#f6eddd')
    draw = ImageDraw.Draw(canvas)
    draw.text((margin,14), title, font=ImageFont.truetype(FONT,23), fill='#483726')
    font = ImageFont.truetype(FONT,16)
    for i, (sex, shape, mode, label) in enumerate(groups):
        x, y = margin + (i % columns)*width, header + (i // columns)*height
        draw.text((x,y+4), label, font=font, fill='#483726')
        for j,angle in enumerate(ANGLES):
            with capture(sex,shape,mode,angle) as image:
                canvas.paste(image.resize((size,size),Image.Resampling.LANCZOS),(x+j*size,y+26))
    canvas.save(EVIDENCE / filename,quality=95)


for sex, label in enumerate(['男性起始角色','女性起始角色']):
    sheet(f'heads-{sex}.jpg', f'{label} · 12 种脸型 · 正面 / 四分之三 / 侧面',
          [(sex,i,'bare',f'{i:02d}  {name}') for i,name in enumerate(NAMES)],4)

for sex, label in enumerate(['男','女']):
    sheet(f'fit-{sex}.jpg', f'{label} · 新增脸型试戴 · 长发与帽子',
          [(sex,i,mode,f'{i:02d}  {NAMES[i]} · '+('不戴帽' if mode=='long' else '戴帽'))
           for i in range(8,12) for mode in ('long','hat')],2)

pairs=[]
for sex in [0,1]:
    masks={}
    for shape in range(12):
        for a in ANGLES:
            with capture(sex,shape,'outline',a) as image:
                masks[shape,a]=np.array(image.convert('L'))<128
    for i,j in combinations(range(12),2):
        iou=[]
        for a in ANGLES:
            left,right=masks[i,a],masks[j,a]
            iou.append(round(float(np.count_nonzero(left&right)/np.count_nonzero(left|right)),4))
        pairs.append({'starter':sex,'pair':[i,j],'front':iou[0],'quarter':iou[1],'side':iou[2]})
(EVIDENCE/'silhouette-iou.json').write_text(json.dumps(pairs,indent=2)+'\n')
for i in range(8,12):
    best=max((p for p in pairs if i in p['pair']),key=lambda p:(p['front']+p['quarter']+p['side'])/3)
    print(NAMES[i],best)
