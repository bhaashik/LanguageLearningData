"""Exercise real video encoding in a disposable browser sandbox folder."""
import os,shutil
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('STUDIO_BROWSER') or shutil.which('chromium'))
    page=browser.new_page()
    page.goto(os.getenv('STUDIO_URL',f'http://127.0.0.1:{server.server_port}/docs/')+'production.html')
    page.wait_for_selector('#rows article')
    page.select_option('#scope','all')
    assert page.is_visible('#batch') and page.is_disabled('#batch')
    page.evaluate("""async()=>{
      const {batchVideos}=await import('./video-batch.js')
      const root=await navigator.storage.getDirectory()
      const rows=['first','second'].map(lessonId=>({lessonId,itemId:lessonId,kind:'Listen',text:'Bonjour'}))
      async function run(name,status,cancel){
        const dir=await root.getDirectoryHandle(name,{create:true})
        const control=new AbortController()
        try{
          const result=await batchVideos({lang:'fr'},rows,()=>({status,blob:new Blob()}),dir,
            control.signal,i=>{if(cancel&&i===2)control.abort()},undefined,async()=>new Uint8Array(96000))
          if(result.done!==2||cancel||status==='draft')throw Error('Unexpected completion')
        }catch(e){
          if(status==='draft'&&e.message.includes('Review all'))return
          if(!cancel||e.name!=='AbortError')throw e
        }
        const read=async name=>(await dir.getFileHandle(name)).getFile()
        const list=await (await read('course.m3u8')).text()
        const names=list.split('\\n').filter(line=>line.startsWith('fr-'))
        if(names.join()!==(cancel?'fr-001.webm':'fr-001.webm,fr-002.webm'))throw Error(list)
        for(const file of names)if((await read(file)).size<1000)throw Error('Empty video')
      }
      await run('blocked','draft',false)
      await run('stopped','reviewed',true)
      await run('complete','approved',false)
    }""")
    browser.close()
server.shutdown()
print('Batch review gate, cancellation, playlist and two video files passed')
