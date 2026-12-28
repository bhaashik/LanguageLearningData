"""Approve disposable WAVs and inspect local exports. No publishing credentials."""
import io
import json
import os
import wave
import zipfile
from playwright.sync_api import sync_playwright, expect

url=os.getenv('STUDIO_URL','http://127.0.0.1:3483/')
def save(page,value):
    buf=io.BytesIO()
    with wave.open(buf,'wb') as f:
        f.setparams((1,2,24000,0,'NONE',''))
        f.writeframes(bytes([value,0])*12000)
    page.set_input_files('#file',dict(name='clip.wav',mimeType='audio/wav',buffer=buf.getvalue()))
    page.click('#save')
    page.wait_for_selector('#review:enabled')
    page.click('#review')
    expect(page.locator('#status')).to_have_text('Reviewed')

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('STUDIO_BROWSER','/usr/bin/chromium'))
    for group in ['ml-phonetics','fr-words','ml-numbers']:
        ctx=browser.new_context(viewport=dict(width=390,height=844))
        t=ctx.new_page()
        t.goto(url+'#'+group)
        t.wait_for_selector('#generation')
        save(t,1)
        t.click('#next')
        save(t,2)
        review=ctx.new_page()
        review.goto(t.locator('#approvalLink').evaluate('a=>a.href'))
        review.click('#studio')
        expect(review.locator('#count')).to_contain_text('0 approved')
        expect(review.locator('#export')).to_be_disabled()
        assert review.is_visible('summary')==(group=='ml-phonetics')
        review.click('#approve')
        review.click('#reject')
        expect(review.locator('#count')).to_contain_text('1 approved · 1 rejected')
        with review.expect_download() as d:
            review.click('#export')
        with zipfile.ZipFile(d.value.path()) as z:
            manifest=json.loads(z.read('manifest.json'))
            assert manifest['approval']==group+'-v1'
            assert len(manifest['clips'])==1 and len(z.namelist())==2
            assert z.read(manifest['clips'][0]['path'])[44:]==bytes([1,0])*12000
        assert review.evaluate('document.documentElement.scrollWidth<=innerWidth')
        t.click('#prev')
        t.wait_for_selector('#player')
        save(t,3)
        review.click('#export')
        expect(review.locator('#message')).to_contain_text('saved take changed')
        review.click('#studio')
        expect(review.locator('#count')).to_contain_text('0 approved · 1 rejected')
        ctx.close()
        print(group,'approved-only export and stale recording guards passed')
    browser.close()
