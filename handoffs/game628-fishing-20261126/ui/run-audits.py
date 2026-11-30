"""Run the repository UI audit in this handoff's isolated temporary directory."""
import json
import os
import subprocess
from pathlib import Path

repo = Path(__file__).resolve().parents[3]
ui = Path(__file__).resolve().parent
out = ui / 'evidence-20261128'
out.mkdir(exist_ok=True)
cases = [(1060, 760, 'fight-ready'), (390, 844, 'catch'), (320, 568, 'escape')]
results = []
for theme in ['game628-brocade', 'daylight']:
    for width, height, phase in cases:
        label = f'{theme}-{width}x{height}-{phase}'
        env = {**os.environ,
               'VITE_FISHING_UI_THEME': theme, 'VITE_FISHING_UI_PHASE': phase,
               'FISHING_AUDIT_OUTPUT': str(out / label)}
        command = ['node', str(ui / 'audit-run.mjs'), str(ui / 'ui.audit.ts'), '--w', str(width), '--h', str(height)]
        result = subprocess.run(command, cwd=repo, env=env, text=True, capture_output=True)
        (out / (label + '.log')).write_text(result.stdout + result.stderr)
        results.append({'label': label, 'exitCode': result.returncode, 'command': command})
        print(label, result.returncode, flush=True)
        if result.returncode:
            print(result.stdout + result.stderr, flush=True)
(out / 'summary.json').write_text(json.dumps({'cases': results, 'passed': all(r['exitCode'] == 0 for r in results)}, indent=2) + '\n')
raise SystemExit(0 if all(r['exitCode'] == 0 for r in results) else 1)
