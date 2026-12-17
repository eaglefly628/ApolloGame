"""Create an isolated dialogue UI candidate from the audited 21474 runtime."""
import hashlib
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
BASE_ID = 'G628-RIDE-ROOM-ee9a1523f48daecc'
BASE = HERE.parent / 'game628-runtime-art-match-20261212' / 'dist' / BASE_ID
BOOK = HERE.parent / 'game628-open-handbook-20261212'
HOST = 'assets/town-riding-18910ba5b1e0.js'

GREET = ('Ct("resident-dialogue",ue.name(vt)+" · 熟悉 "+((fi==null?void 0:fi.familiarity)??0),17,!0),'
         'ht("resident-close","结束交谈","resident-close",I.busy())')
CONVERSATION = '''{id:"street-conversation",type:"Panel",props:{bare:!0},
layout:{direction:"column",gap:5},children:[
Ct("street-speaker",ue.name(vt),15,!0),
Ct("street-line",vt==="resident-08"||vt==="resident-09"?"早啊。要搭车的话，在站牌边等就好。":
(((fi==null?void 0:fi.familiarity)??0)>1?"早啊，又碰见你了。":"早啊。今天也来街上走走？"),17),
{id:"street-response",type:"Panel",props:{bare:!0},layout:{direction:"row",justify:"end"},
children:[ht("resident-close","结束交谈","resident-close",I.busy())]}]}'''


def replace_once(text, before, after):
    if text.count(before) != 1:
        raise ValueError(f'Expected exactly one anchor: {before[:95]}')
    return text.replace(before, after, 1)


def inventory(root):
    return {file.relative_to(root).as_posix(): hashlib.sha256(file.read_bytes()).hexdigest()
            for file in sorted(root.rglob('*')) if file.is_file() and file.name != 'build-info.json'}


def fingerprint(files):
    return hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()


def patch_dialogue_host(text):
    text = replace_once(text, GREET, CONVERSATION)
    greeting_command = 'ne.command("greet",{id:"street-greeting:"+I.state().townDay+":"+ae,target:ae}).then(ge)'
    greeting_feedback = ('ne.command("greet",{id:"street-greeting:"+I.state().townDay+":"+ae,target:ae})'
                         '.then(result=>{if(result.ok&&ne.notice===result.message)ne.notice="";ge()})')
    text = replace_once(text, greeting_command, greeting_feedback)
    case_panel = 'return{id:"case-panel",type:"Panel",props:{bare:!0}'
    order = ('if(!(i&&e==="resident-19")){const dialogueOrder={"case-answer":0,"case-relay":1};'
             'h.sort((left,right)=>(dialogueOrder[left.id]??2)-(dialogueOrder[right.id]??2));}')
    return replace_once(text, case_panel, order + case_panel)


def main():
    receipt = json.loads((BASE / 'build-info.json').read_text())
    frozen = inventory(BASE)
    if receipt['buildId'] != BASE_ID or receipt['fingerprint'] != fingerprint(frozen):
        raise ValueError('The audited 21474 parent no longer agrees with its receipt')
    dist = HERE / 'dist'
    dist.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=dist) as tmp:
        site = Path(tmp) / 'site'
        shutil.copytree(BASE, site)
        host = site / HOST
        text = patch_dialogue_host(host.read_text())
        new_host = 'assets/town-dialogue-' + hashlib.sha256(text.encode()).hexdigest()[:12] + '.js'
        (site / new_host).write_text(text)
        play = site / 'play.html'
        html = replace_once(play.read_text(), '/' + HOST, '/' + new_host)
        marker = '<link rel="stylesheet" href="/handbook-fit/route-leaf.css">'
        for asset in ('open-handbook.css', 'open-handbook.webp', 'handbook-return.js'):
            shutil.copy2(BOOK / asset, site / 'handbook-fit' / asset)
        shutil.copy2(HERE / 'street-dialogue.css', site / 'street-dialogue.css')
        markup = ('\n<link rel="stylesheet" href="/handbook-fit/open-handbook.css">'
                  '\n<script defer src="/handbook-fit/handbook-return.js"></script>'
                  '\n<link rel="stylesheet" href="/street-dialogue.css">')
        play.write_text(replace_once(html, marker, marker + markup))
        staged = inventory(site)
        if any(staged.get(path) != sha for path, sha in frozen.items() if path != 'play.html'):
            raise ValueError('The dialogue overlay modified a frozen parent file')
        digest = fingerprint(staged)
        build = 'G628-STREET-DIALOGUE-' + digest[:16]
        receipt.update(buildId=build, fingerprint=digest, streetDialogueBaseline=BASE_ID,
                       streetDialogueHost=new_host, handbookBuild='G628-OPEN-HANDBOOK-a762af1d81a1519d')
        (site / 'build-info.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n')
        out = dist / build
        if not out.exists():
            site.rename(out)
        elif inventory(out) != staged:
            raise ValueError('Existing isolated build differs from its fingerprint')
        print(out)


if __name__ == '__main__':
    main()
