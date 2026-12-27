"""Exercise the deployed UI with a synthetic gateway. No outgoing model calls."""
import os
from playwright.sync_api import sync_playwright

URL = os.getenv('STUDIO_URL', 'http://127.0.0.1:8080/')
MOCK = """
const originalFetch = window.fetch
window.calls = []
window.outcomes = []
window.fetch = async (url, options) => {
 if (!String(url).startsWith('https://fixture.invalid/')) return originalFetch(url, options)
 if (options.headers.Authorization !== 'Bearer fixture-token') return new Response('', {status:401})
 if (url.endsWith('/status')) return Response.json({model:'test-model',rpm:60})
 calls.push(JSON.parse(options.body))
 const result = outcomes.shift()
 if (result === 'hold') await new Promise((resolve,reject)=>{
   window.releaseJob=resolve
   options.signal.addEventListener('abort',()=>reject(options.signal.reason))
 })
 if (result === 429) return new Response('',{status:429,headers:{'Retry-After':'1'}})
 const wav='UklGRigAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQQAAAAAAAAA'
 return Response.json({model:'test-model',wav:result==='invalid'?'aaaa':wav})
}
"""


def connect(t):
    t.click('#connect')
    t.fill('#url', 'https://fixture.invalid')
    t.fill('#token', 'fixture-token')
    t.fill('#rpm', '60')
    t.fill('#limit', '2')
    t.select_option('#wait', '0')
    t.click('#check')
    t.wait_for_selector('#checkResult:text("Connected")')


with sync_playwright() as p:
    browser = p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'], executable_path=os.getenv('STUDIO_BROWSER','/usr/bin/chromium'))
    ctx = browser.new_context()
    ctx.add_init_script(MOCK)
    errors = []
    ctx.on('weberror', lambda e: errors.append(str(e.error)))
    t = ctx.new_page()
    t.set_default_timeout(10000)
    t.on('dialog', lambda d: d.accept())
    t.goto(URL, timeout=60000)
    t.wait_for_selector('#generation')
    assert t.evaluate('calls.length') == 0
    connect(t)
    t.evaluate("outcomes.push('hold')")
    t.click('#missing')
    t.wait_for_function('calls.length === 1')
    t.click('#record')
    t.wait_for_selector('#record:text("Stop")')
    t.wait_for_timeout(800)
    t.click('#record')
    t.click('#save')
    t.wait_for_selector('#review:enabled')
    t.click('#review')
    t.wait_for_selector('#status:text("Reviewed")')
    t.select_option('#lang','fr')
    other = ctx.new_page()
    other.goto(URL, timeout=60000)
    connect(other)
    other.click('#generate')
    other.wait_for_selector('#notice:text("busy")')
    assert other.evaluate('calls.length') == 0
    other.close()
    t.click('#suspend')
    t.evaluate('releaseJob()')
    t.wait_for_selector('#resume:enabled')
    assert t.input_value('#lang') == 'fr'
    t.reload(timeout=60000)
    t.wait_for_selector('#resume:enabled')
    assert not t.input_value('#token') and t.evaluate('calls.length') == 0
    connect(t)
    t.evaluate('outcomes.push(429)')
    t.click('#resume')
    t.wait_for_function("document.querySelector('#meter').value===2")
    assert t.evaluate('calls.length') == 2
    assert t.inner_text('#status') == 'Reviewed'
    t.click('#versions summary')
    t.evaluate('''window.auditions=[];
      document.addEventListener("playing", e=>auditions.push(e.target.id),true)''')
    t.click('#listenCurrent')
    t.wait_for_function("auditions.includes('player')")
    t.click('#listenVersion')
    t.wait_for_function("auditions.includes('compare')")
    assert t.evaluate("document.querySelector('#player').paused")
    assert t.inner_text('#status') == 'Reviewed'
    t.click('#choose')
    t.wait_for_selector('#review:enabled')
    t.click('#review')
    t.wait_for_selector('#status:text("Reviewed")')
    t.evaluate("outcomes.push('invalid')")
    t.click('#generate')
    t.wait_for_selector('#retry:enabled')
    t.click('#retry')
    t.wait_for_function("document.querySelectorAll('#version option').length===3")
    assert t.inner_text('#status') == 'Reviewed'
    t.select_option('#lang','fr')
    t.select_option('#voices','en-female')
    t.evaluate("outcomes.push('hold')")
    t.click('#generate')
    t.wait_for_function("calls.at(-1).voice==='female'")
    t.click('#cancel')
    t.wait_for_selector('#retry:enabled')
    # A closed tab leaves an uncertain request. Never auto-retry it.
    t.evaluate("outcomes.push('hold')")
    t.click('#retry')
    t.wait_for_function('calls.length===6')
    t.reload(timeout=60000)
    t.wait_for_selector('#retry:enabled')
    assert t.evaluate('calls.length') == 0
    assert 'interrupted' in t.text_content('#historyList')
    with t.expect_download() as download:
        t.click('#individual')
    import zipfile
    archive = download.value.path()
    with zipfile.ZipFile(archive) as z:
        manifest = z.read('work.json')
        assert b'fixture-token' not in manifest
        assert len([n for n in z.namelist() if n.startswith('versions/')]) == 3
    fresh = browser.new_page()
    fresh.goto(URL, timeout=60000)
    fresh.wait_for_selector('#generation')
    fresh.set_input_files('#archive', archive)
    fresh.wait_for_function("document.querySelectorAll('#version option').length===3", timeout=10000)
    fresh.wait_for_selector('#status:text("Reviewed")')
    assert not errors, errors
    print('Speech queue passed · navigation, cross-tab lock, pause, reload, retry, approval protection and cancellation')
