"""Measure motion and walk phase from real world renders."""
import json
import math
from pathlib import Path
from statistics import median
import sys

from metrics import footprints


def report(folder, zone):
    frames=json.loads((folder / f"{zone}.json").read_text())
    intervals=[b["t"]-a["t"] for a,b in zip(frames,frames[1:]) if b["t"]>a["t"]]
    evidence=json.loads((folder / f"{zone}-events.json").read_text())
    local=json.loads((folder / "points.json").read_text())
    result={}
    for label in dict.fromkeys(frame["phase"] for frame in frames):
        rows=[frame for frame in frames if frame["phase"]==label]
        ticks=[e for e in evidence["ticks"] if e["label"]==label]
        pairs=list(zip(rows,rows[1:]))
        travel=[math.dist(a["world"],b["world"]) for a,b in pairs]
        clips=[next((a for a in r["actions"] if a[0]=="walk" and a[2]>.015),None) for r in rows]
        clip_pairs=list(zip(clips,clips[1:]))
        restart=[i for i,(a,b) in enumerate(clip_pairs) if
                 (not a and b) or (a and b and a[1]-b[1]>.023 and not (a[1]>.80 and b[1]<.20))]
        motion=[v*1000/(b["t"]-a["t"]) for (a,b),v in zip(pairs,travel) if v>.004 and b["t"]-a["t"]>=6]
        rates=[abs(t["requestedSpeed"]) for t in ticks if t["event"]=="motion" and t["requestedSpeed"]>.1]
        part={
            "worldPathM":round(sum(travel),4),
            "worldStart":rows[0]["world"],
            "worldEnd":rows[-1]["world"],
            "maxLateralStepM":round(max(travel,default=0),4),
            "walkActivationsOrRewinds":len(restart),
            "phaseChangeFrames":restart,
            "medianMovingMps":round(median(motion),3) if motion else None,
            "requestedSpeedMpsMedian":round(median(rates),3) if rates else None,
            "landings":len([t for t in ticks if t["event"]=="land"]),
            "acceptedEdges":len([t for t in ticks if t["event"]=="input"]),
            "resetReasons":[t.get("reason") for t in ticks if t["event"]=="reset"],
        }
        if "repeat" in label or "hold" in label:
            part["flatContact"]=footprints(rows,local)
            part["supportedRoll"]=footprints(rows,local,True,.98)
        result[label]=part
    return {"displayMedianFps":round(1000/median(intervals),2),"segments":result}


data={}
for arg in sys.argv[1:]:
    path=Path(arg)
    data[path.name]={z:report(path,z) for z in ("front","rear") if (path/f"{z}.json").exists()}
print(json.dumps(data,indent=2))
