import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('STUDIO_BROWSER','/usr/bin/chromium'),args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 t=b.new_page()
 t.set_default_timeout(7000)
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 url=os.getenv('STUDIO_URL','http://127.0.0.1:8080/')
 print('Checking',url)
 response=t.goto(url,wait_until='networkidle',timeout=60000)
 assert response.ok and t.url==url, (response.status,t.url)

 t.wait_for_function("typeof document.getElementById('record').onclick==='function'")
 t.click('#record')
 t.wait_for_selector('#stopRecording')
 t.wait_for_timeout(700)
 t.click('#record')
 t.wait_for_selector('#advance:enabled')
 t.click('#next')
 t.click('#prev')
 t.click('#advance')
 t.click('#prev')
 t.wait_for_selector('#review:enabled')
 t.evaluate("document.querySelector('#player').play()")
 t.wait_for_function("document.querySelector('#player').currentTime > 0")
 print('Recorded, saved, navigated back and played the saved clip')
 t.click('#review')
 t.wait_for_selector('#status:text("Reviewed")')
 t.click('#tools summary >> nth=0')
 with t.expect_download() as d:t.click('#mix')
 print(d.value.suggested_filename)
 for width in [320,390,768,1280]:
  t.set_viewport_size({'width':width,'height':800})
  assert t.evaluate('document.body.scrollWidth')<=width
 t.select_option("#origin","demo")
 with t.expect_download() as demo:t.click("#oneMix")
 assert demo.value.path().stat().st_size>100000
 t.click('#single')
 t.click('#hold')
 t.click('#playlistOptions summary')
 t.click('#halt')
 t.wait_for_selector('#playing',state='hidden')
 t.click('#playlistOptions summary')
 t.select_option("#origin","saved")
 t.click('aside summary')
 with t.expect_download() as z:
  t.click('#bhaasa')
 other=b.new_page()
 other.goto(t.url,wait_until='networkidle')
 other.set_input_files('#archive',z.value.path())
 other.wait_for_selector('#status:text("Saved")',timeout=5000)
 other.close()
 t.click('#splitter summary')
 t.set_input_files('#track-file',demo.value.path())
 t.fill('#gap','5')
 t.click('#detect')
 t.wait_for_selector('.segment')
 t.click('[data-edit="split"] >> nth=0')
 assert t.locator('.segment').count()==2
 t.click('#undo')
 assert t.locator('.segment').count()==1
 for lang in ['fr','ml']:
  t.select_option('#lang',lang)
  for btn in t.locator('#groups button').all():
   btn.click()
   t.select_option('#voices','en-female')
   assert 'ENGLISH' in t.inner_text('#voice')
  for mode in ['practice','asr','ocr','mt','speech']:t.click('#'+mode)
 t.wait_for_function('navigator.serviceWorker.ready.then(()=>true)',timeout=60000)
 t.context.set_offline(True)
 t.reload()
 t.wait_for_selector('#status:text("Reviewed")')
 import json,zipfile
 t.evaluate("document.querySelector('#files').open=true")
 with t.expect_download() as export:
  t.click('#timeline')
 with zipfile.ZipFile(export.value.path()) as bundle:
  assert bundle.namelist()==['timeline.json']
  course=json.loads(bundle.read('timeline.json'))
  assert course['lang']=='ml' and course['entries'][0]['comparisons']['deva']
 assert not errors, errors
 print('Studio browser checks passed')
