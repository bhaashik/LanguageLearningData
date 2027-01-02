import {batchVideos} from './video-batch.js'
import {renderVideo,videoType} from './video.js'
import {renderCourse} from './course-audio.js'
import {identity} from './compatibility.js'
import {backgrounds,practiceControls,practiceSettings} from './timeline.js'
import {assemble,plan,missing,clipKey,script,voices} from './production.js'
import {slots} from './collections.js'
import {readApproved} from './approved-pack.js'
import {firebaseClient,loadFirebaseSettings} from './firebase-client.js'
import {checkWav} from './media.js'

const $=id=>document.getElementById(id)
const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
const status=text=>$('status').textContent=text
const run=fn=>async()=>{try{await fn()}catch(e){status(e.message)}}
const approved=new Map(),takes=new Map()
const source=row=>approved.get(row.track)||takes.get(row.key)
const fields=['target','english']
let showPractice
let data,db,base,prefs,rows,settingsKey,controller

function openStore(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('bhaasa.production.v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('takes')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
}
async function saveTake(row,take){
 const tx=db.transaction('takes','readwrite')
 const store=tx.objectStore('takes')
 if(take)store.put(take,row.key)
 else store.delete(row.key)
 await new Promise((resolve,reject)=>{
  tx.oncomplete=resolve
  tx.onabort=()=>reject(tx.error)
 })
 if(take)takes.set(row.key,take)
 else takes.delete(row.key)
}
function save(){
 try{
  localStorage.setItem(settingsKey,JSON.stringify(prefs))
  $('saved').textContent='Script saved on this device'
 }catch{$('saved').textContent='Storage unavailable • Download your script'}
}
function load(){
 const lang=$('lang').value
 location.hash=lang
 base=plan(data,lang)
 settingsKey='bhaasa.production.v1/'+base.fingerprint+'/'+lang
 prefs={known:[],edits:{},english:'female',target:'male',pause:4}
 try{Object.assign(prefs,JSON.parse(localStorage.getItem(settingsKey)))}catch{}
 $('saved').textContent=''
 $('lesson').replaceChildren(...data.courses[lang].lessons.map(l=>new Option(l.title,l.id)))
 if([...$('lesson').options].some(o=>o.value===prefs.lesson))$('lesson').value=prefs.lesson
 $('collection').replaceChildren(...Object.keys(data.plans).filter(k=>k.startsWith(lang+'-')&&!/-(numbers|phonetics)$/.test(k)).map(k=>new Option(k,k)))
 Object.assign(prefs,practiceSettings(prefs))
 showPractice(prefs)
 for(const id of fields)$(id).value=prefs[id]
 for(const box of $('known').querySelectorAll('input'))box.checked=prefs.known.includes(box.value)
 $('gaps').checked=false
 status('')
 render()
}
function update(){
 prefs.lesson=$('lesson').value
 for(const id of fields)prefs[id]=$(id).value

 prefs.known=[...$('known').querySelectorAll('input:checked')].map(b=>b.value)
 save()
 render()
}
function edit(row){
 const dialog=document.createElement('dialog')
 const input=document.createElement('textarea')
 dialog.append(node('h2','Edit narration'),input)
 document.body.append(dialog)
 dialog.onclose=()=>dialog.remove()
 input.value=row.text
 input.maxLength=1500
 input.setAttribute('aria-label','Narration')
 button(dialog,'Apply',()=>{
  const value=input.value.trim()
  if(!value){input.setCustomValidity('Enter narration or cancel.');input.reportValidity();return}
  prefs.edits[row.id]=value
  dialog.close()
  update()
 })
 button(dialog,'Reset to original',()=>{delete prefs.edits[row.id];dialog.close();update()})
 button(dialog,'Cancel',()=>dialog.close())
 dialog.showModal()
 input.focus()
}
function button(parent,title,fn){
 const b=node('button',title)
 b.onclick=run(fn)
 parent.append(b)
}
function selected(){
 return $('scope').value==='all'?rows:rows.filter(r=>r.lessonId===$('lesson').value)
}
function render(keepDownloads=false){
 if(keepDownloads!==true)clearDownloads()
 rows=assemble(base,prefs)
 const batch=selected(),speech=batch.filter(r=>!r.seconds)
 const ready=speech.filter(r=>['approved','reviewed'].includes(source(r)?.status)).length
 const count=missing(batch,source).length
 $('title').textContent=$('scope').value==='all'?'Entire course':$('lesson').selectedOptions[0].text
 $('progress').max=speech.length
 $('progress').value=ready
 $('coverage').textContent=ready+' of '+speech.length+' spoken cues reviewed or approved · '+count+' unique lines missing'
 $('generate').disabled=!count||!db
 $('prepare').disabled=ready!==speech.length
 $('batch-panel').hidden=$('scope').value!=='all'
 const supported=videoType()&&window.showDirectoryPicker
 $('resume').disabled=$('batch').disabled=!supported||ready!==speech.length
 $('batch-note').textContent=supported?
  'Save one video per lesson and a playlist in a new subfolder. Keep this tab visible throughout playback. Stop keeps completed videos. To resume, select the generated subfolder with bhaasa-batch.json and use the same recordings and settings.':
  'Folder export requires a desktop browser with folder access and video recording, such as Chrome or Edge.'
 $('requirement').textContent=ready===speech.length?'Includes reviewed and approved audio. Keep private material local.':'Complete all spoken cues and review every draft to enable audio export.'
 $('imports').textContent=approved.size+' approved clips loaded across courses'
 $('rows').replaceChildren()
 const visible=batch.filter(r=>!$('gaps').checked||(!r.seconds&&!source(r)))
 let lastLesson
 for(const row of visible){
  const article=node('article','')
  if($('scope').value==='all'&&row.lessonId!==lastLesson)article.append(node('h2',data.courses[base.lang].lessons.find(l=>l.id===row.lessonId).title))
  lastLesson=row.lessonId
  article.id='cue-'+row.id
  const take=source(row)
  article.append(node('small',row.kind+' · '+(row.seconds?row.seconds+' seconds':row.voice+' · '+(take?.status||'missing'))))
  const line=node('p',row.text)
  line.lang=row.language||'en'
  article.append(line)
  const tools=node('div','')
  tools.className='tools'
  if(!row.seconds){
   button(tools,'Preview line',()=>preview([row]))
   if(row.language==='en')button(tools,'Edit',()=>edit(row))
   if(!take&&db)button(tools,'Add WAV',()=>{
    const input=document.createElement('input')
    input.type='file'
    input.accept='.wav,audio/wav'
    input.onchange=run(async()=>{
     const file=input.files[0]
     if(!file)return
     await busy(async signal=>{
      const blob=await checkWav(file)
      if(!signal.aborted&&!source(row))await saveTake(row,{blob,status:'draft'})
     })
    })
    input.click()
   })
   if(row.slot){
    const a=node('a','Record or generate ↗')
    a.href='./#'+row.collection+'?slot='+encodeURIComponent(row.slot)
    a.target='_blank'
    a.rel='noopener'
    tools.append(a)
   }
   if(take&&take.status!=='approved'){
    button(tools,take.status==='draft'?'Mark reviewed':'Undo review',async()=>{
     await saveTake(row,{...take,status:take.status==='draft'?'reviewed':'draft'})
     render()
    })
    button(tools,'Discard take',async()=>{
     if(confirm('Remove this local take from all matching cues?')){
      await saveTake(row,null)
      render()
     }
    })
   }
  }else button(tools,'Preview pause',()=>preview([row]))
  article.append(tools)
  $('rows').append(article)
 }
 if(!visible.length)$('rows').append(node('p','No missing audio in this selection.'))
}
function lock(on){
 for(const el of document.querySelectorAll('main button, main input, main select, main textarea'))el.disabled=on
 $('stop').disabled=!on
 $('rows').inert=on
}
async function busy(fn,keepDownloads=false){
 if(controller)return
 controller=new AbortController()
 const {signal}=controller
 lock(true)
 status('')
 try{
  await fn(signal)
 }catch(error){
  if(!signal.aborted)throw error
 }finally{
  if(signal.aborted)status('Stopped. Completed takes are saved.')
  controller=null
  lock(false)
  showPractice(prefs)
  $('now').textContent=''
  render(keepDownloads)
 }
}
function play(row,signal){
 return new Promise((resolve,reject)=>{
  const blob=source(row)?.blob
  let timer,audio,url
  function finish(error){
   clearTimeout(timer)
   signal.removeEventListener('abort',cancel)
   if(audio){audio.onended=audio.onerror=null;audio.pause();URL.revokeObjectURL(url)}
   if(error)reject(error)
   else resolve()
  }
  const cancel=()=>finish()
  signal.addEventListener('abort',cancel,{once:true})
  if(!blob){
   timer=setTimeout(cancel,(row.seconds||Math.max(2,row.text.length/14))*1000)
   return
  }
  url=URL.createObjectURL(blob)
  audio=new Audio(url)
  audio.onended=cancel
  audio.onerror=()=>finish(Error('Unable to play this clip. Check its format.'))
  audio.play().catch(finish)
 })
}
function preview(batch){
 return busy(async signal=>{
  for(const row of batch){
   if(signal.aborted)return
   const article=$('cue-'+row.id)
   article?.classList.add('active')
   $('now').textContent=row.kind+' · '+(!row.seconds&&!source(row)?'Silent preview · ':'')+row.text
   await play(row,signal)
   article?.classList.remove('active')
  }
  if(!signal.aborted)status('Preview complete.')
 })
}
function generate(){
 const queue=missing(selected(),source)
 const {apiKey,siteKey}=loadFirebaseSettings()
 if(!apiKey||!siteKey)throw Error('Save Firebase settings in Data Studio before generating.')
 if(!queue.length||!confirm('Send '+queue.length+' distinct lines ('+queue.reduce((n,r)=>n+r.text.length,0)+' characters) to Firebase AI Logic for speech? Charges may apply. Only send authorized course text.'))return
 return busy(async signal=>{
  for(const [i,row] of queue.entries()){
   if(signal.aborted)return
   $('now').textContent='Generating '+(i+1)+' / '+queue.length+' · '+row.text
   const blob=await checkWav(await firebaseClient.speech(row.text,{language:row.language,voice:row.voice,signal}))
   if(signal.aborted)return
   await saveTake(row,{blob,status:'draft'})
  }
  status('Generation complete. Listen to the drafts before marking them reviewed.')
 })
}
$('stop').onclick=()=>controller?.abort()
window.addEventListener('pagehide',()=>controller?.abort())
$('preview').onclick=run(()=>preview(selected()))
$('generate').onclick=run(generate)
$('pack').onchange=run(async()=>{
 const file=$('pack').files[0]
 if(!file)return
 $('pack').value=''
 await busy(async signal=>{
  const clips=await readApproved(file,slots(data,$('collection').value))
  if(signal.aborted)return
  for(const c of clips)approved.set(clipKey(c),{blob:c.blob,status:'approved'})
  status('Loaded '+clips.length+' approved clips.')
 })
})
const urls=[]
function clearDownloads(){
 $('downloads').querySelector('audio')?.pause()
 $('downloads').querySelector('video')?.pause()
 $('downloads').replaceChildren()
 urls.splice(0).forEach(url=>URL.revokeObjectURL(url))
}
function downloadFile(file,label){
 const link=node('a',label)
 link.download=file.name
 link.href=URL.createObjectURL(file)
 urls.push(link.href)
 $('downloads').append(link)
 return link.href
}
$('batch').onclick=run(()=>exportVideos(false))
$('resume').onclick=run(()=>exportVideos(true))
async function exportVideos(resume){
 let folder,result
 let name='Bhaasa-'+base.lang+'-'+crypto.randomUUID()
 try{
  await busy(async signal=>{
   const parent=await window.showDirectoryPicker({mode:'readwrite'})
   signal.throwIfAborted()
   folder=resume?parent:await parent.getDirectoryHandle(name,{create:true})
   name=folder.name
   $('batch-note').textContent='Checking narration and completed files…'
   const start=async lock=>{
    if(!lock)throw Error('A video batch is already running in another tab.')
    result=await batchVideos(base,selected(),source,folder,signal,(i,count,title,percent)=>{
     const label='Lesson '+i+' / '+count+' · '+title+' · '+percent+'%'
     $('now').textContent=label
     $('batch-note').textContent=label
    },undefined,undefined,resume)
   }
   await navigator.locks.request('bhaasa-video-export',{ifAvailable:true},start)
  })
 }catch(error){
  if(error.name==='AbortError'&&!folder)return
  throw Error(error.message+(folder?' Check completed files in '+name+'.':''))
 }
 if(!folder)return
 const summary=result?'Kept '+result.skipped+' and rendered '+(result.done-result.skipped)+' videos in ':'Stopped. Find completed files in '
 const warning=result?.warnings.length?' Check timing in '+result.warnings.join(', ')+'.':''
 status(summary+name+'.'+warning)
}
$('prepare').onclick=run(async()=>{
 let output
 await busy(async signal=>{
  output=await renderCourse(base,selected(),source,{signal,report:(i,n,title)=>{
   $('now').textContent='Rendering '+i+' / '+n+' · '+title
  }})
 })
 if(!output)return
 const {index,zip,wav}=output
 const stem=base.lang+'-'+(wav?index.tracks[0].lessonId:'course')
 downloadFile(new File([zip],stem+'.zip',{type:zip.type}),'Download ZIP · '+(zip.size/1048576).toFixed(1)+' MB')
 if(wav){
  const file=new File([wav],stem+'.wav',{type:wav.type})
  const audio=document.createElement('audio')
  audio.controls=true
  audio.src=downloadFile(file,'Download WAV')
  $('downloads').append(audio)
  if(videoType()){
   const track=index.tracks[0]
   const info=node('p','720p · Keep this tab visible for about '+Math.ceil(track.samples/24000)+' seconds. Use Stop to cancel.')
   $('downloads').append(info)
   button($('downloads'),'Render lesson video',async()=>{
    audio.pause()
    let result
    await busy(async signal=>{
     result=await renderVideo(wav,track,signal,n=>{
      info.textContent='Rendering video · '+n+'% · Keep this tab visible.'
      $('now').textContent=info.textContent
     })
    },true).finally(()=>{info.textContent='720p · Keep this tab visible during rendering.'})
    if(!result)return
    info.nextElementSibling.remove()
    info.remove()
    const video=document.createElement('video')
    video.controls=true
    video.playsInline=true
    const {blob,drift}=result
    const ext=blob.type.split('/')[1]
    video.src=downloadFile(new File([blob],stem+'.'+ext,{type:blob.type}),'Download video · '+ext.toUpperCase())
    $('downloads').append(video)
    if(drift>0.5){
     video.after(node('p','Timing varied by about '+drift.toFixed(1)+' s during capture. Check playback and retry with other apps closed if needed.'))
    }
    status('Video ready. Download before changing the selection.')
   })
  }else $('downloads').append(node('p','Video export unavailable. Try a current Chromium browser.'))
  if(navigator.share&&navigator.canShare?.({files:[file]})){
   button($('downloads'),'Share / open with…',async()=>{
    try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')throw e}
   })
  }
 }
 $('downloads').append(node('p','Extract the ZIP and open course.m3u8 in a player such as VLC. Use the CUE file for chapters and the VTT file for captions.'))
 status('Audio ready. Download before changing the selection.')
})
$('export').onclick=()=>{
 const blob=new Blob([JSON.stringify(script(base,selected(),source),null,2)],{type:'application/json'})
 const a=node('a','')
 a.href=URL.createObjectURL(blob)
 a.download=base.lang+'-production.json'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function init(){
 lock(true)
 data=await (await fetch('data.json')).json()
 identity(data)
 try{
  db=await openStore()
  await new Promise((resolve,reject)=>{
   const req=db.transaction('takes').objectStore('takes').openCursor()
   req.onerror=()=>reject(req.error)
   req.onsuccess=()=>{
    const cursor=req.result
    if(!cursor)return resolve()
    if(JSON.parse(cursor.key)[0]===data.contract.fingerprint)takes.set(cursor.key,cursor.value)
    cursor.continue()
   }
  })
 }catch{db=null}
 for(const id of ['target','english']){
  for(const [gender,voice] of Object.entries(voices))$(id).add(new Option(voice+' · '+gender,gender))
 }
 for(const [group,options] of Object.entries(backgrounds)){
  $('known').append(node('strong',group==='languages'?'Languages':'Scripts'))
  for(const [value,name] of Object.entries(options)){
   const label=node('label','')
   const box=document.createElement('input')
   box.value=value
   box.type='checkbox'
   label.append(box,name)
   $('known').append(label)
  }
 }
 showPractice=practiceControls($('practiceOptions'),{},values=>{Object.assign(prefs,values);update()})
 for(const id of [...fields,'lesson','known'])$(id).onchange=update
 $('scope').onchange=$('gaps').onchange=render
 $('lang').onchange=load
 $('lang').value=location.hash==='#fr'?'fr':'ml'
 lock(false)
 load()
 if(!db)status('Local audio storage unavailable. Generation disabled.')
}
init().catch(e=>status(e.message))
