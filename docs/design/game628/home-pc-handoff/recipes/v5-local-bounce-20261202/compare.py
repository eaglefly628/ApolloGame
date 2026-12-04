"""Compare the fixed-camera Chrome captures against the 19005 baseline."""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

EVIDENCE = Path(__file__).resolve().parent/"evidence"
LUMA = np.array((.2126,.7152,.0722))
STATES = ("day","night-on","night-off")
REGIONS = {
    "room": (0,90,1672,850),
    "sofa-facing-edge": (18,538,265,684),
    "floor-near-sofa": (347,670,524,800),
    "floor-by-kitchen": (1170,580,1515,700),
    "far-left-wall": (4,96,127,308),
}
results = {}
width,height = 690,388
sheet=Image.new("RGB",(width,(height+25)*3),"#25211c")
draw=ImageDraw.Draw(sheet)
for index,(state,label) in enumerate(zip(STATES,("DAY / LAMP OFF","NIGHT / LAMP ON","NIGHT / LAMP OFF"))):
    baseline=Image.open(EVIDENCE/f"baseline-{state}.png").convert("RGB")
    candidate=Image.open(EVIDENCE/f"candidate-{state}.png").convert("RGB")
    delta=(np.asarray(candidate,dtype=float)-np.asarray(baseline,dtype=float)) @ LUMA
    results[state]={}
    for name,(x0,y0,x1,y1) in REGIONS.items():
        region=delta[y0:y1,x0:x1]
        results[state][name] = {"mean":round(float(region.mean()),2),
                                "p90":round(float(np.percentile(region,90)),2)}
    top=index*(height+25)
    draw.text((9,top+7),label,fill="#fff2de")
    sheet.paste(candidate.resize((width,height),Image.Resampling.LANCZOS),(0,top+25))
(EVIDENCE/"regions.json").write_text(json.dumps(results,indent=2)+"\n")
sheet.save(EVIDENCE/"comparison.jpg",quality=94,subsampling=0)
