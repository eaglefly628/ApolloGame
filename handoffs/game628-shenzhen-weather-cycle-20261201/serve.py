"""Serve the restored Game628 weather scene on IPv4 loopback."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

WORK = Path(__file__).resolve().parent.parent / 'game628-weather-work'
ENTRY = WORK / 'block-web/prototype/index.html'

class WeatherPreview(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        relative = Path(super().translate_path(path)).relative_to(WORK)
        if relative in (Path('.'), Path('prototype')):
            return str(ENTRY)
        compiled = WORK / 'block-web' / relative
        return str(compiled if compiled.is_file() else WORK / 'site' / relative)

    def list_directory(self, _path):
        self.send_error(404)
        return None

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

if __name__ == '__main__':
    if not ENTRY.is_file():
        raise SystemExit('Build handoffs/game628-weather-work before starting the server.')
    handler = partial(WeatherPreview, directory=str(WORK))
    with ThreadingHTTPServer(('127.0.0.1', 19014), handler) as server:
        print('http://127.0.0.1:19014/prototype?scene=reference-walk', flush=True)
        server.serve_forever()
