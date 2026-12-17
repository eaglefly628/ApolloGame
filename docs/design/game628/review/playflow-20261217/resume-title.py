"""Add a continue route to the existing title GameFlow for each entry profile."""
import argparse, copy, hashlib, json, re
from pathlib import Path

def apply(site):
    html = site / 'index.html'
    entry = html.read_text()
    src, = re.findall(r'<script type="module" crossorigin src="(/assets/title-[^"]+\.js)"', entry)
    js = (site / src.lstrip('/')).read_text()

    def replace(anchor, text):
        nonlocal js
        if js.count(anchor) != 1:
            raise ValueError('Unexpected title entry: ' + anchor)
        js = js.replace(anchor, text)

    replace('function K(){', '''
    function savedFace(){
        try {
            const raw = localStorage.getItem(ve);
            if(!raw) return "";
            const selection = JSON.parse(raw);
            if(!selection || !selection.look) return "";
            selection.look.headShape ??= 1;
            return xe(selection).face;
        } catch {return "";}
    }
    function K(){''')
    replace('const i=e[0],u=', '''const i=e[0];
    if(i.id==="home-card" && savedFace()){
        const start=i.children?.find(item=>item.id==="start");
        if(start) start.props={...start.props,label:"继续生活"};
    }
    const u=''')
    replace('enqueueAction(e,i){if(e==="confirm"){H();return}', '''enqueueAction(e,i){
        if(e==="start" && m.screen==="home"){
            R=savedFace();
            s.enqueueAction(R?"resume-saved":"start",i);
            return;
        }
        if(e==="confirm"){H();return}''')
    replace('performance.now()-l>18e3?(L="场景加载失败。请返回标题重试。",q()):window.setTimeout(p,100)',
            'b.contentDocument?.getElementById("failure")?(L="角色预览加载失败，请返回标题重试。",q()):window.setTimeout(p,200)')
    fp = hashlib.sha256(js.encode()).hexdigest()[:16]
    new = f'/assets/title-resume-{fp}.js'
    (site / new.lstrip('/')).write_text(js)
    html.write_text(entry.replace(src,new))
    for path in (site/'entry-flow').glob('*.json'):
        doc = json.loads(path.read_text())
        if 'manifest' not in doc: continue
        entities = doc['manifest']['entities']
        for component in ('input','effect'):
            original = entities[component+'-start']
            entities[component+'-resume-saved'] = json.loads(json.dumps(original).replace('start','resume-saved'))
        home = next(s for s in entities['entry']['GameFlow']['states'] if s['id']=='home')
        start = next(t for t in home['transitions'] if t['to']=='face')
        resume = copy.deepcopy(start)
        resume['when']['equals']='resume-saved'
        resume['to']='street'
        next(action for action in resume['do'] if action.get('targetId')=='panel-face')['targetId']='panel-street'
        home['transitions'].insert(0,resume)
        path.write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n')

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('site',type=Path)
    apply(parser.parse_args().site)
