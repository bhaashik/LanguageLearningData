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
        if mode['value'] in ('practice','asr','ocr','mt','vocabulary'):
            kind=mode['value']
            assert 'gemini-2.5-flash:' in request.url
            assert data['generationConfig']['responseMimeType']==('text/plain' if kind=='mt' else 'application/json')
            assert len(content)==(2 if kind in ('asr','ocr') else 1)
            prompt=content[0]['text']
            if kind=='vocabulary':
                entry=json.loads(prompt)
                assert entry=={'language':'French','term':entry['term']}
                assert entry['term'] in ['mot1','mot2','mot3']
                text=json.dumps(dict(term=entry['term'],lemma='mot',english='word',sense='unit of speech',
                    partOfSpeech='noun',section='words',example='Un mot.',pronunciation='mo',decision='accept'))
            elif kind=='practice':
                cards=json.loads(prompt.split('\n',1)[1])
                rows=[dict(id=c['id'],target=c['ml'],answer=c['ml'],english='example',question='Choose',hint='hint',choices=[c['ml'],'A1','B2','C3']) for c in cards]
                text=json.dumps(rows if valid else [])
            elif kind=='mt':
                text='bonjour'
            else:
                part=content[1]['inlineData']
                assert part['mimeType']==('audio/wav' if kind=='asr' else 'image/png')
                assert base64.b64decode(part['data'])==source
                assert 'Transcribe' in prompt and 'French' in prompt
                assert 'bonjour' not in prompt
                text=json.dumps({'text':'bonjour'} if kind=='asr' else {'legible':valid,'text':'bonjour' if valid else None})
            route.fulfill(json={'candidates':[{'finishReason':'STOP','content':{'role':'model','parts':[{'text':text}]}}]},headers={'Access-Control-Allow-Origin':'*'})
            return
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
    import io, wave
    buf=io.BytesIO()
    with wave.open(buf,'wb') as wavefile:
        wavefile.setparams((1,2,24000,0,'NONE','NONE'))
        wavefile.writeframes(b'\0\0'*4800)
    for kind in ['practice','asr','ocr','mt']:
        mode['value']=kind
        page.click('#'+kind)
        page.wait_for_selector('#save:enabled')
        page.click('#taskSetup')
        assert page.input_value('#provider')=='firebase'
        assert page.is_hidden('#gatewaySetup')
        if kind in ('asr','ocr'):
            wav=kind=='asr'
            source=buf.getvalue() if wav else page.locator('nav img').screenshot()
            page.set_input_files('#attachment',{'name':'clip.wav' if wav else 'image.png','mimeType':'audio/wav' if wav else 'image/png','buffer':source})
            page.wait_for_selector('#sample' if wav else '#picture')
        if kind in ('practice','ocr'):
            valid=False
            page.click('#one')
            expect(page.locator('#queue')).to_contain_text('Expected' if kind=='practice' else 'Image unclear')
            expect(page.locator('#status')).to_have_text('Pending')
        valid=True
        count=len(calls)
        if kind=='mt':
            page.fill('#limit','2')
            page.click('#run')
            expect(page.locator('#queue')).to_contain_text('2 saved for review',timeout=15000)
            assert len(calls)==count+2
        else:
            page.click('#one')
            expect(page.locator('#status')).to_have_text('Saved',timeout=15000)
            assert len(calls)==count+1
        if kind=='practice':
            assert len(json.loads(page.input_value('#response')))==8
        else:
            assert page.input_value('#response')=='bonjour'
        page.click('#one')
        expect(page.locator('#notice')).to_contain_text('Saved work is protected')
        print('Verified Firebase',kind)
    mode['value']='vocabulary'
    page.goto(BASE+'vocabulary.html',timeout=60000)
    expect(page.locator('#file')).to_be_enabled(timeout=30000)
    csv='lang,rank,raw,count,form,flags,matchedIds,glosses,lemma,sense,partOfSpeech,section,example,english,pronunciation,decision,reviewer,notes\n'
    for i in range(1,4):
        csv+=f'fr,{i},mot{i},10,mot{i},,,,,,,,,,,pending,local reviewer,private notes\n'
    page.set_input_files('#file',dict(name='fixture.csv',mimeType='text/csv',buffer=csv.encode()))
    expect(page.locator('#queue option')).to_have_count(3,timeout=15000)
    page.click('#assistant summary')
    count=len(calls)
    page.fill('[name=english]','keep this')
    page.click('#suggest')
    expect(page.locator('#aiStatus')).to_contain_text('Draft ready',timeout=20000)
    assert len(calls)==count+1
    assert page.input_value('[name=english]')=='keep this'
    assert page.input_value('[name=lemma]')=='mot'
    assert page.input_value('[name=decision]')=='pending'
    assert page.input_value('[name=notes]')=='private notes'
    page.click('button[type=submit] >> nth=0')
    expect(page.locator('#message')).to_contain_text('Saved rank')
    page.click('#batch')
    expect(page.locator('#aiStatus')).to_contain_text('2 pending drafts saved',timeout=20000)
    assert len(calls)==count+3
    assert page.locator('#approved').is_disabled()
    page.reload()
    page.select_option('#project','1')
    expect(page.locator('[name=lemma]')).to_have_value('mot')
    expect(page.locator('#origin')).to_contain_text('AI-assisted')
    page.goto(BASE,timeout=60000)
    page.click('#connect')
    page.click('#clearFirebase')
    expect(page.locator('#checkResult')).to_contain_text('cleared')
    assert page.evaluate("localStorage.getItem('bhaasa.studio.firebase.web.v1')") is None
    assert not unexpected, unexpected
    assert not errors, errors
    print('All six Firebase modes passed using intercepted App Check and Gemini responses.')
