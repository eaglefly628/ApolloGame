"""Write the weather candidate identity from the actual Vite output."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parent
dist = root / 'dist'
if not (dist / 'play.html').is_file():
    raise SystemExit('Build the weather preview before fingerprinting.')
files = {
    path.relative_to(dist).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
    for path in sorted(dist.rglob('*'))
    if path.is_file() and path.name != 'build-info.json'
}
identity = hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()
record = {
    'buildId': 'G628-FIRST-WEEK-WEATHER-' + identity[:16],
    'baseBuildId': 'G628-HOME-PLACEMENT-d8929a37e6d23a17',
    'files': files,
}
for path in (root / 'build-info.json', dist / 'build-info.json'):
    path.write_text(json.dumps(record, indent=2) + '\n', encoding='utf-8')
print(record['buildId'])
