"""Own a fresh loopback replica set for the existing integration suites."""
import argparse
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
import sys
from pymongo import MongoClient

p=argparse.ArgumentParser()
p.add_argument('--backend', required=True, type=Path)
p.add_argument('--mongod', default='mongod')
a=p.parse_args()
root=Path(__file__).resolve().parent.parent
out=root/'qa/results'; out.mkdir(parents=True,exist_ok=True)
with socket.socket() as probe:
    probe.bind(('127.0.0.1',0)); port=probe.getsockname()[1]
with tempfile.TemporaryDirectory(prefix='gausatva-qa-mongo-') as data:
    log=(out/'replica-mongod.log').open('w')
    process=subprocess.Popen([a.mongod,'--dbpath',data,'--bind_ip','127.0.0.1','--port',str(port),'--replSet','qa-isolated','--nounixsocket'],stdout=log,stderr=subprocess.STDOUT)
    uri=f'mongodb://127.0.0.1:{port}/?replicaSet=qa-isolated'
    client=MongoClient(f'mongodb://127.0.0.1:{port}/?directConnection=true',serverSelectionTimeoutMS=500)
    try:
        for _ in range(40):
            if process.poll() is not None: raise RuntimeError('Temporary mongod failed; see replica-mongod.log')
            try: client.admin.command('ping'); break
            except Exception: time.sleep(.25)
        else: raise RuntimeError('Temporary mongod did not start')
        client.admin.command('replSetInitiate',{'_id':'qa-isolated','members':[{'_id':0,'host':f'127.0.0.1:{port}'}]})
        for _ in range(80):
            if client.admin.command('hello').get('isWritablePrimary'): break
            time.sleep(.25)
        else: raise RuntimeError('No temporary primary')
        env={k:v for k,v in os.environ.items() if k in {'PATH','HOME','TMPDIR'}}
        env.update(PYTHONPATH=str(root/'qa')+os.pathsep+str(a.backend.resolve()),PYTHONDONTWRITEBYTECODE='1',PYTEST_DISABLE_PLUGIN_AUTOLOAD='1',QA_MONGO_PORT=str(port),QA_MONGO_URL=uri,MONGO_URL=uri,DB_NAME='qa_unused',SECRET_KEY='qa-only-secret',RUN_LOCAL_BOTTLE_TESTS='1')
        result=subprocess.run([sys.executable,'-m','pytest','-p','replica_guard','-p','no:cacheprovider',str(root/'qa/replica/test_p0.py'),'tests/test_bottle_deposit_integration.py','tests/test_bottle_review_flow.py','-q','--junitxml='+str(out/'replica.xml')],cwd=a.backend,env=env,capture_output=True,text=True,timeout=180)
        (out/'replica-tests.log').write_text(result.stdout+result.stderr)
        print(result.stdout[-5000:]); code=result.returncode
    finally:
        client.close(); process.terminate()
        try: process.wait(timeout=15)
        except subprocess.TimeoutExpired: process.kill(); process.wait()
        log.close()
sys.exit(code)
