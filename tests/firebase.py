"""Exercise the real bundled Firebase SDK with local reCAPTCHA/App Check/AI fixtures.
No credentials, tokens, model requests or recordings are sent to live Google services.
"""
import base64
import json
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
BASE=os.environ.get('STUDIO_URL','http://127.0.0.1:8080/').rstrip('/')+'/'
WEB_KEY='AIzaPublicFirebaseWebKeyFixture'
SITE_KEY='6PublicEnterpriseWebsiteKeyFixture'
TOKEN=base64.urlsafe_b64encode(b'{"alg":"none"}').decode().rstrip('=')+'.'+base64.urlsafe_b64encode(b'{"iat":1794240000,"exp":4102444800}').decode().rstrip('=')+'.fixture'
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=os.environ.get('STUDIO_BROWSER') or shutil.which('chromium'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    context=browser.new_context(viewport={'width':834,'height':1194},service_workers='block')
    page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    calls=[];tokens=[];mode={'value':'ok'}
    def recaptcha(route):
        route.fulfill(content_type='application/javascript',body="window.grecaptcha={enterprise:{ready:cb=>cb(),render:(el,options)=>{window.__recaptchaCallback=options.callback;if(options.sitekey!=='"+SITE_KEY+"')throw Error('wrong public site key');options.callback();return 1;},execute:async()=> {window.__recaptchaCallback();return 'recaptcha-fixture'}}};")
    def appcheck(route):
        assert '1:1017562072235:web:e1ce9a61407ed034a263ee:exchangeRecaptchaEnterpriseToken' in route.request.url
        assert route.request.post_data_json['recaptcha_enterprise_token']=='recaptcha-fixture'
        tokens.append(route.request.url)
        route.fulfill(json={'token':TOKEN,'ttl':'3600s'},headers={'Access-Control-Allow-Origin':'*'})
    def ai(route):
        request=route.request
        if request.method=='OPTIONS':
            route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'});return
        assert request.headers['x-firebase-appcheck']==TOKEN
        assert request.headers['x-goog-api-key']==WEB_KEY
        assert '/projects/bhaashik-apps/' in request.url and '/publishers/google/models/' not in request.url
        data=request.post_data_json;calls.append({'url':request.url,'body':data})
        if mode['value']=='quota':route.fulfill(status=429,json={'error':{'message':'quota fixture','status':'RESOURCE_EXHAUSTED'}},headers={'Access-Control-Allow-Origin':'*'});return
        content=data['contents'][0]['parts']
        assert len(content)==1 and content[0]['text']==expected_prompt
        assert data['generationConfig']['responseModalities']==['AUDIO']
        assert data['generationConfig']['speechConfig']['voiceConfig']['prebuiltVoiceConfig']['voiceName']=='Kore'
        parts=[{'inlineData':{'mimeType':'audio/L16;codec=pcm;rate=24000','data':base64.b64encode(b'\0\0'*2400).decode()}}]
        route.fulfill(json={'candidates':[{'finishReason':'STOP','content':{'role':'model','parts':parts}}]},headers={'Access-Control-Allow-Origin':'*'})
    unexpected=[]
    def guard(route):
        if route.request.url.startswith(BASE) and route.request.method=='GET':
            return route.continue_()
        unexpected.append(route.request.url.split('?')[0])
        route.abort('blockedbyclient')
    page.route('**/*',guard)
    page.route('https://www.google.com/recaptcha/**',recaptcha)
    page.route('https://content-firebaseappcheck.googleapis.com/**',appcheck)
    page.route('https://firebasevertexai.googleapis.com/**',ai)
    # Catch unintended provider traffic instead of letting a test contact a live service.
    page.route('https://generativelanguage.googleapis.com/**',lambda route:(_ for _ in ()).throw(AssertionError('Gemini API must stay behind Firebase')))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto(BASE,timeout=60000)
    page.click('#connect')
    page.select_option('#provider','firebase')
    assert not calls and not tokens
    page.fill('#webKey',WEB_KEY)
    page.fill('#siteKey',SITE_KEY)
    page.click('#saveFirebase')
    expect(page.locator('#checkResult')).to_contain_text('Saved locally')
    page.reload(timeout=60000)
    page.click('#connect')
    assert page.input_value('#provider')=='firebase'
    assert not tokens and not calls
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('vendor/firebase-ai.js'))")
    assert page.evaluate("localStorage.getItem('bhaasa.firebase.web.v1')") is None
    page.click('#check')
    expect(page.locator('#checkResult')).to_contain_text('App Check passed',timeout=15000)
    assert tokens and not calls
    page.select_option('#lang','fr')
    page.select_option('#voices','fr-female')
    page.wait_for_selector('#generate:enabled')
    expected_prompt=page.input_value('#prompt').strip()
    page.fill('#rpm','60')
    page.select_option('#wait','0')
    page.click('#generate')
    expect(page.locator('#report')).to_contain_text('Ready to listen',timeout=15000)
    assert len(calls)==1
    page.click('#versions summary')
    page.click('#choose')
    page.wait_for_selector('#review:enabled')
    assert page.evaluate("document.querySelector('#player').src.startsWith('blob:')")
    with page.expect_download() as download:
        page.click('#individual')
    import zipfile
    with zipfile.ZipFile(download.value.path()) as z:
        manifest=z.read('work.json')
        assert all(x.encode() not in manifest for x in [WEB_KEY,SITE_KEY,TOKEN])
        assert json.loads(manifest)['versions'][0]['provider']=='firebase'
    mode['value']='quota'
    page.click('#generate')
    expect(page.locator('#report')).to_contain_text('quota',timeout=10000)
    assert len(calls)==2 and page.locator('#version option').count()==1
    page.click('#clearFirebase')
    expect(page.locator('#checkResult')).to_contain_text('cleared')
    assert page.evaluate("localStorage.getItem('bhaasa.studio.firebase.web.v1')") is None
    assert not unexpected, unexpected
    assert not errors, errors
    print('Direct Firebase speech passed using intercepted App Check and Gemini responses.')
