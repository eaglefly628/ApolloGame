"""Cut matched input segments and preserve wall-clock timing inside each cut."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

DURATION = {
    'stand':.25, 'mouse-click':.72, 'touch-tap':.72, 'touch-short':1.18,
    'touch-repeat':1.7, 'touch-hold':1.5, 'key-short':1.08,
    'key-repeat':2.1, 'key-hold':1.55,
}
before, after, output = map(Path,sys.argv[1:])
ffmpeg = os.getenv('FFMPEG') or shutil.which('ffmpeg') or str(
    Path(__file__).resolve().parent.parent/'game628-avatar-contact-20261212/tools/ffmpeg')


def manifest(folder):
    data = json.loads((folder/'timing.json').read_text())
    lines = ['ffconcat version 1.0']
    for label, seconds in DURATION.items():
        rows = [(i,row['t']) for i,row in enumerate(data) if row['phase']==label]
        if not rows:
            raise ValueError(f'{label} footage missing in {folder}')
        begin = rows[0][1]
        end = begin+seconds*1000
        if label=='stand':
            end = rows[-1][1]
            begin = end-seconds*1000
        rows = [(i,t) for i,t in rows if begin<=t<=end]
        for index,(i,t) in enumerate(rows):
            start = t if index else begin
            stop = rows[index+1][1] if index+1<len(rows) else end
            lines += [f"file '{i:03}.jpg'", f'duration {max(.001,(stop-start)/1000):.6f}']
    lines += [f"file '{i:03}.jpg'"]
    path = folder/'ab.ffconcat'
    path.write_text('\n'.join(lines)+'\n')
    return path


inputs = []
for side in (before,after):
    inputs += ['-safe','0','-f','concat','-i',str(manifest(side))]
for rate, target in [(1,output),(4,output.with_stem(output.stem+'-quarter'))]:
    filters = f'[0:v]scale=600:-2,fps=30,setpts={rate}*PTS,setsar=1[l];[1:v]scale=600:-2,fps=30,setpts={rate}*PTS,setsar=1[r];[l][r]hstack=shortest=1,fps=30'
    subprocess.run([ffmpeg,'-y','-hide_banner','-loglevel','error',*inputs,'-filter_complex',filters,
                    '-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',str(target)],check=True)
