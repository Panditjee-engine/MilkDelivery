"""Generate static inventory and explicitly unexecuted test obligations."""
import argparse
import ast
import csv
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--backend', type=Path, required=True)
p.add_argument('--web', type=Path, required=True)
p.add_argument('--mobile', type=Path, required=True)
a = p.parse_args()
out = Path(__file__).resolve().parent.parent / 'docs/testing'
out.mkdir(parents=True, exist_ok=True)
headers = ['Test Case ID','Module and Submodule','Test Scenario','Test Description','Preconditions','Test Steps','Test Data','Expected Result','Actual Result','Priority','Severity','Test Type','Execution Status','Remarks']
rows, apis = [], []
inventory = []
operations = []
for folder in ['core','models','routes']:
    for file in sorted((a.backend/folder).rglob('*.py')):
        tree = ast.parse(file.read_text())
        module = str(file.relative_to(a.backend))
        inventory.append(module)
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                target = node.func.value
                if isinstance(target, ast.Attribute) and isinstance(target.value, ast.Name) and target.value.id == 'db':
                    operations.append([module, node.lineno, target.attr, node.func.attr])
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)): continue
            for dec in node.decorator_list:
                if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute) and dec.func.attr in ['get','post','put','patch','delete'] and dec.args and isinstance(dec.args[0], ast.Constant):
                    endpoint = f'{dec.func.attr.upper()} {dec.args[0].value}'
                    for kind, expected in [('Positive','Authorized valid request returns documented schema and consistent side effects'),('Security','Unauthenticated, forbidden role and foreign-farm requests disclose no records and cause no writes'),('Negative','Invalid payload returns a controlled 4xx without partial writes')]:
                        apis.append([f'API-{len(apis)+1:04}',module,endpoint,kind+' endpoint contract','Synthetic fixtures; mocked external services',f'Call handler {node.name}; verify response, database effects and audit','Owner A, owner B, assigned/unassigned users; invalid and boundary payloads',expected,'NOT_TESTED','P1','High',kind,'NOT_TESTED','Static decorator path; verify router mount prefix and requirements before execution'])
        rows.append([f'MOD-{len(rows)+1:04}',module,'Module regression','Validate contracts, errors and dependencies','Isolated fixtures','Review public functions; exercise valid/invalid inputs, failure and retry','Synthetic only','Documented invariants preserved','NOT_TESTED','P1','High','Unit/Integration','NOT_TESTED','Inventory obligation; not automated assertion coverage'])
for label, root in [('Web',a.web/'src'),('Mobile/app',a.mobile/'app'),('Mobile/src',a.mobile/'src')]:
    for file in sorted(root.rglob('*')):
        if file.suffix not in ['.js','.jsx','.ts','.tsx']: continue
        module = f'{label}/{file.relative_to(root)}'
        inventory.append(module)
        rows.append([f'UI-{len(rows)+1:04}',module,'Role-based screen journey','Navigation, loading, empty, error, validation and responsive layout','Synthetic authenticated role; API fixtures','Open screen; complete primary action; retry offline; verify denied-role route and keyboard navigation','Small/large viewport, missing names, long labels, zero records','No overflow or unauthorized data; feedback and recovery work','NOT_TESTED','P1','High','UI/E2E/Network','NOT_TESTED','Native iOS/Android checks required for mobile'])
def write(name, fields, data):
    with (out/name).open('w',newline='') as f:
        w=csv.writer(f); w.writerow(fields); w.writerows(data)
write('TEST_CASES.csv',headers,rows)
write('DATABASE_OPERATIONS.csv',['Module','Line','Collection','Operation'],operations)
write('API_TEST_CASES.csv',headers,apis)
write('SECURITY_TEST_CASES.csv',headers,[r for r in apis if r[11]=='Security'])
write('REQUIREMENT_TRACEABILITY_MATRIX.csv',['Requirement','Source','Test Case','Status'],[[r[2],r[1],r[0],r[12]] for r in rows+apis])
(out/'MODULE_INVENTORY.md').write_text('# Static Module Inventory\n\n'+'\n'.join('- '+m for m in inventory)+'\n')
print(f'{len(inventory)} source modules/screens; {len(rows)} module/UI obligations; {len(apis)} API cases')
