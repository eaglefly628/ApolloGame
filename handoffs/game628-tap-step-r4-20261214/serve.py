"""Serve an isolated, static Game 628 candidate on loopback."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Handler(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'


class Server(ThreadingHTTPServer):
    request_queue_size = 128


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tree', type=Path)
    parser.add_argument('port', type=int, nargs='?', default=23665)
    args = parser.parse_args()
    if not (args.tree / 'build-info.json').is_file():
        parser.error('tree must be a Game 628 static build')
    print(f'http://127.0.0.1:{args.port}/', flush=True)
    with Server(('127.0.0.1', args.port), partial(Handler, directory=str(args.tree.resolve()))) as server:
        server.serve_forever()
