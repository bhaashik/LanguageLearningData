import {defaultTaskModel,taskModel} from './firebase-tasks.js'
import {firebaseClient, FIREBASE_PROJECT, FIREBASE_MODELS, firebaseModel,
 loadFirebaseSettings, saveFirebaseSettings, clearFirebaseSettings,
 completedResponse, pcmToWav} from './firebase-client.js'
import {checkWav} from './media.js'
const $=id=>document.getElementById(id)
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('')
const pending=j=>['queued','sending','waiting'].includes(j.state)
const failed=j=>['failed','interrupted'].includes(j.state)
const voice=c=>c.gender==='male'?'Charon':'Kore'

export async function speechQueue({prefix,read,commit,view,jump,refresh,pause,notify}){
 const preferences='bhaasa.studio.speech.v1'
 const direct=()=>$('provider').value==='firebase'
 const compatible=(job,c)=>(job.provider||'gateway')===c.provider&&job.model===c.model
 const name='studio-speech-'+prefix
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(name):null
 const key='speech/jobs'
 const file=id=>'speech/audio/'+id
 const load=async()=>await read(key)||{items:[],next:0}
 let queue=await load(),connection,runner,paused=false,previewUrl,selected,processing=false
 const items=()=>queue.items
 const versions=task=>items().filter(j=>j.key===task.key&&j.state==='saved')
 const setStatus=text=>{$('report').textContent=text}
 function draw(){
  const {current,audio}=view()
  const list=items()
  $('activity').hidden=!list.length
  for(const id of ['provider','saveFirebase','clearFirebase','check','ttsModel','taskModel','webKey','siteKey'])$(id).disabled=!!runner
  $('suspend').disabled=!runner||paused
  $('resume').disabled=!!runner||!list.some(pending)
  $('cancel').disabled=!list.some(pending)
  const waiting=list.filter(pending).length
  $('goQueue').disabled=!list.length
  $('queueBar').hidden=!waiting&&!runner
  $('inspectQueue').textContent='Queue · '+waiting
  $('quickPause').textContent=runner?'Pause':'Resume'
  $('quickPause').disabled=runner?paused:!waiting
  $('quickPause').onclick=()=>$(runner?'suspend':'resume').click()
  $('quickStop').disabled=!waiting
  $('retry').disabled=!!runner||!list.some(failed)
  const batch=list.at(-1)?.batch
  const latest=list.filter(j=>j.batch===batch)
  const count=latest.filter(j=>j.state==='saved').length
  $('meter').max=latest.length||1
  $('meter').value=count
  const active=list.find(j=>['sending','waiting'].includes(j.state))
  const summary=[count+'/'+latest.length+' saved in last batch',list.filter(pending).length+' pending',list.filter(failed).length+' need attention']
  if(active)summary.push(active.state+' · '+active.label)
  if(paused)summary.push('Paused')
  $('meter').setAttribute('aria-label',summary.join(', '))
  $('activity').querySelector('strong').textContent='Speech queue · '+summary.join(' · ')
  $('historyList').replaceChildren(...list.slice().reverse().map(j=>{
   const btn=document.createElement('button')
   btn.textContent=j.state+' · '+j.label+(j.error?' · '+j.error:'')
   btn.onclick=()=>{
    jump(j.key)
    if(j.state==='saved'){
     $('version').value=j.id
     $('versions').open=true
     preview()
     $('versions').scrollIntoView({block:'center'})
    }
   }
   if(!failed(j))return btn
   const row=document.createElement('div'),dismiss=document.createElement('button')
   dismiss.textContent='Dismiss failure'
   dismiss.onclick=()=>exclusive(async()=>{
    const entry=items().find(x=>x.id===j.id)
    if(entry&&failed(entry)){entry.state='dismissed';await save()}
   })
   row.append(btn,dismiss)
   return row
  }))
  if(!audio||!current)return
  const choices=versions(current).sort((a,b)=>b.created-a.created)
  $('generate').textContent=choices.length?'✦ Regenerate':'✦ Generate'
  $('versions').hidden=!choices.length
  $('choose').title=$('drop').title=runner?'Pause generation first':''
  $('generatedHelp').textContent=runner?'You can listen now. Pause the queue to change the active take.':'Use a take to include it in playlists and learner exports.'
  $('versionTitle').textContent=choices.length+' saved takes · Listen and compare'
  const previous=$('version').value
  $('version').replaceChildren(...choices.map(j=>new Option(j.model+' · '+new Date(j.created).toLocaleString(),j.id)))
  if(choices.some(j=>j.id===previous))$('version').value=previous
  if(selected!==$('version').value)preview()
 }
 async function preview(){
  const id=selected=$('version').value
  const player=$('compare')
  player.pause()
  if(previewUrl)URL.revokeObjectURL(previewUrl)
  player.removeAttribute('src')
  $('listenVersion').disabled=$('choose').disabled=$('drop').disabled=true
  const job=items().find(j=>j.id===id)
  if(!job)return
  const row=await read(file(id))
  if(!row||id!==selected)return
  $('description').textContent=job.label+(job.provider==='firebase'?' · Firebase':'')+' · '+(job.voice||'Previous take')+'\n'+(job.prompt||'')
  player.src=previewUrl=URL.createObjectURL(row.value)
  $('listenVersion').disabled=$('choose').disabled=$('drop').disabled=false
 }
 $('version').onchange=preview
 $('compare').onplay=()=>$('player').pause()
 $('player').addEventListener('play',()=>$('compare').pause())
 function update(){
  const {audio,current}=view()
  providerUI()
  $('generation').hidden=!audio
  $('stop').hidden=audio
  $('compare').pause()
  if(audio&&current){
   $('scope').textContent=current.clip.voice+' · '+voice(current.clip)+' · '+current.clip.spoken+'\nMissing uses the voice filter and playlist range. Each result saves separately for review.'

  }
  draw()
 }
 async function save(extra=[]){
  await commit([[key,queue],...extra])
  channel?.postMessage('changed')
  draw()
 }
 if(channel)channel.onmessage=async()=>{if(!processing){queue=await load();draw()}}
 function setup(){
  $('settings').open=true
  $('settings').scrollIntoView({block:'center'})
  $('provider').focus({preventScroll:true})
 }
 $('taskSetup').onclick=$('connect').onclick=setup
 function status(text){
  $('checkResult').textContent=$('connection').textContent=text
 }
 function providerUI(){
  $('firebaseSetup').hidden=!direct()
  $('gatewaySetup').hidden=$('gatewayHelp').hidden=direct()
  $('taskSetup').textContent=direct()?'Firebase settings & generation':'Gateway settings & generation'
  $('connect').textContent=direct()?'Firebase settings':'Connect Gemini'
 }
 function disconnect(){connection=null;status('Disconnected')}
 const settings=loadFirebaseSettings()
 $('project').textContent=FIREBASE_PROJECT.projectId
 $('webKey').value=settings.apiKey
 $('siteKey').value=settings.siteKey
 $('ttsModel').value=FIREBASE_MODELS.tts
 $('taskModel').value=defaultTaskModel
 try{
  const prefs=JSON.parse(localStorage.getItem(preferences))
  if(prefs?.model)$('ttsModel').value=firebaseModel('tts',prefs.model)
  if(prefs?.taskModel)$('taskModel').value=taskModel(prefs.taskModel)
  if(prefs?.direct&&settings.apiKey&&settings.siteKey)$('provider').value='firebase'
 }catch{}
 for(const id of ['url','token','webKey','siteKey','ttsModel','taskModel'])$(id).oninput=disconnect
 $('provider').onchange=()=>{
  disconnect()
  providerUI()
  if(!direct()){
   localStorage.setItem(preferences,JSON.stringify({direct:false}))
   firebaseClient.reset()
  }
 }
 $('saveFirebase').onclick=async()=>{
  const model=firebaseModel('tts',$('ttsModel').value)
  const textModel=taskModel($('taskModel').value)
  saveFirebaseSettings({apiKey:$('webKey').value,siteKey:$('siteKey').value})
  $('ttsModel').value=model
  $('taskModel').value=textModel
  localStorage.setItem(preferences,JSON.stringify({direct:true,model,taskModel:textModel}))
  disconnect()
  await firebaseClient.reset()
  status('Saved locally · check connection when ready')
 }
 $('clearFirebase').onclick=async()=>{
  clearFirebaseSettings()
  localStorage.removeItem(preferences)
  $('webKey').value=$('siteKey').value=''
  $('ttsModel').value=FIREBASE_MODELS.tts
  $('taskModel').value=defaultTaskModel
  disconnect()
  await firebaseClient.reset()
  status('Firebase settings cleared')
 }
 function requireConfig(){
  const config=loadFirebaseSettings()
  if(!config.apiKey||!config.siteKey||config.apiKey!==$('webKey').value.trim()||config.siteKey!==$('siteKey').value.trim()){
   setup()
   throw Error('Save both public Firebase settings first.')
  }
  return config
 }
 async function checkFirebase(){
  const config=requireConfig()
  const model=firebaseModel('tts',$('ttsModel').value)
  status('Checking Firebase App Check…')
  connection=null
  try{
   await firebaseClient.check()
   if(!direct()||model!==firebaseModel('tts',$('ttsModel').value)||config.apiKey!==$('webKey').value.trim()||config.siteKey!==$('siteKey').value.trim())return
   // Studio prompts already include speaking instructions. Avoid wrapping them twice.
   connection={provider:'firebase',host:'Firebase AI Logic · '+FIREBASE_PROJECT.projectId,model,rpm:60,
    async synthesize(job,signal){
     const {response}=await firebaseClient.generate('tts',[{text:job.prompt}],{model,voice:job.voice,signal})
     return pcmToWav(completedResponse(response))
    }}
   status('App Check passed · '+FIREBASE_PROJECT.projectId)
   return connection
  }catch(e){status('Firebase check failed');throw e}
 }
 async function check(){
  if(direct())return checkFirebase()
  const raw=$('url').value.trim(),token=$('token').value.trim()
  if(!raw||!token){setup();throw Error('Enter the gateway URL and session token, then check the connection.')}
  const u=new URL(raw)
  if(u.username||u.password||u.search||u.hash||!(u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('Use HTTPS or a local gateway.')
  connection=null
  status('Checking gateway…')
  const base=u.href.replace(/\/$/,'')
  const post=(path,body,signal)=>fetch(base+path,{method:'POST',redirect:'error',credentials:'omit',signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
  try{
   const response=await post('/status',{},AbortSignal.timeout(10000))
   if(!response.ok)throw Error('Gateway '+response.status+' · check the token and gateway version.')
   const {model,rpm}=await response.json()
   if(!model||!Number.isFinite(rpm)||rpm<=0)throw Error('Invalid gateway configuration.')
   if(direct()||raw!==$('url').value.trim()||token!==$('token').value.trim())return
   connection={provider:'gateway',post,model,rpm,host:u.host}
   status('Connected · '+model)
   return connection
  }catch(e){status('Connection failed');throw e}
 }
 $('check').onclick=check
 async function exclusive(action,quiet=false){
  if(!navigator.locks){if(!quiet)notify('Speech generation requires Web Locks in a secure browser.');return}
  await navigator.locks.request(name,{ifAvailable:true},async lock=>{
   if(!lock){if(!quiet)notify('Speech queue busy. Pause the active tab first.');return}
   processing=true
   try{
    queue=await load()
    // The browser releases the lock on tab exit. Never resend an uncertain request.
    let changed=false
    for(const j of items()){
     if(j.state==='sending'){j.state='interrupted';j.error='Check billing before retrying';changed=true}
     if(j.state==='waiting'){j.state='queued';changed=true}
    }
    if(changed)await save()
    await action()
   }catch(e){
    queue=await load()
    setStatus(e.message)
    notify(e.message)
   }finally{processing=false;runner=null;draw()}
  })
 }
 function interval(c){
  if(!['limit','rpm'].every(id=>$(id).value&&$(id).reportValidity()))throw Error('Check the request and run limits.')
  return Math.max(60000/Math.min(c.rpm,+$('rpm').value),1000*+$('wait').value)
 }
 async function start(single){
  const {current,jobs,audio,takes}=view()
  if(!audio||$('deck').hidden)return
  const prompt=$('prompt').value.trim()
  const from=+$('from').value,to=+$('to').value
  if(!single&&(!from||!to||from>to||!$('from').reportValidity()||!$('to').reportValidity()))throw Error('Check the playlist range.')
  const range=single?[current]:jobs.filter(t=>t.clip.order>=from&&t.clip.order<=to)
  const c=connection||await check()
  if(!c)return
  const gap=interval(c),limit=+$('limit').value
  return exclusive(async()=>{
   if(items().some(pending))throw Error('Resume or cancel pending speech first.')
   const batch=crypto.randomUUID(),entries=[]
   let skipped=0
   for(const task of range){
    const {clip,key}=task
    if(!single&&(takes.has(key)||versions(task).length||await read(key))){skipped++;continue}
    if(entries.length>=limit)continue
    const text=task===current?prompt:(await read('inputs/'+key))?.prompt||task.prompt
    if(!text.trim()||text.length>90000)throw Error('Check the prompt for '+key)
    const fingerprint=await hash(JSON.stringify([prefix,key,clip.spoken,text,c.provider,c.model,clip.gender]))
    const previous=items().find(j=>j.fingerprint===fingerprint&&['interrupted','failed'].includes(j.state))
    if(previous){
     if(single)throw Error('Review this job in queue history and retry or dismiss it first.')
     skipped++
     continue
    }
    entries.push({batch,id:crypto.randomUUID(),key,label:clip.voice+' #'+clip.order+' · '+clip.spoken,voice:voice(clip),gender:clip.gender,prompt:text,fingerprint,provider:c.provider,model:c.model,gap,state:'queued',attempts:0,created:Date.now()})
   }
   if(!entries.length)return notify('No missing clips in the selected range.')
   const tracks=new Map()
   for(const j of entries){
    const track=j.label.split(' ')[0]
    tracks.set(track,(tracks.get(track)||0)+1)
   }
   const summary=Array.from(tracks,([track,n])=>track+' × '+n).join(', ')
   if(!confirm(['Generate '+entries.length+' clip(s) with '+c.model+' at '+c.host+'?',summary,single?entries[0].prompt:skipped+' skipped · '+(range.length-skipped-entries.length)+' beyond limit '+limit+' · minimum '+Math.ceil((entries.length-1)*gap/1000)+' seconds','Sends text to Gemini. Charges may apply.'+(c.provider==='gateway'?' One rate-limit retry per clip.':'')].join('\n')))return
   queue.items.push(...entries)
   await save()
   await run(c)
  })
 }
 // Adapted from LanguageLearning numbers-audio.js. Space requests, retry one
 // short 429 and stop on longer quota delays. Persist the deadline across reloads.
 async function run(c){
  const gap=interval(c)
  if(items().some(j=>pending(j)&&!compatible(j,c)))throw Error('Reconnect to the original model or cancel pending jobs.')
  runner=new AbortController()
  paused=false
  const signal=runner.signal
  for(const j of items().filter(pending)){
   if(paused||signal.aborted)break
   try{
    while(true){
     if(queue.next>Date.now()){
      j.state='waiting'
      await save()
      setStatus('Next request at '+new Date(queue.next).toLocaleTimeString())
      while(Date.now()<queue.next&&!paused)await pause(Math.min(1000,queue.next-Date.now()),signal)
     }
     signal.throwIfAborted()
     if(paused){j.state='queued';await save();break}
     j.state='sending'
     j.attempts++
     queue.next=Date.now()+Math.max(gap,j.gap)
     await save()
     signal.throwIfAborted()
     setStatus('Generating '+j.label)
     let value
     if(c.synthesize){
      value=await checkWav(await c.synthesize(j,signal))
     }else{
      const response=await c.post('/generate',{kind:'audio',voice:j.gender,prompt:j.prompt,expectedModel:j.model},AbortSignal.any([signal,AbortSignal.timeout(180000)]))
      if(response.status===429){
       const delay=(Number(response.headers.get('Retry-After'))||60)*1000
       queue.next=Math.max(queue.next,Date.now()+delay)
       if(j.attempts===1&&delay<=120000)continue
      }
      if(!response.ok)throw Error('Gateway '+response.status+' · check access, model and quota.')
      const result=await response.json()
      if(result.model!==j.model||typeof result.wav!=='string')throw Error('Unexpected speech response')
      value=await checkWav(new Blob([Uint8Array.from(atob(result.wav),c=>c.charCodeAt(0))],{type:'audio/wav'}))
     }
     signal.throwIfAborted()
     j.state='saved'
     await save([[file(j.id),{value,provider:j.provider,model:j.model,updated:new Date().toISOString(),reviewed:false}]])
     setStatus('Ready to listen · '+j.label+' · open saved takes or queue history.')
     break
    }
   }catch(e){
    if(signal.aborted)break
    j.state=['AbortError','TimeoutError','TypeError','QuotaExceededError'].includes(e.name)?'interrupted':'failed'
    j.error=e.message
    paused=true
    await save()
    setStatus('Stopped · '+j.error)
    break
   }
  }
  if(signal.aborted){
   for(const j of items().filter(pending))j.state=j.state==='sending'?'interrupted':'cancelled'
   await save()
   setStatus('Cancelled. Check any interrupted request before retrying.')
  }else if(paused&&!items().some(failed))setStatus('Paused. Resume when ready.')
 }
 $('suspend').onclick=()=>{paused=true;setStatus('Pausing after the current request…');draw()}
 $('cancel').onclick=()=>{
  if(runner)return runner.abort()
  return exclusive(async()=>{
   for(const j of items().filter(pending))j.state='cancelled'
   await save()
   setStatus('Pending requests cancelled.')
  })
 }
 const restart=async retry=>{
  const c=connection||await check()
  if(!c)return
  return exclusive(async()=>{
   const list=items().filter(j=>pending(j)||retry&&failed(j))
   if(!list.length)return
   interval(c)
   if(list.length>+$('limit').value)throw Error('Raise the run limit to '+list.length+' or cancel pending work.')
   if(list.some(j=>!compatible(j,c)))throw Error('Reconnect to the original speech provider and model.')
   if(!confirm('Send '+list.length+' stored prompts to '+c.host+' · '+c.model+'? Interrupted requests may have been billed.'))return
   for(const j of list)if(failed(j)){j.state='queued';j.attempts=0;delete j.error}
   await save()
   await run(c)
  })
 }
 $('resume').onclick=()=>restart(false)
 $('retry').onclick=()=>restart(true)
 $('generate').onclick=()=>start(true)
 $('missing').onclick=()=>start(false)
 async function change(remove){
  const id=selected
  return exclusive(async()=>{
   const j=items().find(j=>j.id===id&&j.state==='saved')
   const {current,takes}=view()
   if(!j||current.key!==j.key)return
   if(remove){
    if(!confirm('Delete this saved version? The active take will stay unchanged.'))return
    j.state='discarded'
    await save([[file(id),null]])
    return
   }
   if(takes.has(j.key))throw Error('Save or discard the unsaved recording first.')
   const row=await read(file(id))
   const old=await read(j.key)
   if(j.prompt&&j.prompt.trim()!==$('prompt').value.trim()&&!confirm('This take used a different prompt. Use it anyway?'))return
   if(old&&!confirm('Use this take and keep the current audio in saved versions?'))return
   const extra=[[j.key,{...row,provider:row.provider||j.provider,reviewed:false,updated:new Date().toISOString()}]]
   if(old){
    const archive={id:crypto.randomUUID(),key:j.key,label:j.label,model:old.model||'manual',created:Date.now(),state:'saved',batch:'archive'}
    queue.items.unshift(archive)
    extra.push([file(archive.id),old])
   }
   if(view().current.key!==j.key||view().takes.has(j.key))throw Error('Selection changed. Choose again.')
   await commit([[key,queue],...extra],false,{key:j.key,updated:old?.updated})
   channel?.postMessage('changed')
   draw()
   await refresh(j.key)
   notify('Active take saved. Listen before marking reviewed.')
  })
 }
 $('choose').onclick=()=>change(false)
 $('drop').onclick=()=>change(true)
 await exclusive(async()=>{},true)
 if(items().some(pending))setStatus('Reconnect and resume when ready. No requests start automatically.')
 update()
 // Only completed audio and its prompt belong in a portable backup.
 async function backup(task){
  return Promise.all(versions(task).map(async j=>{
   const row=await read(file(j.id))
   if(!row)throw Error('Saved takes changed. Export again.')
   const {id,key,model,created,prompt,voice,provider}=j
   return {info:{id,key,model,created,prompt,voice,provider},value:row.value}
  }))
 }
 async function restore(records,rows){
  return exclusive(async()=>{
   const ids=new Set(items().map(j=>j.id))
   for(const {job,row} of records){
    if(ids.has(job.id))continue
    ids.add(job.id)
    queue.items.unshift(job)
    rows.push([file(job.id),row])
   }
   await commit([...rows,[key,queue]],true)
   channel?.postMessage('changed')
   draw()
   refresh()
   notify('Work restored. Existing clips preserved.')
  })
 }
 function firebaseTaskModel(){
  if(!direct())return null
  requireConfig()
  return taskModel($('taskModel').value)
 }
 return {start,update,backup,restore,firebaseTaskModel,busy:()=>!!runner}
}
