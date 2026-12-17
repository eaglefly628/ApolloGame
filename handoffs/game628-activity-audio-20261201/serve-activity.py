"""Serve a standalone candidate and the shared local audio files on loopback."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent


class Preview(SimpleHTTPRequestHandler):
    def translate_path(self, url):
        path = urlsplit(url).path
        prefix = '/games/game628/audio/'
        if path.startswith(prefix):
            audio = (HERE / 'audio-files').resolve()
            target = (audio / path.removeprefix(prefix)).resolve()
            return str(target if target.is_relative_to(audio) else HERE / '.missing')
        return super().translate_path(url)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=20943)
    port = parser.parse_args().port
    with ThreadingHTTPServer(('127.0.0.1', port), partial(Preview, directory=HERE / 'dist')) as server:
        print(f'http://127.0.0.1:{port}/', flush=True)
        server.serve_forever()
