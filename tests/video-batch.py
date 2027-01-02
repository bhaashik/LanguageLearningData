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
    page.reload()
    page.wait_for_selector('#rows article')
    page.select_option('#scope','all')
    assert page.is_visible('#resume') and page.is_disabled('#resume')
    page.evaluate("""async()=>{
      const {batchVideos}=await import('./video-batch.js')
      const root=await navigator.storage.getDirectory()
      const dir=await root.getDirectoryHandle('stopped')
      const rows=['first','second'].map(lessonId=>({lessonId,itemId:lessonId,kind:'Listen',text:'Bonjour'}))
      const first=await dir.getFileHandle('fr-001.webm')
      const original=await first.getFile()
      const seen=new Set()
      const resume=(audio='')=>batchVideos({lang:'fr'},rows,()=>({status:'reviewed',blob:new Blob([audio])}),
        dir,new AbortController().signal,i=>seen.add(i),undefined,async()=>new Uint8Array(96000),true)
      async function blocked(action,reason){
        try{await action()}catch(e){if(e.message.includes(reason))return;throw e}
        throw Error('Expected rejection for '+reason)
      }
      await blocked(()=>resume('changed'),'audio changed')
      const result=await resume()
      if(result.done!==2||result.skipped!==1||seen.size!==1||!seen.has(2))throw Error('Wrong resume range')
      if((await first.getFile()).lastModified!==original.lastModified)throw Error('Rewrote first video')
      const playlist=await dir.getFileHandle('course.m3u8')
      const expected=await (await playlist.getFile()).text()
      await dir.removeEntry('course.m3u8')
      if((await resume()).skipped!==2)throw Error('Duplicate render')
      const repaired=await dir.getFileHandle('course.m3u8')
      if(await (await repaired.getFile()).text()!==expected)throw Error('Playlist recovery failed')
      const file=await first.createWritable()
      await file.write('user replacement')
      await file.close()
      await blocked(()=>resume(),'changed video')
      if(await (await first.getFile()).text()!=='user replacement')throw Error('Replacement overwritten')
    }""")
    browser.close()
server.shutdown()
print('Batch review, cancellation, reload, resume, playlist recovery and file protection passed')
