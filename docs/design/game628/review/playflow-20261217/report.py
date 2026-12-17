import json,math,sys
from pathlib import Path
for tag in sys.argv[1:]:
 p=Path('evidence')/tag
 rows=json.loads((p/'front.json').read_text())
 ev=json.loads((p/'front-events.json').read_text())
 for name in ['fast','pivot','held','lastLeft']:
  frames=[r for r in rows if r['phase']==name]
  es=[e for e in ev['edges'] if e['label']==name];last=es[-1]
  ts=[e for e in ev['ticks'] if e['label']==name]
  def yaw(r):
   x,y,z,w=r['yaw'];return round(math.degrees(math.atan2(2*(w*y+x*z),1-2*(x*x+y*y))))
  tail=[f for f in frames if f['t']>=last['ms']]
  xx=[last['x']]+[f['sim']['x'] for f in tail]
  print(tag,name,'inputs',sum(e['event']=='input' for e in ts),'endKey',last['code'],'release dx',round(xx[-1]-xx[0],3),'path',round(sum(abs(a-b) for a,b in zip(xx,xx[1:])),3),'yaw',yaw(tail[0]),yaw(tail[-1]),'after',[(round(e['ms']-last['ms']),e['state']) for e in ts if e['ms']>=last['ms'] and e['event']=='state'])
