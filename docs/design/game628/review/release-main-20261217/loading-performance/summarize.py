"""Summarize independent Chrome route traces and renderer CPU sampling."""
from argparse import ArgumentParser
from collections import Counter
import gzip
import json
from pathlib import Path
from statistics import median
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent


def by_name(rows, key="name"):
    return {row[key]: row for row in rows}


def quantile(values, fraction):
    if not values:
        return None
    values = sorted(values)
    return round(values[int((len(values) - 1) * fraction)], 1)


def short_url(url):
    return urlparse(url).path or url


def ranking(counters, count=8):
    return [{"source": name, "sampledMs": round(duration / 1000, 1)}
            for name, duration in counters.most_common(count)]


def trace_cpu(trace_path):
    with gzip.open(trace_path, "rt") as stream:
        events = json.load(stream)["traceEvents"]
    marks = {event["name"][5:]: event for event in events if event["name"].startswith("g628:")}
    profile_map = {
        (event["pid"], event["id"]): event
        for event in events if event["name"] == "Profile" and "id" in event
    }
    if not marks:
        return {}
    thread = marks["title-ready"]["pid"], marks["title-ready"]["tid"]
    spans = [("first-face", "title-ready", "face-ready"),
             ("enter-home", "face-ready", "home-ready"),
             ("street", "rear-ready", "front-ready"),
             ("enter-bakery", "bakery-press", "bakery-moved")]
    spans = [(label, marks[a]["ts"], marks[b]["ts"]) for label, a, b in spans if a in marks and b in marks]
    phases = {label: Counter() for label, _, _ in spans}
    functions = {label: Counter() for label, _, _ in spans}
    nodes = {}
    cursor = {}
    for event in events:
        if event["name"] != "ProfileChunk" or "id" not in event:
            continue
        key = event["pid"], event["id"]
        profile = profile_map.get(key)
        if not profile or (profile["pid"], profile["tid"]) != thread:
            continue
        data = event.get("args", {}).get("data", {})
        block = data.get("cpuProfile", {})
        current = nodes.setdefault(key, {})
        current.update({node["id"]: node["callFrame"] for node in block.get("nodes", [])})
        timestamp = cursor.get(key, profile["args"]["data"]["startTime"])
        for frame, delta in zip(block.get("samples", []), data.get("timeDeltas", [])):
            timestamp += delta
            value = current.get(frame)
            if not value or value.get("codeType") != "JS" or not 0 < delta <= 5000:
                continue
            func = value.get("functionName") or "(anonymous)"
            path = short_url(value.get("url", "")) or "(browser injected JS)"
            if "/measure.mjs" in path:
                continue
            for phase, start, end in spans:
                if start <= timestamp < end:
                    phases[phase][path] += delta
                    functions[phase][f"{path} {func}:{int(value.get('lineNumber',-1))+1}"] += delta
                    break
        cursor[key] = timestamp
    tasks = []
    for event in events:
        if event["name"] != "RunTask" or (event["pid"], event["tid"]) != thread or event.get("dur", 0) < 50000:
            continue
        tasks.append({"atMs": round((event["ts"] - marks["title-ready"]["ts"]) / 1000, 1),
                      "elapsedMs": round(event["dur"] / 1000, 1),
                      "threadCpuMs": (round(event["tdur"] / 1000, 1) if "tdur" in event else None)})
    action_events = {event["name"]: event["ts"] for event in events
                     if event["name"] in ("g628-click:确认角色","g628-click:点击进入游戏")}
    action_latency = {
        "startClickToFace": round((marks["face-ready"]["ts"]-action_events["g628-click:点击进入游戏"])/1000,1),
        "confirmClickToHome": round((marks["home-ready"]["ts"]-action_events["g628-click:确认角色"])/1000,1),
    }
    return {"actionLatencyMs": action_latency, "jsSelfByPhase": {label: {"modules": ranking(count), "functions": ranking(functions[label])}
                              for label, count in phases.items()},
            "rendererTraceTasks": sorted(tasks,key=lambda row:row["elapsedMs"],reverse=True)[:12]}


def summarize(path, skipped):
    report = json.loads(path.read_bytes())
    steps = {row["name"]: row["time"] for row in report["steps"]}
    if not report.get("complete"):
        return {"complete": False, "failure": report.get("failure"), "steps": list(steps), "errors": report["errors"]}
    docs = by_name(report["frames"], "document")
    title = docs["/"]
    editor = docs["/appearance-preview/"]
    play = docs["/play.html"]
    trace_path = path.with_suffix(".trace.json.gz")
    trace = trace_cpu(trace_path) if trace_path.is_file() else {}
    action_latency = trace.get("actionLatencyMs", {
        "startClickToFace": round(steps["face-ready"]-steps.get("before-title-click",steps["title-ready"]),1),
        "confirmClickToHome": round(steps["home-ready"]-steps.get("before-face-confirm",steps["face-ready"]),1),
    })
    ranges = {
        "title": (title, title["timeOrigin"], steps["title-ready"]),
        "face": (editor, editor["timeOrigin"], steps["face-ready"]),
        "confirm-to-home": (play, play["timeOrigin"], steps["home-ready"]),
    }
    for name, a, b in (
        ("home-to-rear","door-click","rear-ready"),("rear-to-front","rear-ready","front-ready"),
        ("bakery","bakery-press","bakery-moved"),
    ):
        if a in steps and b in steps:
            ranges[name] = (play,steps[a],steps[b])
    timing = {}
    for name, (doc, start, stop) in ranges.items():
        raf = [delta for time, delta in doc["raf"] if start <= doc["timeOrigin"]+time <= stop]
        timing[name] = {"rafSamples": len(raf), "rafP95": quantile(raf,.95),
                        "rafMax": round(max(raf),1) if raf else None,
                        "longTasks": [row["ms"] for row in doc["tasks"] if start<=doc["timeOrigin"]+row["at"]<=stop]}
    rows = [{**row, "path": short_url(row["name"]), "at": doc["timeOrigin"]+row["t0"]}
            for doc in docs.values() for row in doc["resources"]]
    before_home = [row for row in rows if row["at"]<=steps["home-ready"]]
    js_frames = sorted(title["frames"], key=lambda row: row["ms"], reverse=True)
    usable = {"navigationToTitle":round(steps["title-ready"]-title["timeOrigin"],1),
              **action_latency,
              "navigationToHome":round(steps["home-ready"]-title["timeOrigin"],1)}
    for label, a, b in (
        ("homeDoorToRear","door-click","rear-ready"),("rearToFrontWalking","rear-ready","front-ready"),
        ("bakeryInputToReady","bakery-press","bakery-ready"),("shopHoursWait","waiting-shop-hours","bakery-press"),
    ):
        if a in steps and b in steps: usable[label]=round(steps[b]-steps[a],1)
    return {
        "complete": True, "usableMs": usable, "inputClock": "Chrome trace click event" if trace else "pre-click automation mark",
        "timing": timing,
        "loadedBeforeHome": {"requests":len(before_home),"transferBytes":sum(r["transfer"] for r in before_home),
                             "bodyBytes":sum(r["body"] for r in before_home),
                             "retiredPaths":sorted({r["path"] for r in before_home if r["path"] in skipped})},
        "transferredWholeRoute":sum(r.get("bytes",0) for r in report["network"]),
        "requestsCachedOr304":sum(bool(r.get("cached") or r.get("disk") or r.get("status")==304) for r in report["network"]),
        "largestResources":[{key:r[key] for key in ("path","body","transfer","ms")} for r in sorted(rows,key=lambda r:r["body"],reverse=True)[:12]],
        "topLongFrames":js_frames[:7],
        "trace": trace,
    }


if __name__=="__main__":
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("groups",nargs="+")
    parser.add_argument("--merge", action="store_true")
    args=parser.parse_args()
    meta=json.loads((HERE/"candidate/build-info.json").read_bytes())
    skipped={"/"+row["path"] for row in meta["startupSkipped"].values()}
    output=HERE/"evidence/summary.json"
    result=json.loads(output.read_bytes()) if args.merge and output.is_file() else {}
    for group in args.groups:
        runs=sorted((HERE/"evidence"/group).glob("*-[0-9].json"))
        result[group]={}
        for run in runs:
            print(group,run.name,flush=True)
            result[group][run.stem]=summarize(run,skipped)
        result[group]["medians"]={}
        for temperature in ("cold","warm"):
            valid=[run for name,run in result[group].items() if name.startswith(temperature+"-") and run["complete"]]
            result[group]["medians"][temperature]={"samples":len(valid),"usableMs":{
                key:round(median(r["usableMs"][key] for r in valid),1) for key in valid[0]["usableMs"]
            } if valid else {}}
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
