"""Read back the audio whitelist and the unchanged 20960 masters from HTTP."""
import hashlib
import json
from pathlib import Path
import sys
from urllib.parse import quote
from urllib.request import ProxyHandler, build_opener

HERE = Path(__file__).resolve().parent
candidate = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:20963/'
reference = sys.argv[2] if len(sys.argv) > 2 else 'http://127.0.0.1:20960/'
opener = build_opener(ProxyHandler({}))


def fetch(origin, path):
    with opener.open(origin.rstrip('/') + '/' + quote(path), timeout=30) as response:
        return response.read()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def main():
    build = json.loads(fetch(candidate, 'build-info.json'))
    previous = json.loads(fetch(reference, 'build-info.json'))
    if previous['buildId'] != build['audioReference']:
        raise ValueError('20960 reference build differs')
    verified = []
    for asset in json.loads((HERE / 'audio-assets.json').read_text())['assets']:
        route = asset['path'].removeprefix('public/')
        data = fetch(candidate, route)
        checksum = digest(data)
        if (checksum, len(data)) != (asset['sha256'], asset['bytes']) or checksum != build['files'][route]:
            raise ValueError(f'Candidate audio does not match whitelist: {route}')
        row = {'path':route,'sha256':checksum,'bytes':len(data)}
        if '/bank-hospital-20261201/' in route:
            if digest(fetch(reference, route)) != checksum:
                raise ValueError(f'20960 original master differs: {route}')
            row['sameBytesAs20960'] = True
        verified.append(row)
    route='games/game628/audio/AUDIO-CREDITS.md'
    if digest(fetch(candidate, route)) != digest((HERE / 'AUDIO-CREDITS.md').read_bytes()):
        raise ValueError('Audio attribution differs')
    print(json.dumps({'build':build['buildId'],'reference':previous['buildId'],'verified':verified},indent=2))


if __name__ == '__main__':
    main()
