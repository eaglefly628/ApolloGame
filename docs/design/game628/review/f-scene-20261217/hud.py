"""Recolor the existing street interface with the shared F paper tokens."""
import re

def style_hud(site, tokens_file):
    tokens=dict(re.findall(r"([a-zA-Z]+):'(#(?:[0-9a-fA-F]{6}))'",tokens_file.read_text()))
    palette={
        '#fff0d1':'paper','#fff2d3':'paper','#fff4d8':'paper','#ffebc5':'warm',
        '#f7deb6':'panel','#f9e4bc':'panel','#f6e4bf':'panel','#f3deae':'panel',
        '#f8e3b9':'panel','#f6d49b':'pressed','#ac7343':'border','#a26934':'border',
        '#9f6d48':'border','#98613c':'border','#795133':'sub','#60381e':'plum',
        '#56351c':'plum','#362417':'plum','#342212':'plum','#513522':'plum',
        '#67432c':'sub','#573721':'plum','#553921':'plum','#535a33':'selected',
    }
    def recolor(value):
        return re.sub(r'#[0-9a-fA-F]{6}\b',lambda m: tokens[palette[m[0]]] if m[0] in palette else m[0],value)
    changed={}
    for rel in ('street-prompts.css','bakery-modal-hud.css','ingame-overlay.css','pause-hud.css'):
        file=site/rel
        changed[rel]=recolor(file.read_text()).encode()
    page=(site/'play.html').read_text()
    paper=tokens['paper'];plum=tokens['plum'];focus=tokens['focus']
    additions=f'''<style>
    #town-stage button:focus-visible,#case-modal button:focus-visible,#footer button:focus-visible {{
      outline:2px solid {focus};outline-offset:2px;
    }}
    #footer button,#case-modal button {{min-height:44px}}
    </style>'''
    changed['play.html']=page.replace('</head>',additions+'</head>',1).encode()
    return changed
