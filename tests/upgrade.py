"""Upgrade a disposable browser from the last learner-built Studio on the same origin."""
import json
import os
import sys
import threading
import zipfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from mock_gateway import MOCK, connect

root = Path(sys.argv[1]).resolve()
assert 'contract' not in json.loads((root/'data.json').read_text())

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=root,**kwargs)
    def log_message(self,*args):
        pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'

def record(t):
    t.click('#record')
    t.wait_for_selector('#stopRecording')
    t.wait_for_timeout(900)
    t.click('#stopRecording')
    t.wait_for_selector('#advance:enabled')

def verify(t):
    expect(t.locator('#status')).to_have_text('Reviewed')
    expect(t.locator('#version option')).to_have_count(1)
    t.evaluate('document.querySelector("#player").play()')
    t.wait_for_function('document.querySelector("#player").currentTime>0')

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('STUDIO_BROWSER','/usr/bin/chromium'),
        args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    t=b.new_page(service_workers='block')
    t.add_init_script(MOCK)
    t.on('dialog',lambda d:d.accept())
    t.goto(url)
    t.wait_for_selector('#generation')
    connect(t)
    t.evaluate("outcomes.push('hold')")
    t.click('#missing')
    t.wait_for_function('calls.length===1')
    record(t)
    t.click('#save')
    t.wait_for_selector('#review:enabled')
    t.click('#review')
    expect(t.locator('#status')).to_have_text('Reviewed')
    t.click('#suspend')
    t.evaluate('releaseJob()')
    t.wait_for_selector('#resume:enabled')
    verify(t)
    with t.expect_download() as download:
        t.click('#individual')
    old=download.value.path()
    with zipfile.ZipFile(old) as z:
        assert 'fingerprint' not in json.loads(z.read('work.json'))
    t.click('#next')
    record(t)
    t.click('#mt')
    t.fill('#response','legacy draft')
    t.click('#next')
    root=Path('docs').resolve()
    t.reload(wait_until='networkidle')
    assert t.evaluate("fetch('data.json').then(r=>r.json()).then(d=>d.contract.schemaVersion)") == 1
    verify(t)
    t.wait_for_selector('#resume:enabled')
    assert t.evaluate('calls.length')==0
    t.click('#pendingTakes')
    t.wait_for_selector('#advance:enabled')
    t.click('#mt')
    expect(t.locator('#response')).to_have_value('legacy draft')
    fresh=b.new_page(service_workers='block')
    fresh.goto(url)
    fresh.wait_for_selector('#generation')
    fresh.set_input_files('#archive',old)
    verify(fresh)
    with fresh.expect_download() as download:
        fresh.click('#individual')
    with zipfile.ZipFile(download.value.path()) as z:
        assert json.loads(z.read('work.json'))['storageVersion']==1
    print('Same-origin upgrade and legacy import passed for recordings, approvals, drafts, versions and pending queue.')
    b.close()
server.shutdown()
