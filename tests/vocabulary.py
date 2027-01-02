"""Use synthetic data in CI or point REVIEW_DIR at a private Phase 5A output."""
import csv, io, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url=os.getenv('STUDIO_URL','http://127.0.0.1:4367/')
folder=os.getenv('REVIEW_DIR')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('STUDIO_BROWSER','/usr/bin/chromium'))
    t=b.new_context().new_page()
    t.set_default_timeout(12000)
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.goto(url)
    t.evaluate("localStorage.setItem('bhaasa.progress.v2','sentinel')")
    t.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    with t.expect_popup() as production:
        t.click('#production')
    studio=production.value
    expect(studio.locator('#rows article').first).to_be_visible(timeout=30000)
    expect(studio.locator('#prepare')).to_be_disabled()
    assert studio.evaluate("async()=>typeof (await import('./video.js')).renderVideo==='function'")
    studio.close()
    with t.expect_popup() as popup:
        t.get_by_role('link',name='Vocabulary review').first.click()
    p=popup.value
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(12000)
    expect(p.locator('#file')).to_be_enabled()
    p.context.set_offline(True)
    p.reload()
    expect(p.locator('#file')).to_be_enabled(timeout=30000)
    for number,lang in enumerate(['ml','fr'],1):
        if folder:
            source=Path(folder)/(lang+'-review.csv')
            total=2500
        else:
            data='lang,rank,raw,count,form,flags,matchedIds,glosses,lemma,sense,partOfSpeech,section,example,english,pronunciation,decision,reviewer,notes\n'
            for i in range(1,4):
                data+=f'{lang},{i},test{i},10,test{i},,,,,,,,,,,pending,,\n'
            source=dict(name=lang+'.csv',mimeType='text/csv',buffer=data.encode())
            total=3
        expect(p.locator('#file')).to_be_enabled()
        p.wait_for_function("!document.querySelector('main').inert")
        p.set_input_files('#file',source)
        try:
            expect(p.locator('#project')).to_have_value(str(number),timeout=15000)
        except AssertionError:
            print('::error::Import',lang,p.inner_text('#message'),[str(e) for e in errors])
            raise
        expect(p.locator('#queue option')).to_have_count(total)
        for width in [1280,768,390,320]:
            p.set_viewport_size({'width':width,'height':800})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        p.select_option('[name=decision]','accept')
        p.click('[value=advance]')
        expect(p.locator('#feedback')).to_contain_text('reviewer')
        p.click('#next')
        expect(p.locator('#queue')).to_have_value('1')
        for name in ['lemma','english','sense','partOfSpeech','example','pronunciation','reviewer']:
            p.fill('[name='+name+']','example, "review"')
        p.select_option('[name=section]','words')
        p.fill('[name=notes]','one\ntwo')
        p.click('[value=advance]')
        expect(p.locator('#queue')).to_have_value('2')
        p.reload()
        p.select_option('#project',str(number))
        expect(p.locator('#queue')).to_have_value('2')
        p.select_option('#filter','accept')
        expect(p.locator('[name=notes]')).to_have_value('one\ntwo')
        for key,n in [('approved',1),('backup',total)]:
            with p.expect_download() as d:
                p.click('#'+key)
            rows=list(csv.DictReader(io.StringIO(d.value.path().read_text(encoding='utf-8-sig'))))
            assert len(rows)==n and rows[0]['notes']=='one\ntwo'
        p.set_input_files('#file',dict(name='bad.csv',mimeType='text/csv',buffer=b'bad'))
        expect(p.locator('#message')).to_contain_text('nonempty Phase 5A')
        expect(p.locator('#project')).to_have_value(str(number))
        assert t.evaluate("localStorage.getItem('bhaasa.progress.v2')")=='sentinel'
        print(lang,total,'rows passed')
    other=p.context.new_page()
    other.goto(url+'vocabulary.html')
    other.select_option('#project','2')
    expect(other.locator('#queue')).to_have_value('2')
    if folder:
        other.select_option('#filter','matched')
        other.click('#fill')
        assert other.input_value('[name=english]')
        other.click('#undo')
        other.select_option('#filter','all')
    p.select_option('#filter','all')
    p.fill('[name=notes]','new revision')
    p.click('[type=submit] >> nth=0')
    expect(p.locator('#message')).to_contain_text('Saved rank')
    other.fill('[name=notes]','stale tab')
    other.click('[type=submit] >> nth=0')
    expect(other.locator('#message')).to_contain_text('Another tab')
    other.click('#undo')
    assert not errors,errors
    b.close()
