"""Serve docs on loopback. Speech is intercepted before any provider request."""
import json,shutil,os
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright,expect
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory='docs'))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=b.new_page()
    p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    p.goto(url+'production.html')
    p.wait_for_selector('#rows article')
    for lang in ['fr','ml']:
        p.select_option('#lang',lang)
        for width in [360,768,1280]:
            p.set_viewport_size({'width':width,'height':740})
            assert p.evaluate('document.body.scrollWidth<=innerWidth')
    p.click('details summary')
    p.check('#known input[value=deva]')
    expect(p.locator('article').nth(1)).to_contain_text('Devanagari')
    p.get_by_text('Edit',exact=True).first.click()
    p.fill('textarea','Testing saved introduction')
    p.get_by_text('Apply',exact=True).click()
    p.reload()
    expect(p.locator('article').first).to_contain_text('Testing saved introduction')
    p.select_option('#preset','immersion')
    expect(p.locator('article').first).to_contain_text('Listen')
    expect(p.locator('#rows')).not_to_contain_text('Testing saved introduction')
    p.select_option('#plays','3')
    p.select_option('#swap','alternate')
    expect(p.locator('article').nth(1)).to_contain_text('Kore')
    p.reload()
    expect(p.locator('#plays')).to_have_value('3')
    expect(p.locator('#swap')).to_have_value('alternate')
    p.select_option('#swap','same')
    p.select_option('#preset','standard')
    expect(p.locator('article').first).to_contain_text('Testing saved introduction')
    p.click('#preview')
    p.click('#stop')
    expect(p.locator('#stop')).to_be_disabled()
    # Manual narration works without a provider and must start unreviewed.
    import io,wave
    wav=io.BytesIO()
    with wave.open(wav,'wb') as w:
        w.setparams((2,2,48000,0,'NONE','none'))
        w.writeframes(bytes(4800*4))
    with p.expect_file_chooser() as chooser:
        p.get_by_text('Add WAV',exact=True).nth(1).click()
    chooser.value.set_files({'name':'private-test.wav','mimeType':'audio/wav','buffer':wav.getvalue()})
    expect(p.locator('article').nth(1)).to_contain_text('draft')
    expect(p.locator('#prepare')).to_be_disabled()
    p.click('#generate')
    expect(p.locator('#status')).to_contain_text('Save Firebase')
    p.evaluate("""async()=>{
      const {firebaseClient,pcmToWav}=await import('./firebase-client.js')
      localStorage.setItem('bhaasa.studio.firebase.web.v1',JSON.stringify({apiKey:'fixture',siteKey:'fixture'}))
      window.calls=[]
      firebaseClient.speech=async(text,{voice,signal})=>{
        calls.push([text,voice])
        if(calls.length===2)await new Promise(resolve=>signal.addEventListener('abort',resolve))
        return pcmToWav([{inlineData:{mimeType:'audio/L16;rate=24000',data:btoa(String.fromCharCode(0).repeat(4800))}}])
      }
    }""")
    p.click('#generate')
    p.wait_for_function('calls.length===2')
    p.click('#stop')
    expect(p.locator('article').first).to_contain_text('draft')
    p.click('#generate')
    expect(p.locator('#status')).to_have_text('Generation complete. Listen to the drafts before marking them reviewed.',timeout=30000)
    assert p.evaluate("calls.filter(([text])=>text==='Testing saved introduction').length===1")
    p.get_by_text('Preview line',exact=True).first.click()
    expect(p.locator('#status')).to_have_text('Preview complete.')
    p.get_by_text('Mark reviewed',exact=True).first.click()
    expect(p.locator('article').first).to_contain_text('Undo review')
    p.reload()
    expect(p.locator('article').first).to_contain_text('Undo review')
    expect(p.locator('#prepare')).to_be_disabled()
    review=p.get_by_text('Mark reviewed',exact=True)
    while review.count():
        before=review.count()
        review.first.click()
        p.wait_for_function("n=>[...document.querySelectorAll('button')].filter(b=>b.textContent==='Mark reviewed').length<n",arg=before)
    p.click('#prepare')
    expect(p.locator('#downloads audio')).to_be_visible()
    with p.expect_download() as package:
        p.locator('#downloads a').first.click()
    import zipfile
    with zipfile.ZipFile(package.value.path()) as z:
        meta=json.loads(z.read('chapters.json'))
        assert meta['lang']=='ml' and len(meta['tracks'])==1
        assert z.read('ml-001.wav').startswith(b'RIFF')
        assert b'fixture' not in z.read('chapters.json')
    render=p.get_by_text("Render lesson video",exact=True)
    render.click()
    p.click("#stop")
    expect(render).to_be_enabled()
    render.click()
    expect(p.locator("#downloads video")).to_be_visible(timeout=120000)
    with p.expect_download() as movie:
        p.get_by_text("Download video",exact=False).first.click()
    if os.getenv("EXPORT_TEST_VIDEO"):
        movie.value.save_as(os.environ["EXPORT_TEST_VIDEO"])
    if os.getenv('EXPORT_TEST_ZIP'):
        package.value.save_as(os.environ['EXPORT_TEST_ZIP'])
    p.select_option('#english','male')
    expect(p.locator('#downloads a')).to_have_count(0)
    expect(p.locator('article').first).to_contain_text('missing')
    p.select_option('#english','female')
    with p.expect_download() as download:
        p.click('#export')
    script=json.loads(download.value.path().read_text())
    assert script['cues'][0]['status']=='reviewed'
    assert 'fixture' not in json.dumps(script)
    # Approved audio replaces only exact matches, including the repeat.
    p.select_option('#collection','ml-script')
    p.evaluate('''async()=>{
      const {slots}=await import('./collections.js')
      const {approvedPack}=await import('./approved-pack.js')
      const {pcmToWav}=await import('./firebase-client.js')
      const jobs=slots(await (await fetch('data.json')).json(),'ml-script')
      const j=jobs[0]
      const blob=pcmToWav([{inlineData:{mimeType:'audio/L16;rate=24000',data:btoa(String.fromCharCode(0).repeat(4800))}}])
      const pack=await approvedPack([{itemId:j.id,text:j.text,section:j.section,language:j.languageCode,
        gender:j.gender,scope:j.scope,provider:'studio',voice:j.voice,model:'manual',mime:'audio/wav',
        blob,review:{status:'approved'}}],jobs)
      const t=new DataTransfer()
      t.items.add(new File([pack],'test.zip'))
      const el=document.querySelector('#pack')
      el.files=t.files
      el.dispatchEvent(new Event('change'))
    }''')
    expect(p.locator('article small').filter(has_text='approved')).to_have_count(2)
    p.select_option('#target','female')
    expect(p.locator('article small').filter(has_text='approved')).to_have_count(0)
    p.select_option('#scope','all')
    expect(p.locator('#title')).to_have_text('Entire course')
    assert not errors,errors
    print('Production workflow passed')
server.shutdown()
