"""Run existing suites independently with an early network guard and JUnit output."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET

parser = argparse.ArgumentParser()
parser.add_argument('--backend', required=True, type=Path)
parser.add_argument('--python', required=True)
parser.add_argument('--coverage', action='store_true')
parser.add_argument('--coverage-path', type=Path)
args = parser.parse_args()
args.backend = args.backend.resolve()
if not list((args.backend / 'tests').glob('test_*.py')):
    parser.error('Backend tests missing')
root = Path(__file__).resolve().parent.parent
out = root / 'qa/results'
out.mkdir(parents=True, exist_ok=True)
env = {k: v for k, v in os.environ.items() if k in {'PATH', 'HOME', 'TMPDIR', 'SYSTEMROOT'}}
env.update(PYTHONPATH=str(root / 'qa') + os.pathsep + str(args.backend.resolve()), PYTHONDONTWRITEBYTECODE='1', PYTEST_DISABLE_PLUGIN_AUTOLOAD='1')
if args.coverage_path:
    env['PYTHONPATH'] += os.pathsep + str(args.coverage_path.resolve())
results = []
files = sorted((args.backend / 'tests').glob('test_*.py')) + sorted((root / 'qa/tests').glob('test_*.py'))
for index, path in enumerate(files):
    report = out / f'{index}-{path.stem}.xml'
    report.unlink(missing_ok=True)
    cmd = [args.python, '-m', 'pytest', '-p', 'offline_guard', '-p', 'no:cacheprovider', str(path), '-q', '--junitxml=' + str(report)]
    if args.coverage:
        cmd = [args.python, '-m', 'coverage', 'run', '--parallel-mode', '--source=core,models,routes', '-m'] + cmd[2:]
        env['COVERAGE_FILE'] = str(out / '.coverage')
    try:
        run = subprocess.run(cmd, cwd=args.backend, env=env, capture_output=True, text=True, timeout=120)
        (out / f'{index}-{path.stem}.log').write_text(run.stdout + run.stderr)
        counts = {'tests': 0, 'failures': 0, 'errors': 0, 'skipped': 0}
        if report.exists():
            for suite in ET.parse(report).getroot().iter('testsuite'):
                for key in counts: counts[key] += int(suite.get(key, 0))
        results.append({'suite': str(path), 'report': report.name, 'exit_code': run.returncode or (0 if counts['tests'] else 1), **counts})
    except subprocess.TimeoutExpired:
        results.append({'suite': str(path), 'exit_code': 124, 'status': 'TIMEOUT'})
    print(path.name, results[-1], flush=True)
(out / 'summary.json').write_text(json.dumps(results, indent=2))
if args.coverage:
    for command in [('combine', str(out)), ('xml', '-o', str(out / 'coverage.xml')), ('html', '-d', str(out / 'htmlcov'))]:
        subprocess.run([args.python, '-m', 'coverage', *command], cwd=args.backend, env=env, check=True)
sys.exit(1 if not files or any(r['exit_code'] for r in results) else 0)
