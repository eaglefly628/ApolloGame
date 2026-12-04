from pathlib import Path
import json,sys
root=Path(sys.argv[1])
plugin=Path(__file__).with_name('locomotion-build.mjs').resolve()

def replace(file,edits):
    path=root/file
    text=path.read_text()
    for old,new in edits:
        assert text.count(old)==1,old
        text=text.replace(old,new)
    path.write_text(text)

replace('vite.config.mjs',[
    ("import {defineConfig}",f"import {{locomotionBuild}} from {json.dumps(str(plugin))};\nimport {{defineConfig}}"),
    ("[appearanceBuild(editor)]","[appearanceBuild(editor),...(editor?[]:[locomotionBuild()])]"),
])
replace('host.ts',[
    ("import {Engine}","import {bindSprint} from './sprint.js';\nimport {Engine}"),
    ("keys:KeyboardInputSource;","keys:KeyboardInputSource;sprint?:ReturnType<typeof bindSprint>;"),
    ("v.off();v.keys.dispose();","v.off();v.keys.dispose();v.sprint?.dispose();"),
    ("if(v?.enabled){for(const command","if(v?.enabled){v.sprint?.update(commands.some(c=>c.playerId==='p1'&&!!(c.move.dx||c.move.dy)));for(const command"),
    ("renderer,keys,queue,","renderer,keys,sprint:bindSprint(engine.world,window),queue,"),
])
