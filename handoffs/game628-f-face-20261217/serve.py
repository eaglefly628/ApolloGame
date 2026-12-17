from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys

here=Path(__file__).resolve().parent
root=here/'dist'/json.loads((here/'receipt.json').read_bytes())['build']
print(root,flush=True)
with ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1])),partial(SimpleHTTPRequestHandler,directory=root)) as server:
    server.serve_forever()
