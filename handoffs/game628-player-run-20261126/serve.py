"""Serve the isolated run candidate with the approved walk preview's snapshots."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
WALK = HERE.parent / "game628-player-foot-ik-v1"
sys.path.insert(0, str(WALK))
from serve import Preview  # noqa: E402


class RunPreview(Preview):
    inspect_feet = True
    build = HERE / "build"

    def translate_path(self, url):
        path = url.split("?", 1)[0]
        if path == "/":
            return str(WALK / "shell-snapshot/index.html")
        if path == "/inspect":
            return str(WALK / "foot-inspector/index.html")
        if path == "/foot-inspector/example.json":
            return str(HERE / "run-frames.json")
        if path == "/art/street-performers/traveler-martial-preview.glb":
            return str(HERE / "traveler-run.glb")
        return super().translate_path(url)


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 20868), partial(RunPreview, directory=str(WALK))) as server:
        print("Game 628 http://127.0.0.1:20868/", flush=True)
        server.serve_forever()
