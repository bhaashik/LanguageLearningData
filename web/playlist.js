import {unpackZip} from './zip.js'
import {studio,setupStudio,numberWav} from './studio.js'
import {toWav,checkWav} from './media.js'
const $=id=>document.getElementById(id)
export function downloadFile(blob,name){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(blob)
 link.download=name
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
export function matches(clip,voice){
 return !voice||clip.voice===voice||clip.voice.startsWith(voice+'-')
}
export function playlist(plan,load,write,refresh,current){
 const name=$('lang').selectedOptions[0].text
 const language=$('lang').value
 const voices=[language+'-male',language+'-female','en-male','en-female']
 const labels=[name+' · male',name+' · female','English · male','English · female']
 $('voices').replaceChildren(...['All four voices',name+' · both','English · both',...labels].map((label,i)=>new Option(label,['',language,'en',...voices][i])))
 const count=plan.entries.length
 $('from').max=$('to').max=$('to').value=count
 $('from').value=1
 $('prefsStatus').textContent=''
 const prefKey='studio.playback.'+plan.key
 const prefs=JSON.parse(localStorage.getItem(prefKey)||'{}')
 const controls=['origin','speed','repeat','from','to','vg','lg','eg']
 for(const id of controls)if(prefs[id])$(id).value=prefs[id]
 $('auto').checked=!!prefs.auto
 const choices=prefs.devices||{}
 function devices(){
  $('devices').hidden=$('origin').value!=='device'
  $('devices').replaceChildren()
  voices.forEach((voice,i)=>{
   const label=document.createElement('label'),select=document.createElement('select')
   label.textContent=labels[i]
   select.add(new Option('System default',''))
   for(const v of window.speechSynthesis?.getVoices()||[]){
    if(v.lang.toLowerCase().startsWith(voice.slice(0,2)))select.add(new Option(v.name,v.voiceURI))
   }
   select.value=choices[voice]||''
   select.onchange=()=>choices[voice]=select.value
   label.append(select)
   $('devices').append(label)
  })
 }
 devices()
 window.speechSynthesis?.addEventListener('voiceschanged',devices)
 $('origin').onchange=devices
 $('prefs').onclick=()=>{
  bounds()
  localStorage.setItem(prefKey,JSON.stringify({...Object.fromEntries(controls.map(id=>[id,$(id).value])),auto:$('auto').checked,devices:choices}))
  $('prefsStatus').textContent='Playback settings saved for this collection.'
 }
 const tracks=voices.map(v=>plan.clips.filter(c=>c.voice===v))
 const pairs=plan.entries.map((_,i)=>[tracks[0][i],tracks[2][i]].map(c=>({id:c.id,ml:c.spoken})))
 const key=c=>plan.key+'/'+c.file
 let run=0,player,alive=true,speaking=false
 function stop(){
  run++
  if(player){player.pause();URL.revokeObjectURL(player.src);player=null}
  if(speaking){speechSynthesis.cancel();speaking=false}
  $('playing').hidden=true
  $('now').textContent=''
 }
 const editor=setup()
 function setup(){
  const group={name,key:plan.key,pairs}
  $('continuous').innerHTML=studio(group)
  return setupStudio(group,{pause:stop,useSupplied:refresh},rows=>write(rows.map(r=>{
   const track=(r.english?2:0)+(r.profile.gender==='female'?1:0)
   return [key(tracks[track][r.order-1]),r.blob]
  })),downloadFile)
 }
 function bounds(){
  const a=+$('from').value,b=+$('to').value
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||a>b||b>count)throw Error('Choose entries in order from 1 to '+count)
  return [a,b]
 }
 $('batch').onchange=async e=>{
  const files=[...e.target.files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))
  e.target.value=''
  if(!files.length)return
  const [a,b]=bounds(),track=tracks[voices.indexOf($('voices').value)]
  if(!track||files.length>b-a+1)throw Error('Choose one voice and enough entries for these files.')
  if(!confirm('Replace '+$('voices').selectedOptions[0].text+' entries '+a+'–'+(a+files.length-1)+' starting with '+files[0].name+'?'))return
  const rows=[]
  for(const file of files){
   if(file.size>20*1024*1024)throw Error('Choose audio files under 20 MB each.')
   rows.push([key(track[a-1+rows.length]),await checkWav(await toWav(file))])
   if(!alive)return
  }
  await write(rows)
  if(alive)await refresh()
 }
 let demo
 async function testAudio(){
  if(demo)return demo
  const res=await fetch('test-audio/'+plan.key+'.zip')
  if(!res.ok)throw Error('Test recordings unavailable.')
  const zip=await unpackZip(await res.blob())
  const manifest=JSON.parse(new TextDecoder().decode(zip.get('manifest.json')))
  demo=new Map(manifest.clips.map(c=>[c.itemId+'/'+c.gender,zip.get(c.path)]))
  return demo
 }
 async function play(single,download){
  stop()
  editor.stop()
  $('player').pause()
  const token=run,source=$('origin').value
  const [a,b]=single?[current().order,current().order]:bounds()
  const [vg,lg,eg]=['vg','lg','eg'].map(id=>{
   if(!$(id).value||!$(id).checkValidity())throw Error('Check the pause durations.')
   return +$(id).value
  })
  const list=[]
  for(let i=a;i<=b;i++)for(let n=0;n<+$('repeat').value;n++)
   for(const track of tracks)if(matches(track[i-1],$('voices').value))list.push(track[i-1])
  if(download&&source==='device')throw Error('Device speech is playback only.')
  const context=new OfflineAudioContext(1,1,24000)
  const parts=[]
  let total=0,previous
  for(const c of list){
   if(token!==run)return
   let samples
   if(source==='demo'){
    const bytes=(await testAudio()).get(c.id+'/'+c.gender)
    if(!bytes)continue
    samples=(await context.decodeAudioData(await new Blob([bytes]).arrayBuffer())).getChannelData(0)
   }else if(source!=='device'){
    const row=await load(key(c))
    if(!row||source==='manual'&&!['manual','microphone','supplied'].includes(row.model))continue
    samples=(await context.decodeAudioData(await row.value.arrayBuffer())).getChannelData(0)
   }
   if(token!==run)return
   const gap=!previous?0:previous.order!==c.order||voices.indexOf(previous.voice)>=voices.indexOf(c.voice)?eg:previous.language!==c.language?lg:vg
   if(parts.length)parts.at(-1).pauseAfter=gap
   total+=(samples?.length||0)+gap*24000
   if(total>50*1024*1024)throw Error('Choose a shorter range under 100 MB.')
   parts.push({samples,c,pauseAfter:0})
   previous=c
  }
  if(token!==run)return
  if(!parts.length)throw Error('No matching recordings. Record a clip or choose another source.')
  $('hold').disabled=source!=='device'
  $('playing').hidden=download
  $('now').textContent=parts.length+' of '+list.length+' clips · '+source
  if(source==='device'){
   if(!window.speechSynthesis){stop();throw Error('Device speech unavailable.')}
   speaking=true
   for(const part of parts){
    if(token!==run)return
    const u=new SpeechSynthesisUtterance(part.c.spoken)
    u.lang=part.c.language
    u.voice=speechSynthesis.getVoices().find(v=>v.voiceURI===choices[part.c.voice])||null
    u.rate=+$('speed').value
    await new Promise((resolve,reject)=>{
     u.onend=resolve
     u.onerror=()=>{
      if(token!==run)return resolve()
      stop()
      reject(Error('Speech unavailable for '+u.lang))
     }
     speechSynthesis.speak(u)
    })
    await new Promise(resolve=>setTimeout(resolve,part.pauseAfter*1000))
   }
   if(token===run)stop()
   return
  }
  const blob=numberWav(parts)
  if(download)return downloadFile(blob,plan.key+'-'+a+'-'+b+'.wav')
  player=new Audio(URL.createObjectURL(blob))
  player.playbackRate=+$('speed').value
  player.onended=()=>{if(token===run)stop()}
  await resume(player,token)
 }
 async function resume(track,token){
  $('hold').disabled=true
  try{
   await track.play()
   if(token===run)$('hold').disabled=false
  }catch(e){if(token===run){stop();throw e}}
 }
 $('single').onclick=()=>play(true,false)
 $('range').onclick=()=>play(false,false)
 $('oneMix').onclick=()=>play(true,true)
 $('mix').onclick=()=>play(false,true)
 $('halt').onclick=stop
 $('hold').onclick=()=>{
  if(player)return player.paused?resume(player,run):player.pause()
  if(speaking)speechSynthesis.paused?speechSynthesis.resume():speechSynthesis.pause()
 }
 return {stop(){stop();editor.stop()},cleanup(){alive=false;window.speechSynthesis?.removeEventListener('voiceschanged',devices);stop();editor.cleanup()}}
}
