"""Serve the latest isolated transport build. Does not write any build or save."""
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import json,sys
root=Path(__file__).resolve().parent
info=json.loads((root/'increment.json').read_text());directory=root/'dist'/info['build']
assert json.loads((directory/'build-info.json').read_text())['buildId']==info['build']
port=int(sys.argv[1]) if len(sys.argv)>1 else 22022
print(f"{info['build']} http://127.0.0.1:{port}/",flush=True)
ThreadingHTTPServer(('127.0.0.1',port),partial(SimpleHTTPRequestHandler,directory=str(directory))).serve_forever()
