import {productionIndex} from './timeline.js'
import {identity,compatible} from './compatibility.js'
import {waveform,monitor} from './waveform.js'
import {reviewTask} from './review.js'
import {firebaseTask} from './firebase-tasks.js'
import {speechQueue} from './generation.js'
import {playlist,matches} from './playlist.js'
import {checkWav,toWav,clipMetadata} from './media.js'
import {units,validate} from './tasks.js'
import {packZip,unpackZip} from './zip.js'
const $=id=>document.getElementById(id)
const request=req=>new Promise((ok,fail)=>{
 req.onsuccess=()=>ok(req.result)
 req.onerror=()=>fail(req.error)
})
const data=await (await fetch('data.json')).json()
let workIdentity
try{workIdentity=identity(data)}catch(error){
 $('notice').textContent=error.message
 throw error
}
const open=indexedDB.open('bhaasa-data-studio',1)
open.onupgradeneeded=()=>open.result.createObjectStore('work')
const db=await request(open)
const store=()=>db.transaction('work').objectStore('work')
const privateStudio=data.revision.startsWith('private-')
if(privateStudio){
 document.title='Private vocabulary · '+document.title
 $('addedWords').hidden=false
 $('addedWords').onclick=()=>{
  if(section!=='words'){section='words';render()}
  $('find').value='-vocab-'
  $('filter').selectedIndex=0
  filter()
 }
}
const prefix=workIdentity.revision+'/'
const saved=new Set(await request(store().getAllKeys()))
const reviewed=new Set()
let mode='audio',input=null,sourceUrl='',recording=null, recorded=null, controller=null, collection=[]
const drafts=prefix+'inputs/'
const modes=['practice','audio','asr','ocr','mt']
const all=new Map()
for(const id in data.plans)for(const mode of modes)for(const task of units(data,...id.split("-"),mode))all.set(task.key,task)
await new Promise(resolve=>{const cursor=store().openCursor();cursor.onsuccess=()=>{const c=cursor.result;if(!c)return resolve();if(c.value.reviewed)reviewed.add(c.key);c.continue()}})
const [requested,params]=location.hash.slice(1).split('?')
const initial=Object.hasOwn(data.plans,requested)?requested:'ml-words'
let [lang,section]=initial.split('-')
$('lang').value=lang
let audio=true,index=0,jobs,current,record,timer
function notify(msg){
 $('notice').textContent=msg
 clearTimeout(timer)
 timer=setTimeout(()=>$('notice').textContent='',5000)
}
window.onunhandledrejection=e=>notify(e.reason.message)
let deck
const takes=new Map()
const edits=new Map()
const editPrefix='editor/'
const takePrefix='takes/'
let loading=false,revision=0,pendingWrites=0
// Separate recovery records from committed outputs and portable backups.
for(const key of saved){
 const name=key.slice(prefix.length)
 if(!key.startsWith(prefix))continue
 if(name.startsWith(editPrefix))edits.set(name.slice(editPrefix.length),await request(store().get(key)))
 if(name.startsWith(takePrefix))takes.set(name.slice(takePrefix.length),await request(store().get(key)))
}
function recovery(name,value){
 pendingWrites++
 return commit([[name,value]]).catch(e=>{
  notify('Could not store draft. Keep this tab open. '+e.message)
 }).finally(()=>pendingWrites--)
}
function draftStatus(){
 const edited=edits.has(current.key)
 $('draftBar').hidden=!edited
 $('draftLabel').textContent=edited?'Local draft · not in exports':''
 $('status').textContent=state(current)
 $('pendingTakes').hidden=!takes.size
 $('pendingTakes').textContent='Unsaved takes ('+takes.size+')'
}
function edit(){
 if(loading||!current)return
 const row={prompt:$('prompt').value,response:$('response').value,input}
 edits.set(current.key,row)
 recovery(editPrefix+current.key,row)
 $('review').disabled=true
 draftStatus()
 reviewProgress()
}
function clearEdit(task){
 edits.delete(task.key)
 return recovery(editPrefix+task.key,null)
}
$('revert').onclick=async()=>{
 const task=current
 if(!confirm('Discard prompt, input and response edits for this task?'))return
 await clearEdit(task)
 if(current===task)show(index)
}
$('prompt').oninput=edit
$('collection').onchange=()=>{section=$('collection').value;render()}
$('clearFilter').onclick=()=>{
 $('find').value=''
 $('filter').selectedIndex=0
 $('voices').selectedIndex=0
 filter()
 $('find').focus()
}
function reveal(el){
 if(el.tagName==='DETAILS')el.open=true
 const target=el.querySelector('summary')||el
 target.focus({preventScroll:true})
 el.scrollIntoView({block:'start'})
}
$('openSettings').onclick=()=>reveal($('settings'))
$('backEditor').onclick=()=>reveal($('job'))
$('goFiles').onclick=()=>reveal($('files'))
$('goPlayback').onclick=()=>reveal($('playlistOptions'))
$('inspectQueue').onclick=$('goQueue').onclick=()=>reveal($('activity'))
for(const [button,action] of [['quickPause','suspend'],['quickStop','cancel'],['pauseTask','stop']]){
 $(button).onclick=()=>$(action).click()
}
for(const id of ['large','contrast','autoAdvance']){
 const key='studio.ui.'+id
 const apply=()=>document.body.classList.toggle(id,$(id).checked)
 try{$(id).checked=localStorage.getItem(key)==='true'}catch{}
 apply()
 $(id).onchange=()=>{apply();localStorage.setItem(key,$(id).checked)}
}
$('preferences').ontoggle=async()=>{
 if(!$('preferences').open||!navigator.storage?.estimate)return
 const {usage,quota}=await navigator.storage.estimate()
 $('storage').textContent='Browser storage for this site · '+Math.ceil(usage/1048576)+' MB used of '+Math.floor(quota/1048576)+' MB. Export your saved work regularly.'
}
window.onbeforeunload=e=>{
 if(pendingWrites||recording||takes.size){e.preventDefault();e.returnValue=true}
}
function render(reset=true){
 for(const id of ['production','productionSmall'])$(id).href='production.html#'+lang
 const collectionId=lang+'-'+section
 $('approvalLink').hidden=!audio
 $('approvalLink').href='sounds.html#'+collectionId
 $('approvalLink').textContent=collectionId==='ml-phonetics'?'Malayalam Sounds · Review & publish':'Review & export approved recordings'
 for(const id of ['deck','saving','job','pending','tools','instructions','response','json','source','identifier','responseTitle','status'])$(id).inert=false
 $('empty').hidden=true
 $('editorBody').hidden=$('status').hidden=false
 $('goPlayback').hidden=!audio
 $('deck').hidden=false
 deck?.cleanup()
 deck=null
 $(audio?'audioSave':'textSave').append($('saving'))
 $('instructions').open=false
 $('responseTitle').hidden=audio
 for(const id of ['actions','voices','tools','record'])$(id).hidden=!audio
 $('deck').classList.toggle('audio',audio)
 $('save').textContent=audio?'Save take':'Validate & save'
 $('heroTitle').textContent=audio?'Recording studio':'Generation studio'

 for(const id of ['one','run','bundle','bhaasa'])$(id).disabled=false
 const groups=$('groups')
 const restoreFocus=groups.contains(document.activeElement)
 groups.replaceChildren()
 $('collection').replaceChildren()
 for(const [id,name] of Object.entries(data.sections)){
  const plan=data.plans[lang+'-'+id]
  if(!plan)continue
  const list=units(data,lang,id,mode)
  const button=document.createElement('button')
  button.textContent=name
  const count=document.createElement('b')
  count.textContent=list.length
  button.append(count)
  button.onclick=()=>{section=id;render()}
  button.setAttribute('aria-pressed',String(section===id))
  groups.append(button)
  $('collection').add(new Option(name,id,false,section===id))
  if(section!==id)continue
  button.className='active'
  collection=list
  if(audio)deck=playlist(plan,key=>request(store().get(prefix+key)),async rows=>{
   if(rows.some(([key])=>takes.has(key)))throw Error('Save or discard pending takes in this range first.')
   await commit(rows.map(([key,value])=>[key,{value,model:'supplied',reviewed:false,updated:new Date().toISOString()}]))
  },()=>refreshView(),()=>current.clip)
  jobs=list
  $("find").value=""
  $("filter").selectedIndex=0
  $('title').textContent=name
  $('plan').href=plan.key+'.zip'
  $('job').replaceChildren(...jobs.map((j,i)=>new Option(j.label,i)))
 }
 for(const id of modes)$(id==='audio'?'speech':id).className=id===mode?'active':''
 for(const tab of document.querySelectorAll('.tabs button'))tab.setAttribute('aria-pressed',String(tab.classList.contains('active')))
 if(restoreFocus)groups.querySelector('.active')?.focus()
 show(reset?0:index)
}
async function show(i){
 if(!jobs[i])return
 const ticket=++revision
 loading=true
 $('cardEditor').hidden=$('editCards').hidden=$('comparison').hidden=true
 $('prompt').readOnly=$('response').readOnly=true
 deck?.stop()
 index=i
 const task=current=jobs[i]
 $('generate').disabled=$('missing').disabled=true
 recorded=takes.get(task.key)?.blob||null
 $("microphone").hidden=$("bhaasa").hidden=!audio
 $("json").hidden=audio
 $("json").value=""
 $("spoken").textContent=task.clip?.spoken||""
 $('first').disabled=i===0
 $('last').disabled=i===jobs.length-1
 if(audio){
  const c=task.clip,entry=data.plans[lang+'-'+section].entries[c.order-1]
  $('voice').textContent='#'+c.order+' · '+(c.voice.startsWith('en')?'English':$('lang').selectedOptions[0].text)+' · '+c.gender
  $('meaning').textContent=[entry.text,entry.roman,entry.english].filter(t=>t&&t!==c.spoken).join('  ·  ')
  $('spoken').lang=c.language
  $('advance').disabled=true
  $('discard').disabled=true
 }
 $('seek').max=jobs.length
 $('seek').value=i+1
 $('seek').setAttribute('aria-valuetext',(i+1)+' of '+jobs.length)
 $('job').value=i
 $('pos').textContent=(i+1)+' / '+jobs.length
 $('prev').disabled=i===0
 $('next').disabled=i===jobs.length-1
 $('identifier').textContent=task.key
 $('source').hidden=!['ocr','asr'].includes(mode)
 $('attachment').accept=mode==='ocr'?'image/png,image/jpeg':'audio/wav'
 $('attachment').value=''
 $('sourceLabel').textContent=mode==='ocr'?'One PNG or JPEG · up to 4 MB':'Use saved TTS or attach one WAV · up to 4 MB'
 $('response').placeholder=mode==='practice'?'Paste the JSON array from Gemini here':'Enter or paste plain text'
 $('prompt').value=task.prompt
 $('prompt').scrollTop=0
 $('taskSetup').hidden=audio
 $('response').hidden=audio
 $('file').hidden=true
 $('file').value=''
 clearPlayer()
 $('response').value=''
 $('advance').disabled=$('save').disabled=$('review').disabled=true
 const done=jobs.filter(j=>saved.has(prefix+j.key)).length
 $('count').textContent=done+' OF '+jobs.length+(audio?' CLIPS':' TASKS')+' SAVED'
 $('progress').max=jobs.length
 $('progress').value=done
 const [result,draft,linked]=await Promise.all([request(store().get(prefix+task.key)),request(store().get(drafts+task.key)),task.source?request(store().get(prefix+task.source)):null])
 if(ticket!==revision)return
 loading=false
 $('prompt').readOnly=$('response').readOnly=false
 const local=edits.get(task.key)
 $('prompt').value=local?.prompt??draft?.prompt??task.prompt
 input=local?.input||draft?.input||linked?.value||null
 preview()
 record=result
 $("remove").disabled=!record
 $('status').textContent=record?.reviewed?'Reviewed':record?'Saved':'Pending'
 $('save').disabled=false
 $('review').disabled=!record||record.reviewed
 if(audio){
  takeState()
  if(recorded||record){
   play(recorded||record.value)
   if($('auto').checked&&!controller)$('player').play().catch(()=>{})
  }
 }
 $('generate').disabled=$('missing').disabled=false
 speech?.update()
 if(record&&!audio)$('response').value=mode==='practice'?JSON.stringify(record.value,null,2):record.value
 if(local&&!audio)$('response').value=local.response
 draftStatus()
 if(recorded)$('status').textContent='Unsaved take'
 reviewTask(task,mode,record,lang)
 reviewProgress()
 if(local)$('review').disabled=true
}
function audition(id){
 const player=$(id)
 if(!player.src||recording)return
 deck?.stop()
 for(const name of ['baseline','compare','player'])$(name).pause()
 player.playbackRate=+$('speed').value
 player.currentTime=0
 player.play().catch(e=>{if(e.name!=='AbortError')notify(e.message)})
}
$('listenSaved').onclick=()=>audition('baseline')
$('listenNew').onclick=$('listenCurrent').onclick=()=>audition('player')
$('listenVersion').onclick=()=>audition('compare')
function clearPlayer(){
 $('audition').hidden=true
 $('listenCurrent').disabled=true
 const baseline=$('baseline')
 baseline.pause()
 if(baseline.src)URL.revokeObjectURL(baseline.src)
 baseline.removeAttribute('src')
 baseline.load()
 const player=$('player')
 if(player.src)URL.revokeObjectURL(player.src)
 player.pause()
 player.removeAttribute('src')
 player.load()
 player.hidden=true
}
function play(blob){
 clearPlayer()
 $('player').src=URL.createObjectURL(blob)
 $('player').playbackRate=+$('speed').value
 $('player').hidden=false
 $('listenCurrent').disabled=false
 if(recorded&&record){
  $('baseline').src=URL.createObjectURL(record.value)
  $('audition').hidden=false
 }
}
function takeState(){
 reviewProgress()
 $('save').disabled=$('advance').disabled=$('discard').disabled=!recorded
 $('review').disabled=!!recorded||!record||record.reviewed
 $('recState').textContent=recorded?'Unsaved take':record?'Saved on device':'Ready to record'
 $('advance').textContent=index===jobs.length-1?'Save & finish':'Save & next →'
 $('pendingTakes').hidden=!takes.size
 $('pendingTakes').textContent='Unsaved takes ('+takes.size+')'
 $('status').textContent=recorded?'Unsaved':state(current)
}
$('pendingTakes').onclick=()=>jump(takes.keys().next().value)
function jump(key){
 if(!key)return
 const id=Object.keys(data.plans).find(id=>key.startsWith(data.plans[id].key+'/'))
 ;[lang,section]=id.split('-')
 $('lang').value=lang
 mode='audio'
 audio=true
 render()
 show(jobs.findIndex(t=>t.key===key))
}
function take(blob,model){
 recorded=blob
 takes.set(current.key,{blob,model})
 recovery(takePrefix+current.key,{blob,model})
 play(blob)
 takeState()
}
$('upload').onclick=()=>$('file').click()
$('file').onchange=async()=>{
 const task=current,file=$('file').files[0]
 $('file').value=''
 if(!file)return
 const blob=await checkWav(file)
 if(task===current&&(!recorded||confirm('Replace the unsaved take for this clip?')))take(blob,'manual')
}
$('discard').onclick=()=>{takes.delete(current.key);recovery(takePrefix+current.key,null);show(index)}
$('seek').oninput=()=>show(+$('seek').value-1)
$('first').onclick=()=>show(0)
$('last').onclick=()=>show(jobs.length-1)
$('voices').onchange=filter
$('speed').onchange=()=>$('player').playbackRate=+$('speed').value
$('player').onplay=()=>deck?.stop()
$('response').oninput=edit
function state(task){
 const key=prefix+task.key
 return reviewed.has(key)?'Reviewed':saved.has(key)?'Saved':'Pending'
}
function refreshView(next=index){
 if($('filter').selectedIndex)return filter(next)
 return show(Math.min(next,jobs.length-1))
}
function filter(preferred=0){
 const term=$('find').value.trim().toLowerCase()
 const list=collection.filter(t=>(!audio||matches(t.clip,$("voices").value))&&(!$('filter').selectedIndex||state(t)===$('filter').value)&&
  (t.key+' '+JSON.stringify(t.clip||t.batch||t.item||t.label)).toLowerCase().includes(term))
 for(const id of ['one','run','bundle','bhaasa'])$(id).disabled=!list.length
 for(const id of ['deck','saving','job','pending','tools','instructions','response','json','source','identifier','responseTitle','status'])$(id).inert=!list.length
 $('empty').hidden=!!list.length
 $('editorBody').hidden=$('status').hidden=!list.length
 $('goPlayback').hidden=!audio||!list.length
 $('deck').hidden=!list.length
 if(!list.length){
  $('sample').pause()
  revision++
  jobs=[]
  $('compare').pause()
  $('generation').hidden=true
  clearPlayer()
  deck?.stop()
  $('job').replaceChildren()
  $('count').textContent='NO MATCHES'
  $('progress').value=0
  return
 }
 jobs=list
 $('job').replaceChildren(...jobs.map((t,i)=>new Option(t.label,i)))
 return show(Math.min(Number.isInteger(preferred)?preferred:0,list.length-1))
}
$('find').oninput=filter
$('filter').onchange=filter
async function commit(rows,addOnly=false,guard=null){
 const tx=db.transaction('work','readwrite')
 const dbStore=tx.objectStore('work')
 await new Promise((resolve,reject)=>{
  tx.oncomplete=resolve
  tx.onabort=()=>reject(tx.error||Error('Work changed in another tab. Refresh and try again.'))
  function write(){
   for(const [name,row] of rows){
    const id=prefix+name
    if(!row)dbStore.delete(id)
    else if(addOnly&&name!=='speech/jobs')dbStore.add(row,id)
    else dbStore.put(row,id)
   }
  }
  if(guard){
   const check=dbStore.get(prefix+guard.key)
   check.onsuccess=()=>check.result?.updated===guard.updated?write():tx.abort()
  }else write()
 })
 for(const [name,row] of rows){
  saved[row?'add':'delete'](prefix+name)
  reviewed[row?.reviewed?'add':'delete'](prefix+name)
 }
}
async function save(mark,advance=false){
 const task=current
 const value=mark?record.value:audio?await checkWav(recorded||$('file').files[0]):parse(task,$('response').value)
 if(task!==current)return
 await keep()
 const row={...(mark&&record.provider?{provider:record.provider}:{}),value,reviewed:mark,updated:new Date().toISOString(),model:mark?record.model:takes.get(task.key)?.model||'manual'}
 const changes=[[task.key,row],[editPrefix+task.key,null]]
 if(audio&&recorded===value)changes.push([takePrefix+task.key,null])
 await commit(changes)
 edits.delete(task.key)
 if(takes.get(task.key)?.blob===value)takes.delete(task.key)
 if(task===current)await refreshView(advance&&(!$('filter').selectedIndex||state(task)===$('filter').value)?index+1:index)
 notify(mark?'Marked reviewed':'Saved locally')
}
$('advance').onclick=()=>save(false,true)
$('save').onclick=()=>save(false,audio&&$('autoAdvance').checked)
$('review').onclick=()=>save(true)
$('remove').onclick=async()=>{
 if(!confirm('Remove this saved task from this device?'))return
 await commit([[current.key,null]])
 refreshView()
}
$('json').onchange=async()=>{
 const task=current,file=$('json').files[0]
 if(!file)return
 const rows=parse(task,await file.text())
 if(current===task){
  $('response').value=typeof rows==='string'?rows:JSON.stringify(rows,null,2)
  edit()
  reviewTask(task,mode,record,lang)
  $('review').disabled=true
 }
}
$('lang').onchange=()=>{
 lang=$('lang').value
 if(section==='numbers'&&lang==='fr')section='words'
 render()
}
for(const id of modes)$(id==='audio'?'speech':id).onclick=()=>{mode=id;audio=id==='audio';render()}
$('job').onchange=()=>show(Number($('job').value))
$('prev').onclick=()=>show(index-1)
$('next').onclick=()=>show(index+1)
function needsReview(task){
 return state(task)==='Saved'&&!edits.has(task.key)&&!takes.has(task.key)
}
function reviewProgress(){
 const count=jobs.filter(needsReview).length
 $('reviewCount').textContent=jobs.filter(t=>state(t)==='Reviewed').length+' reviewed · '+count+' ready for review in this list'
 $('nextReview').disabled=!jobs.some((task,i)=>i!==index&&needsReview(task))
}
$('nextReview').onclick=()=>{
 for(let n=1;n<jobs.length;n++){
  const i=(index+n)%jobs.length
  if(needsReview(jobs[i])){
   const target=jobs[i]
   show(i).then(()=>{
    if(current===target)reveal(audio?$('player'):!$('cardEditor').hidden?$('cardNumber'):$('response'))
   })
   return
  }
 }
}
$('pending').onclick=()=>{
 for(let n=1;n<=jobs.length;n++){
  const i=(index+n)%jobs.length
  if(state(jobs[i])==='Pending')return show(i)
 }
 notify('No pending tasks in this list')
}
$('copy').onclick=async()=>{
 await navigator.clipboard.writeText($('prompt').value)
 notify('Prompt copied')
}
function lock(on){
 for(const el of document.querySelectorAll('main,header')){
  if(el.tagName==='HEADER')el.inert=on
  else for(const child of el.children)if(!['settings','dock'].includes(child.id))child.inert=on
 }
 for(const el of document.querySelectorAll('#settings input,#settings select,#settings button'))el.disabled=on
 $('stop').disabled=!on
 $('foreground').hidden=!on
}
$('record').onclick=async()=>{
 if(recording){if(recording.state!=='inactive')recording.stop();return}
 if(recorded&&!confirm('Replace the unsaved take for this clip?'))return
 const task=current
 deck?.stop()
 $('baseline').pause()
 $('player').pause()
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Use HTTPS or localhost for recording, or load a WAV.')
 const stream=await navigator.mediaDevices.getUserMedia({audio:true})
 const close=()=>stream.getTracks().forEach(t=>t.stop())
 if(task!==current||recording||controller){close();return}
 deck?.stop()
 const chunks=[]
 let timer,clock,stopMeter
 const finish=()=>{
  stopMeter?.()
  clearInterval(clock)
  clearTimeout(timer)
  close()
  $('recordBar').hidden=true
  recording=null
  $('record').textContent='● Record'
  $('activity').inert=false
  $('compare').inert=false
  $('player').inert=false
  takeState()
  document.querySelectorAll('[data-rec]').forEach(el=>{el.inert=false;delete el.dataset.rec})
 }
 try{
  recording=new MediaRecorder(stream)
  recording.ondataavailable=e=>chunks.push(e.data)
  recording.onstop=async()=>{
   close()
   try{
    if(!chunks.length)throw Error('No audio captured. Try again.')
    take(await toWav(new Blob(chunks,{type:chunks[0].type})),'microphone')
    $('file').value=''
    $('review').disabled=true

   }finally{finish()}
  }
  $('player').pause()
  $('player').inert=true
  recording.start()
  try{stopMeter=monitor(stream,$('level'))}catch{notify('Level meter unavailable. Recording continues.')}
  $('recordBar').hidden=false
  $('activity').inert=true
  $('compare').pause()
  $('compare').inert=true
  for(const el of document.querySelectorAll('button,input,select')){
   if(!['record','stopRecording'].includes(el.id)){el.inert=true;el.dataset.rec='1'}
  }
  $('record').textContent='■ Stop'
  const start=Date.now()
  const tick=()=>$('recState').textContent='Recording · '+Math.floor((Date.now()-start)/1000)+' / 120 s'
  tick()
  clock=setInterval(tick,250)
  timer=setTimeout(()=>recording?.stop(),120000)
 }catch(e){finish();throw e}
}
const bytes=obj=>new TextEncoder().encode(JSON.stringify(obj,null,2))
function download(entries,name){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(packZip(entries))
 link.download=name+'.zip'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
async function exportWork(list,bhaasa=false){
 const entries=[],files=[],clips=[],inputs=[],versions=[]
 let size=0
 const language=lang
 for(const task of list){
  const name=task.key
  if(!bhaasa&&task.clip){
   for(const {info,value} of await speech.backup(task)){
    size+=value.size
    if(size>116*1024*1024||entries.length>=1999)throw Error('Use smaller filtered exports.')
    versions.push(info)
    entries.push({name:'versions/'+info.id+'.wav',data:new Uint8Array(await value.arrayBuffer())})
   }
  }
  if(!bhaasa&&(saved.has(drafts+name)||saved.has(prefix+name))){
   const draft=await request(store().get(drafts+name))||{prompt:task.prompt}
   const path=draft.input?'inputs/'+name+'.bin':null
   inputs.push({name,prompt:draft.prompt,path,type:draft.input?.type,reference:task.reference||task.clip?.text,source:task.source})
   if(path){
    size+=draft.input.size
    entries.push({name:path,data:new Uint8Array(await draft.input.arrayBuffer())})
   }
  }
  if(size>116*1024*1024||entries.length>=1999)throw Error('Use smaller filtered exports.')
  if(!saved.has(prefix+name))continue
  const {value,...meta}=await request(store().get(prefix+name))
  if(bhaasa)clips.push(clipMetadata(data,language,task,meta))
  files.push({name,...meta})
  const payload=value instanceof Blob?new Uint8Array(await value.arrayBuffer()):bytes(value)
  size+=payload.length
  if(size>118*1024*1024||files.length>1999)throw Error('Archive too large. Export smaller collections or filtered lists.')
  entries.push({name,data:payload})
 }
 if(!entries.length&&!inputs.length)return notify('No saved tasks to export')
 if(bhaasa)entries.push({name:'manifest.json',data:bytes({format:'bhaasa-audio-v1',clips})})
 else entries.push({name:'work.json',data:bytes({...workIdentity,source:'en',files,inputs,versions})})
 if(entries.reduce((n,e)=>n+e.data.length,0)>119*1024*1024)throw Error('Use smaller filtered exports.')
 download(entries,bhaasa?'bhaasa-audio-'+language:'bhaasa-work')
}
$('individual').onclick=()=>exportWork([current])
$('timeline').onclick=()=>download([{name:'timeline.json',data:bytes(productionIndex(data.courses[lang],lang,workIdentity.fingerprint))}],'timeline-'+lang)
$('manifest').onclick=async()=>{
 const list=jobs
 const records=await Promise.all(list.map(async t=>({
  id:t.key,label:t.label,status:state(t),source:t.source,reference:t.reference||t.clip?.text,
  prompt:(await request(store().get(drafts+t.key)))?.prompt||t.prompt
 })))
 download([{name:'tasks.json',data:bytes({...workIdentity,records})}],'task-manifest')
}
$('export').onclick=()=>exportWork(all.values())
$('bundle').textContent='Export current list ↓'
$('bundle').onclick=()=>exportWork(jobs)
$('bhaasa').onclick=()=>exportWork(jobs,true)
$('import').onclick=()=>$('archive').click()
$('archive').onchange=async()=>{
 const file=$('archive').files[0]
 $('archive').value=''
 if(!file)return
 const zip=await unpackZip(file)
 const read=name=>JSON.parse(new TextDecoder().decode(zip.get(name)))
 if(zip.has('manifest.json')&&!zip.has('work.json')){
  const {format,clips}=read('manifest.json')
  if(format!=='bhaasa-audio-v1'||!Array.isArray(clips))throw Error('Invalid Bhaasa archive.')
  const targets=new Map(),rows=new Map()
  const identity=c=>JSON.stringify([c.itemId,c.language,c.text,c.section,c.scope,c.gender])
  for(const [id,plan] of Object.entries(data.plans)){
   for(const clip of plan.clips){
    const key=plan.key+'/'+clip.file
    targets.set(identity(clipMetadata(data,id.split('-')[0],all.get(key),{})),key)
   }
  }
  for(const c of clips){
   const key=targets.get(identity(c))
   if(!key||saved.has(prefix+key)||takes.has(key)||rows.has(key))continue
   const bytes=zip.get(c.path)
   if(!bytes||bytes.length>20*1024*1024)throw Error('Missing or oversized recording.')
   const value=await checkWav(await toWav(new Blob([bytes])))
   rows.set(key,{value,reviewed:false,updated:new Date().toISOString(),model:'supplied'})
  }
  if(rows.size)await commit([...rows],true)
  render()
  return notify(rows.size+' clips imported · '+(clips.length-rows.size)+' existing, duplicate or unmatched clips skipped')
 }
 if(!zip.has('work.json'))throw Error('Select a studio work ZIP.')
 const manifest=read('work.json')
 if(!compatible(manifest,workIdentity)||!Array.isArray(manifest.files))throw Error('Different course revision or invalid backup')
 const rows=[]
 for(const d of manifest.inputs||[]){
  if(!all.has(d.name)||typeof d.prompt!=='string'||d.prompt.length>90000)throw Error('Invalid input')
  if(saved.has(drafts+d.name))continue
  let blob=null
  if(d.path){
   if(!zip.has(d.path))throw Error('Missing input')
   blob=await checkInput(new Blob([zip.get(d.path)],{type:d.type}),d.name.split('/')[0])
  }
  rows.push(['inputs/'+d.name,{prompt:d.prompt,input:blob}])
 }
 for(const item of manifest.files){
  const task=all.get(item.name)
  if(!task||!zip.has(task.key)||typeof item.reviewed!=='boolean')throw Error('Invalid backup task')
  if(saved.has(prefix+task.key))continue
  const value=task.clip?await checkWav(new Blob([zip.get(task.key)],{type:'audio/wav'})):parse(task,task.batch?JSON.stringify(read(task.key)):read(task.key))
  rows.push([task.key,{...(['firebase','gateway'].includes(item.provider)?{provider:item.provider}:{}),value,reviewed:item.reviewed,updated:item.updated,model:typeof item.model==='string'?item.model.slice(0,150):'manual'}])
 }
 if(manifest.versions?.length){
  const records=[]
  for(const {id,key,model,created,prompt,voice,provider} of manifest.versions){
   const task=all.get(key),path='versions/'+id+'.wav'
   if(!task?.clip||typeof id!=='string'||!/^[-a-f0-9]{36}$/.test(id)||!zip.has(path)||!Number.isFinite(created)||typeof model!=='string'||model.length>250||typeof (prompt??'')!=='string'||prompt?.length>90000)throw Error('Invalid saved take')
   const value=await checkWav(new Blob([zip.get(path)],{type:'audio/wav'}))
   records.push({job:{id,key,model,created,prompt,provider:provider==='firebase'?'firebase':'gateway',voice:String(voice||'').slice(0,100),label:task.label,state:'saved',batch:'restored'},
    row:{value,model,updated:new Date().toISOString(),reviewed:false}})
  }
  return speech.restore(records,rows)
 }
 if(rows.length)await commit(rows,true)
 render()
 notify(rows.length+' tasks restored. Existing work preserved.')
}
function pause(ms,signal){
 return new Promise((resolve,reject)=>{
  signal.throwIfAborted()
  const abort=()=>{clearTimeout(timer);reject(signal.reason)}
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},ms)
  signal.addEventListener('abort',abort,{once:true})
 })
}
async function generate(single){
 if(audio)return speech.start(single)
 if(speech.busy())return notify('Pause the speech queue before running other model requests.')
 if(controller||loading)return
 const model=speech.firebaseTaskModel()
 let url,token
 if(!model){
  url=new URL($('url').value)
  if(url.username||url.password||url.search||url.hash||!(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw Error('Use HTTPS or a local gateway.')
  token=$('token').value.trim()
  if(!token)throw Error('Enter the gateway session token.')
 }
 if(!['rpm','limit'].every(id=>$(id).value&&$(id).reportValidity()))throw Error('Check rate and run limit.')
 const list=(single?[current]:jobs).filter(t=>state(t)==='Pending'&&!takes.has(t.key)).slice(0,Number($('limit').value))
 if(!list.length)return notify('No pending tasks selected. Saved work is protected.')
 const savedResponse=record?(mode==='practice'?JSON.stringify(record.value,null,2):record.value):''
 if($('response').value!==savedResponse)return notify('Save or revert your response edits first.')
 if(list.some(t=>edits.get(t.key)?.response))return notify('Save or discard draft responses before generating this list.')
 const payload={asr:'prompts and WAV recordings',ocr:'prompts and images',practice:'practice prompts and card data',mt:'translation prompts'}[mode]
 if(model&&!confirm('Send '+payload+' for '+list.length+' task(s) to Firebase AI Logic using '+model+'? Charges may apply.'))return
 const interval=Math.max(60000/Number($('rpm').value),1000*Number($('wait').value))
 controller=new AbortController()
 const {signal}=controller
 lock(true)
 const report=msg=>$('taskProgress').textContent=$('queue').textContent=msg
 let done=0
 try{
  await keep()
  for(const task of list){
   signal.throwIfAborted()
   await show(jobs.indexOf(task))
   signal.throwIfAborted()
   if(record)continue
   const prompt=$('prompt').value
   const media=['asr','ocr'].includes(mode)?await encodeInput(input):undefined
   let result
   if(model){
    signal.throwIfAborted()
    report('Firebase · '+task.key+' · '+done+' of '+list.length+' saved')
    result=await firebaseTask({kind:mode,model,prompt,media,signal})
   }else{
    for(let attempt=0;attempt<3;attempt++){
     report('Generating '+task.key+' · '+done+' of '+list.length+' saved')
     const response=await fetch(url.href.replace(/\/$/,'')+'/generate',{
      method:'POST',redirect:'error',credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(180000)]),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({kind:mode,voice:task.clip?.gender,prompt,media})
     })
     if(response.status===429&&attempt<2){
      const delay=Math.max(interval,(Number(response.headers.get('Retry-After'))||60)*1000)
      report('Rate limited · retry in '+Math.ceil(delay/1000)+' seconds')
      await pause(delay,signal)
      continue
     }
     if(!response.ok)throw Error('Gateway '+response.status+' · '+(await response.text()).slice(0,140))
     result=await response.json()
     break
    }
   }
   const value=parse(task,result.text)
   signal.throwIfAborted()
   await keep()
   signal.throwIfAborted()
   await commit([[task.key,{value,provider:model?'firebase':'gateway',reviewed:false,updated:new Date().toISOString(),model:String(result.model||'gateway').slice(0,150)}]],true)
   await clearEdit(task)
   done++
   await show(index)
   if(done<list.length){
    report(done+' saved · waiting '+Math.ceil(interval/1000)+' seconds')
    await pause(interval,signal)
   }
  }
  report('Run complete · '+done+' saved for review')
 }catch(e){report((signal.aborted?'Paused':e.message)+' · '+done+' saved. Run pending to resume.')}
 finally{controller=null;lock(false);if($('filter').selectedIndex)refreshView()}
}
function parse(task,text){
 if(task.batch)return validate(task.batch,text)
 if(typeof text!=='string'||!text.trim()||text.length>20000)throw Error('Enter a short plain text response.')
 return text.trim()
}
$('repeatPhrase').onclick=()=>{
 const sample=$('sample')
 sample.currentTime=Math.max(0,sample.currentTime-3)
 sample.play().catch(e=>notify(e.message))
}
$('asrRate').onchange=()=>$('sample').playbackRate=+$('asrRate').value
$('magnify').onchange=()=>$('picture').style.width=$('magnify').value+'%'
$('ink').onclick=()=>$('ink').setAttribute('aria-pressed',String($('picture').classList.toggle('ink')))
function preview(){
 $('sample').pause()
 $('speechTools').hidden=mode!=='asr'||!input
 $('imageTools').hidden=mode!=='ocr'||!input
 $('imageView').scrollTo(0,0)
 $('sample').defaultPlaybackRate=+$('asrRate').value
 if(sourceUrl)URL.revokeObjectURL(sourceUrl)
 for(const id of ['picture','sample']){
  $(id).hidden=true
  $(id).removeAttribute('src')
 }
 if(input){
  sourceUrl=URL.createObjectURL(input)
  const el=$(mode==='ocr'?'picture':'sample')
  el.src=sourceUrl
  if(mode==='asr')el.playbackRate=+$('asrRate').value
  el.hidden=false
 }
}
async function checkInput(blob,kind){
 if(!blob||blob.size>4194304)throw Error('Supply one input up to 4 MB.')
 if(kind==='asr')return checkWav(blob)
 if(kind!=='ocr'||!['image/png','image/jpeg'].includes(blob.type))throw Error('Use PNG or JPEG.')
 const bitmap=await createImageBitmap(blob)
 bitmap.close()
 return blob
}
async function encodeInput(blob){
 await checkInput(blob,mode)
 const data=await new Promise((ok,fail)=>{
  const reader=new FileReader()
  reader.onload=()=>ok(reader.result.split(',')[1])
  reader.onerror=fail
  reader.readAsDataURL(blob)
 })
 return {mimeType:mode==='asr'?'audio/wav':blob.type,data}
}
async function keep(){
 const prompt=$('prompt').value.trim()
 if(!prompt||prompt.length>90000)throw Error('Enter a prompt under 90,000 characters.')
 if(prompt!==current.prompt.trim()||input||saved.has(drafts+current.key))
  await commit([['inputs/'+current.key,{prompt,input}]])
}
$('attachment').onchange=async()=>{
 const task=current
 const blob=await checkInput($('attachment').files[0],mode)
 if(task===current){input=blob;preview();edit()}
}
$('attach').onclick=$('keep').onclick=async()=>{
 const task=current
 const baseline=record?(mode==='practice'?JSON.stringify(record.value,null,2):record.value):''
 await keep()
 if(current===task&&$('response').value===baseline){await clearEdit(task);if(current===task)await show(index)}
 notify('Saved input and prompt locally')
}
$('reset').onclick=()=>{$('prompt').value=current.prompt;edit()}
$('one').onclick=()=>generate(true)
$('run').onclick=()=>generate(false)
$('stop').onclick=()=>controller?.abort()
for(const [id,label] of [['player','take'],['sample','ASR input'],['compare','saved version']])waveform($(id),label)
const shortcuts=$('keysEnabled')
shortcuts.checked=localStorage.getItem('studio.shortcuts')!=='off'
shortcuts.onchange=()=>localStorage.setItem('studio.shortcuts',shortcuts.checked?'on':'off')
document.addEventListener('keydown',e=>{
 if(!shortcuts.checked||e.defaultPrevented||e.isComposing||e.repeat||e.ctrlKey||e.metaKey||e.altKey||
    e.target.isContentEditable||e.target.closest('input,textarea,select,audio,video')||controller)return
 const key=e.key.toLowerCase()
 // show() discards stale reads by revision. Keep rapid navigation responsive during IndexedDB reads.
 if(loading&&key!=='arrowleft'&&key!=='arrowright')return
 if(recording&&key!=='r')return
 if(key==='?'){
  $('settings').open=true
  reveal($('keyHelp'))
  return
 }
 if(e.shiftKey)return
 if(key==='/'){e.preventDefault();$('find').focus();return}
 if(!jobs.length)return
 if(key==='s'&&!audio&&record&&!edits.has(current.key))return
 if(key==='p'){
  const player=$(audio?'player':'sample')
  if(player.hidden||!player.src)return
  e.preventDefault()
  if(player.paused)player.play().catch(err=>notify(err.message))
  else player.pause()
  return
 }
 const id=({arrowleft:'prev',arrowright:'next',s:'save',n:'pending',r:'record'})[key]
 if(!id||$(id).disabled||!$(id).getClientRects().length||$(id).closest('[inert]'))return
 e.preventDefault()
 $(id).click()
})
let speech
render()
const slot=new URLSearchParams(params).get('slot')
if(slot&&jobs.some(t=>t.key===slot))jump(slot)
speech=await speechQueue({
 prefix,read:key=>request(store().get(prefix+key)),commit,jump,pause,notify,
 view:()=>({audio,current,jobs,takes}),
 refresh:async key=>{if(!key)render();else if(jobs.length&&(current.key===key||$('filter').selectedIndex))await refreshView()}
})
if(!privateStudio&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')

$('stopRecording').onclick=()=>$('record').click()
let listening
document.addEventListener('play',e=>{
 if(!(e.target instanceof HTMLAudioElement))return
 if(listening!==e.target)listening?.pause()
 listening=e.target
 $('nativeBar').hidden=false
},true)
document.addEventListener('pause',e=>{
 if(e.target===listening)$('nativeBar').hidden=true
},true)
$('pauseAudio').onclick=()=>listening.pause()
$('stopAudio').onclick=()=>{listening.pause();listening.currentTime=0}
