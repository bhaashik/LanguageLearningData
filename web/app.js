import {tasks,validate} from './tasks.js'
import {packZip} from './zip.js'
const $=id=>document.getElementById(id)
const request=req=>new Promise((ok,fail)=>{
 req.onsuccess=()=>ok(req.result)
 req.onerror=()=>fail(req.error)
})
const data=await (await fetch('data.json')).json()
const open=indexedDB.open('bhaasa-data-studio',1)
open.onupgradeneeded=()=>open.result.createObjectStore('work')
const db=await request(open)
const store=()=>db.transaction('work').objectStore('work')
const prefix=data.revision+'/'
const saved=new Set(await request(store().getAllKeys()))
let lang='ml',section='words',audio=false,index=0,jobs,current,record,timer
function notify(msg){
 $('notice').textContent=msg
 clearTimeout(timer)
 timer=setTimeout(()=>$('notice').textContent='',5000)
}
window.onunhandledrejection=e=>notify(e.reason.message)
function render(reset=true){
 const groups=$('groups')
 groups.replaceChildren()
 for(const [id,name] of Object.entries(data.sections)){
  const plan=data.plans[lang+'-'+id]
  if(!plan)continue
  const list=tasks(data,lang,id,audio)
  const button=document.createElement('button')
  button.textContent=name
  const count=document.createElement('b')
  count.textContent=list.length
  button.append(count)
  button.onclick=()=>{section=id;render()}
  groups.append(button)
  if(section!==id)continue
  button.className='active'
  jobs=list
  $('title').textContent=name
  $('plan').href=plan.key+'.zip'
  $('job').replaceChildren(...jobs.map((j,i)=>new Option(j.label,i)))
 }
 $('practice').className=audio?'':'active'
 $('speech').className=audio?'active':''
 show(reset?0:index)
}
async function show(i){
 index=i
 const task=current=jobs[i]
 $('job').value=i
 $('pos').textContent=(i+1)+' / '+jobs.length
 $('prev').disabled=i===0
 $('next').disabled=i===jobs.length-1
 $('prompt').value=task.prompt
 $('prompt').scrollTop=0
 $('response').hidden=audio
 $('file').hidden=!audio
 $('file').value=''
 clearPlayer()
 $('response').value=''
 $('save').disabled=$('review').disabled=true
 const done=jobs.filter(j=>saved.has(prefix+j.key)).length
 $('count').textContent=done+' OF '+jobs.length+(audio?' CLIPS':' BATCHES')+' SAVED'
 $('progress').max=jobs.length
 $('progress').value=done
 const result=await request(store().get(prefix+task.key))
 if(current!==task)return
 record=result
 $('status').textContent=record?.reviewed?'Reviewed':record?'Saved':'Pending'
 $('save').disabled=false
 $('review').disabled=!record||record.reviewed
 if(record&&audio)play(record.value)
 if(record&&!audio)$('response').value=JSON.stringify(record.value,null,2)
}
function clearPlayer(){
 const player=$('player')
 if(player.src)URL.revokeObjectURL(player.src)
 player.removeAttribute('src')
 player.hidden=true
}
function play(blob){
 clearPlayer()
 $('player').src=URL.createObjectURL(blob)
 $('player').hidden=false
}
$('file').onchange=()=>{
 $('review').disabled=true
 if($('file').files.length)play($('file').files[0])
}
$('response').oninput=()=>{$('review').disabled=true}
async function save(reviewed){
 const task=current
 let value=record?.value
 if(!reviewed){
  if(audio){
   value=$('file').files[0]
   if(!value||value.size<=44||await value.slice(0,4).text()!=='RIFF'||await value.slice(8,12).text()!=='WAVE')throw Error('Select a WAV recording.')
   await new OfflineAudioContext(1,1,44100).decodeAudioData(await value.arrayBuffer())
  }else value=validate(task.batch,$('response').value)
 }
 if(current!==task)return
 const tx=db.transaction('work','readwrite')
 tx.objectStore('work').put({value,reviewed,updated:new Date().toISOString()},prefix+task.key)
 tx.onabort=()=>notify('Save failed. Check device storage.')
 tx.oncomplete=()=>{
  saved.add(prefix+task.key)
  if(current===task)show(index)
  notify(reviewed?'Marked reviewed':'Saved locally')
 }
}
$('save').onclick=()=>save(false)
$('review').onclick=()=>save(true)
$('lang').onchange=()=>{
 lang=$('lang').value
 if(section==='numbers'&&lang==='fr')section='words'
 render()
}
$('practice').onclick=()=>{audio=false;render()}
$('speech').onclick=()=>{audio=true;render()}
$('job').onchange=()=>show(Number($('job').value))
$('prev').onclick=()=>show(index-1)
$('next').onclick=()=>show(index+1)
$('pending').onclick=()=>{
 for(let n=1;n<=jobs.length;n++){
  const i=(index+n)%jobs.length
  if(!saved.has(prefix+jobs[i].key))return show(i)
 }
 notify('Collection complete')
}
$('copy').onclick=async()=>{
 await navigator.clipboard.writeText(current.prompt)
 notify('Prompt copied')
}
$('export').onclick=async()=>{
 const entries=[],files=[]
 const bytes=obj=>new TextEncoder().encode(JSON.stringify(obj,null,2))
 for(const key of [...saved].sort()){
  if(!key.startsWith(prefix))continue
  const {value,...meta}=await request(store().get(key))
  const name=key.slice(prefix.length)
  files.push({name,...meta})
  entries.push({name,data:value instanceof Blob?new Uint8Array(await value.arrayBuffer()):bytes(value)})
 }
 if(!files.length)return notify('Save a response or recording first.')
 entries.push({name:'work.json',data:bytes({revision:data.revision,source:'en',files})})
 const link=document.createElement('a')
 link.href=URL.createObjectURL(packZip(entries))
 link.download='bhaasa-work.zip'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
render()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')
