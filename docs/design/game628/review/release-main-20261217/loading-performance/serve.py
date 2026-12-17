from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class PreviewServer(ThreadingHTTPServer):
    request_queue_size = 64


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("port", type=int)
    args = parser.parse_args()
    root = args.root.resolve()
    if not (root / "build-info.json").is_file():
        parser.error(f"Missing build identity at {root}")
    with PreviewServer(("127.0.0.1", args.port), partial(SimpleHTTPRequestHandler, directory=root)) as server:
        server.serve_forever()
