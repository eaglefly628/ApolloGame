from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import json
here=Path(__file__).resolve().parent
info=json.loads((here/'increment.json').read_text())
root=here/'dist'/info['build']
assert json.loads((root/'build-info.json').read_text())['buildId']==info['build']
print(info['build']+' http://127.0.0.1:22024/',flush=True)
ThreadingHTTPServer(('127.0.0.1',22024),partial(SimpleHTTPRequestHandler,directory=str(root))).serve_forever()
