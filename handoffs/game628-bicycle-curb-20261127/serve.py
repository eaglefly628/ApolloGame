"""Run the isolated bicycle candidate with the existing street assets."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
import sys
import json
from io import BytesIO

HERE = Path(__file__).resolve().parent
WALK = HERE.parent / "game628-player-foot-ik-v1"
ROAD = HERE.parent / "game628-bicycle-road-20261126"
RUN = HERE.parent / "game628-player-run-20261126"
sys.path.insert(0, str(WALK))
from serve import Preview  # noqa: E402

class BicyclePreview(Preview):
    build = HERE / "build"
    routes = {
        "/scenes/crowd-street.json": ROAD / "crowd-street.json",
        "/stream-index.json": ROAD / "stream-index.json",
        "/art/rideable/bicycle.glb": ROAD / "bicycle.glb",
        "/art/reference-rebuild-20261120/scene/street-reference-v4.glb": ROAD / "storefronts/street-core.glb",
        "/art/street-performers/traveler-martial-preview.glb": RUN / "traveler-run.glb",
    }

    def send_head(self):
        if self.path.split("?", 1)[0] == "/scenes/crowd-street.json":
            scene = json.loads((ROAD / "crowd-street.json").read_text())
            rules = json.loads((HERE / "road.json").read_text())
            scene["manifest"]["entities"]["player"]["Bounds"]["maxY"] = rules["sidewalkEdge"]
            data = json.dumps(scene).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            return BytesIO(data)
        return super().send_head()

    def translate_path(self, url):
        path = url.split("?", 1)[0]
        if path in self.routes:
            return str(self.routes[path])
        if path.startswith("/blocks/") or path.startswith("/art/road-stores/"):
            name = path.rsplit("/", 1)[-1]
            if name and name not in {".", ".."}:
                folder = "blocks" if path.startswith("/blocks/") else "storefronts"
                return str(ROAD / folder / name)
        return super().translate_path(url)

if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 20872), partial(BicyclePreview, directory=str(WALK))) as server:
        print("Game 628 http://127.0.0.1:20872/", flush=True)
        server.serve_forever()
