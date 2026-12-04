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
        **{f"/art/rideable/{kind}.glb": HERE / f"art/{kind}.glb" for kind in ("ebike", "scooter")},
        "/art/reference-rebuild-20261120/scene/street-reference-v4.glb": ROAD / "storefronts/street-core.glb",
        "/art/street-performers/traveler-martial-preview.glb": RUN / "traveler-run.glb",
    }

    def send_head(self):
        if self.path.split("?", 1)[0] == "/scenes/crowd-street.json":
            scene = json.loads((ROAD / "crowd-street.json").read_text())
            rules = json.loads((HERE / "road.json").read_text())
            scene["manifest"]["entities"]["player"]["Bounds"]["maxY"] = rules["sidewalkEdge"]
            from copy import deepcopy
            entities = scene["manifest"]["entities"]
            for profile in json.loads((HERE / "vehicles.json").read_text())[1:]:
                vehicle = deepcopy(entities["shop-bicycle"])
                vehicle["Transform"].update(x=profile["x"], y=profile["z"])
                vehicle["Transform3D"].update(x=profile["x"], z=profile["z"], rotY=0 if profile["direction"]>0 else 3.141592653589793)
                vehicle["Shape"]["radius"] = profile["radius"]
                vehicle["Model3D"]["modelKey"] = profile["id"]
                entities[profile["id"]] = vehicle
                entities[profile["id"] + "-guide"] = {"Transform": deepcopy(vehicle["Transform"])}
                scene["assets"].append({"kind":"model","key":profile["id"],"src":f'/art/rideable/{profile["kind"]}.glb'})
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
    with ThreadingHTTPServer(("127.0.0.1", 21936), partial(BicyclePreview, directory=str(WALK))) as server:
        print("Game 628 http://127.0.0.1:21936/", flush=True)
        server.serve_forever()
