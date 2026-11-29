"""G628-PLAYER-FOOT-IK, a local copy of the guest entry with an isolated street build."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
SHELL = HERE / "shell-snapshot"
CROWD = HERE / "crowd-snapshot"
BUILD = HERE / "build-authored-walk"


class Preview(SimpleHTTPRequestHandler):
    touchdown = False
    inspect_feet = False
    inspection_recording = "example.json"
    build = BUILD
    evidence = "touchdown-candidate/verification.json"

    def translate_path(self, path):
        relative = Path(super().translate_path(path)).relative_to(HERE)
        if self.inspect_feet:
            if relative == Path("."):
                return str(HERE / "foot-inspector" / "index.html")
            if relative == Path("play"):
                return str(SHELL / "index.html")
            if relative == Path("foot-inspector/example.json"):
                return str(HERE / "foot-inspector" / self.inspection_recording)
            if relative.parts and relative.parts[0] == "foot-inspector":
                return str(HERE / relative)
        if self.touchdown and relative == Path("art/street-performers/traveler-martial-preview.glb"):
            return str(HERE / "touchdown-candidate" / relative.name)
        if self.touchdown and relative == Path("qa/player-foot-ik-version.json"):
            return str(HERE / self.evidence)
        if relative == Path("."):
            return str(SHELL / "index.html")
        if relative == Path("qa/player-foot-ik-version.json"):
            return str(HERE / "authored-walk-version.json")
        if relative == Path("prototype"):
            return str(self.build / "index.html")
        for root in (self.build, CROWD, SHELL):
            candidate = root / relative
            if candidate.is_file():
                return str(candidate)
        return str(self.build / relative)

    def list_directory(self, path):
        self.send_error(404)
        return None


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--touchdown", action="store_true", help="Serve the precomputed touchdown candidate on 18863")
    modes.add_argument("--transitions", action="store_true", help="Serve the start/stop candidate on 18864")
    modes.add_argument("--heel-contact", action="store_true", help="Serve the heel-contact candidate on 18865")
    modes.add_argument("--heel-first", action="store_true", help="Serve the heel-first touchdown candidate on 18866")
    modes.add_argument("--recovery-step", action="store_true", help="Serve the recover-step candidate on 18867")
    modes.add_argument("--balanced-stop", action="store_true", help="Serve the balanced-stop candidate on 18868")
    modes.add_argument("--ground-contact-light", action="store_true", help="Serve the contact-light candidate on 18869")
    modes.add_argument("--foot-inspector", action="store_true", help="Serve the frame-by-frame foot inspector on 18871")
    modes.add_argument("--independent-feet", action="store_true", help="Serve independent foot contacts on 19728")
    modes.add_argument("--right-heel-first", action="store_true", help="Serve the right heel revision on 19785")
    modes.add_argument("--continuous-landing", action="store_true", help="Serve the continuous landing revision on 20865")
    modes.add_argument("--monotone-landing", action="store_true", help="Serve the per-frame landing clamp on 20866")
    modes.add_argument("--sole-edge", action="store_true", help="Serve the shallower shoe sole bevel on 20867")
    args = parser.parse_args()
    Preview.touchdown = any(vars(args).values())
    port = 18863 if args.touchdown else 18861
    if args.transitions:
        port = 18864
        Preview.build = HERE / "build-transition-walk"
        Preview.evidence = "transition-candidate/verification.json"
    if args.heel_contact:
        port = 18865
        Preview.build = HERE / "build-heel-contact"
        Preview.evidence = "transition-candidate/heel-verification.json"
    if args.heel_first:
        port = 18866
        Preview.build = HERE / "build-heel-first"
        Preview.evidence = "transition-candidate/heel-first-verification.json"
    if args.recovery_step:
        port = 18867
        Preview.build = HERE / "build-recovery-step"
        Preview.evidence = "transition-candidate/recovery-step-verification.json"
    if args.balanced_stop:
        port = 18868
        Preview.build = HERE / "build-balanced-stop"
        Preview.evidence = "transition-candidate/balanced-stop-verification.json"
    if args.ground_contact_light:
        port = 18869
        Preview.build = HERE / "build-ground-contact-light"
        Preview.evidence = "transition-candidate/ground-contact-light-verification.json"
    if args.foot_inspector:
        port = 18871
        Preview.build = HERE / "build-foot-inspector"
        Preview.evidence = "transition-candidate/ground-contact-light-verification.json"
        Preview.inspect_feet = True
    if args.independent_feet:
        port = 19728
        Preview.build = HERE / "build-independent-feet-v2"
        Preview.evidence = "transition-candidate/independent-feet-verification.json"
        Preview.inspect_feet = True
        Preview.inspection_recording = "independent-example-v2.json"
    if args.right_heel_first:
        port = 19785
        Preview.build = HERE / "build-right-heel-first"
        Preview.evidence = "transition-candidate/right-heel-first-verification.json"
        Preview.inspect_feet = True
        Preview.inspection_recording = "right-heel-first-example.json"
    if args.continuous_landing:
        port = 20865
        Preview.build = HERE / "build-continuous-landing"
        Preview.evidence = "transition-candidate/continuous-landing-verification.json"
        Preview.inspect_feet = True
        Preview.inspection_recording = "continuous-landing-example.json"
    if args.monotone_landing:
        port = 20866
        Preview.build = HERE / "build-monotone-landing"
        Preview.evidence = "transition-candidate/monotone-landing-verification.json"
        Preview.inspect_feet = True
        Preview.inspection_recording = "monotone-landing-example.json"
    if args.sole_edge:
        port = 20867
        Preview.build = HERE / "build-sole-edge"
        Preview.inspect_feet = True
        Preview.inspection_recording = "sole-edge-example.json"
        Preview.evidence = "transition-candidate/sole-edge-verification.json"
    handler = partial(Preview, directory=str(HERE))
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"Game 628 http://127.0.0.1:{port}/", flush=True)
        server.serve_forever()
