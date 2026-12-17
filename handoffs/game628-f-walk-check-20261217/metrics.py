"""Compare actual world movement and fixed shoe material points by input segment."""
from collections import Counter
import argparse
import json
import math
from pathlib import Path
import statistics
import sys

STAGES = ('single', 'dense', 'irregular', 'reverse', 'hold', 'wall')
SIDES = ('left', 'right')


def dist(a,b):
    return math.hypot(a[0]-b[0],a[1]-b[1])


def world(vertex,matrix):
    return tuple(matrix[i+12]+sum(vertex[j]*matrix[4*j+i] for j in range(3)) for i in range(3))


def support_phase(row,side,min_walk_weight):
    walk = next((clip for clip in row['actions'] if clip[0]=='walk' and clip[2]>=min_walk_weight),None)
    if not walk:
        return False
    phase = walk[1]
    return (.607/1.4<=phase<=1.078/1.4) if side==0 else (phase>=1.307/1.4 or phase<=.378/1.4)


def footprints(rows, local, rolling=False, min_walk_weight=.8):
    worst = {side:None for side in SIDES}
    count = dict.fromkeys(SIDES, 0)
    for side, label in enumerate(SIDES):
        for start,a in enumerate(rows):
            m = a['footMatrices'][side]
            if m is None:
                continue
            points = [min(group,key=lambda v:world(v,m)[1]) for group in local[side]]
            origin = [world(v,m) for v in points]
            candidates = [i for i,p in enumerate(origin) if abs(p[1]) <= .005]
            if rolling and len(candidates)==1 and support_phase(a,side,min_walk_weight):
                active = candidates
            elif not rolling and len(candidates)==2:
                active = candidates
            else:
                continue
            for stop in range(start+1,len(rows)):
                b = rows[stop]
                ms = b['t']-a['t']
                if ms>200:
                    break
                feet = [world(v,b['footMatrices'][side]) for v in points]
                if any(abs(feet[i][1])>.005 for i in active):
                    break
                if rolling and (abs(feet[1-active[0]][1])<=.005 or not support_phase(b,side,min_walk_weight)):
                    break
                if ms < (65 if rolling else 90) or stop-start<2:
                    continue
                count[label]+=1
                move = [round(1000*dist((v[0],v[2]),(w[0],w[2])),2) for v,w in zip(origin,feet)]
                maximum = max(move[i] for i in active)
                if worst[label] is None or maximum>worst[label]['maxSupportedMm']:
                    worst[label] = {'startMs':round(a['t'],1),'endMs':round(b['t'],1),'durationMs':round(ms,1),
                                    'maxSupportedMm':maximum,'heelForeMm':move,'used':['heel','fore'] if not rolling else [['heel','fore'][active[0]]],
                                    'heelForeStartXYZ':origin,'heelForeEndXYZ':feet}
    return {'windows':count,'worst':worst}


def report(folder, zone, min_walk_weight):
    rows = json.loads((folder/f'{zone}.json').read_text())
    event = json.loads((folder/f'{zone}-events.json').read_text())
    vertices = json.loads((folder/'points.json').read_text())
    by = {}
    intervals = [b['t']-a['t'] for a,b in zip(rows,rows[1:]) if b['t']>a['t']]
    for stage in STAGES:
        segment = [r for r in rows if r['phase']==stage]
        if len(segment)<3:
            continue
        edges = [e for e in event['edges'] if e['label']==stage]
        ticks = [t for t in event['ticks'] if t['label']==stage]
        pos = lambda r: r.get('world') or (r['sim']['x'],r['sim']['z'])
        release=[e for e in edges if e['type']=='keyup'][-1]
        press=[e for e in edges if e['type']=='keydown'][0]
        start = (press['x'],press['z'])
        endpoint = pos(segment[-1])
        after = [r for r in segment if r['t']>=release['ms']]
        moving = [dist(pos(r),pos(s))*1000/(s['t']-r['t']) for r,s in zip(segment,segment[1:]) if
                  s['t']-r['t']>=8 and dist(pos(r),pos(s))>.005]
        starts = [t for t in ticks if t['event']=='commit'] or [
            t for t in ticks if t['event']=='state' and t['state']=='start']
        by[stage] = {'stepStarts':starts,
                     'startsAfterRelease':[t for t in starts if t['ms']>release['ms']],
                     'issuedPresses':len(edges)//2,'receivedPresses':sum(t['event']=='input' for t in ticks) if ticks else None,
                     'mergedBeforeTick':sum(t.get('merged',0) for t in ticks if t['event']=='input'),
                     'committedLandings':[t for t in ticks if t['event']=='land'],
                     'states':Counter(t['state'] for t in ticks if t['event']=='state'),
                     'collisions':sum(t['event']=='collision' for t in ticks),
                     'durationMs':round(segment[-1]['t']-segment[0]['t'],1),
                     'worldStart':start,'worldEnd':endpoint,
                     'netMeters':round(dist(start,endpoint),4),
                     'afterReleaseMeters':round(dist((release['x'],release['z']),endpoint),4),
                     'afterReleasePathMeters':round(sum(dist(pos(a),pos(b)) for a,b in zip(after,after[1:])),4),
                     'speedMpsMedian':round(statistics.median(moving),4) if moving else None,
                     'tailIdleShoeHeightsMm':[[round(1000*h,2) for h in side] for side in segment[-1]['shoes']],
                     'flatContact':footprints(segment,vertices),
                     'rollingContact':footprints(segment,vertices,True,min_walk_weight)}
    return {'observedMedianFps':round(1000/statistics.median(intervals),2),'stages':by}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path,nargs='+')
    parser.add_argument('--min-walk-weight',type=float,default=.8)
    options=parser.parse_args()
    out={}
    for folder in options.folder:
        out[folder.name]={z:report(folder,z,options.min_walk_weight) for z in ['rear','front'] if (folder/f'{z}-events.json').exists()}
    print(json.dumps(out,indent=2))
