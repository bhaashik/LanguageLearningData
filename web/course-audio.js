import {packZip} from './zip.js'

const rate=24000
const encode=text=>new TextEncoder().encode(text)
const clean=text=>text.replace(/[\u0000-\u001f"\u007f\u2028\u2029]/g,' ').trim()
const pad=n=>String(n).padStart(2,'0')
function stamp(sample){
 const frames=Math.floor(sample*75/rate)
 return [Math.floor(frames/4500),Math.floor(frames/75)%60,frames%75].map(pad).join(':')
}

// Only sample values enter the output. Strip source metadata and mix channels.
export function decoder(){
 const ctx=new OfflineAudioContext(1,1,rate)
 return async blob=>{
  const audio=await ctx.decodeAudioData(await blob.arrayBuffer())
  if(!audio.length||audio.duration>600)throw Error('Use nonempty clips up to ten minutes long.')
  const samples=new Float32Array(audio.length)
  for(let ch=0;ch<audio.numberOfChannels;ch++){
   const channel=audio.getChannelData(ch)
   for(let i=0;i<samples.length;i++)samples[i]+=channel[i]/audio.numberOfChannels
  }
  const bytes=new Uint8Array(samples.length*2),view=new DataView(bytes.buffer)
  for(let i=0;i<samples.length;i++)view.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true)
  return bytes
 }
}

function wave(parts,samples,chapters){
 // RIFF cue points refer to frames in the data chunk. adtl labels use the same IDs.
 const labels=chapters.map(c=>encode(c.title))
 const sizes=labels.map(b=>4+b.length+1+(b.length+1)%2)
 const listSize=4+sizes.reduce((n,size)=>n+8+size,0)
 const bytes=new Uint8Array(44+samples*2+12+24*chapters.length+8+listSize)
 const v=new DataView(bytes.buffer)
 let p=0
 const put=b=>{bytes.set(b,p);p+=b.length}
 const tag=s=>put(encode(s))
 const u32=n=>{v.setUint32(p,n,true);p+=4}
 const u16=n=>{v.setUint16(p,n,true);p+=2}
 tag('RIFF');u32(bytes.length-8);tag('WAVEfmt ');u32(16);u16(1);u16(1)
 u32(rate);u32(2*rate);u16(2);u16(16);tag('data');u32(samples*2)
 for(const part of parts)put(part)
 tag('cue ');u32(4+24*chapters.length);u32(chapters.length)
 chapters.forEach(({start},i)=>{
  u32(i+1);u32(start);tag('data');u32(0);u32(0);u32(start)
 })
 tag('LIST');u32(listSize);tag('adtl')
 labels.forEach((label,i)=>{
  tag('labl');u32(5+label.length);u32(i+1);put(label);p+=sizes[i]-4-label.length
 })
 return bytes
}

// Use the same frame offsets as the player, including explicit recall pauses.
export function captions(cues,samples){
 const time=frame=>{
  const ms=Math.round(frame*1000/rate)
  return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60]
   .map(pad).join(':')+'.'+String(ms%1000).padStart(3,'0')
 }
 return 'WEBVTT\n\n'+cues.map((cue,i)=>{
  const end=cues[i+1]?.start??samples
  const text=cue.text.replace(/\s+/g,' ').trim().replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  return time(cue.start)+' --> '+time(end)+'\n'+text+'\n\n'
 }).join('')
}

export async function renderCourse(base,rows,source,{signal,decode=decoder(),report=()=>{}}={}){
 if(!rows.length||rows.some(r=>!r.seconds&&!['approved','reviewed'].includes(source(r)?.status)))
  throw Error('Fill every gap and review all drafts before exporting audio.')
 const lessons=new Map()
 for(const row of rows){
  if(!lessons.has(row.lessonId))lessons.set(row.lessonId,[])
  lessons.get(row.lessonId).push(row)
 }
 const guides=new Map((base.entries||[]).map(({itemId,roman,ipa,devanagari,pronunciation})=>
  [itemId,{roman,ipa,devanagari,pronunciation}]))
 const tracks=[],files=[],playlist=['#EXTM3U']
 let size=0,number=0
 for(const [lessonId,lines] of lessons){
  const parts=[],chapters=[],cues=[],cache=new Map()
  const title=clean(lines[0].kind==='Lesson'?lines[0].text:
   base.entries?.find(e=>e.lessonId===lessonId)?.title||lessonId)
  const stem=base.lang+'-'+String(++number).padStart(3,'0')
  const name=stem+'.wav'
  let samples=0
  report(number,lessons.size,title)
  for(const row of lines){
   signal?.throwIfAborted()
   if(chapters.at(-1)?.itemId!==row.itemId){
    const target=lines.find(r=>r.itemId===row.itemId&&r.kind==='Listen')
    chapters.push({itemId:row.itemId,title:clean(target?.text||row.text),start:samples,...guides.get(row.itemId)})
   }
   let pcm
   if(row.seconds)pcm=new Uint8Array(rate*2*row.seconds)
   else{
    const {blob}=source(row)
    if(!cache.has(blob))cache.set(blob,await decode(blob))
    pcm=cache.get(blob)
   }
   signal?.throwIfAborted()
   if(!pcm.length||pcm.length%2)throw Error('Invalid decoded audio.')
   if(size+samples*2+pcm.length>119*1024*1024)throw Error('Course exceeds the ZIP limit. Export individual lessons.')
   cues.push({start:samples,kind:row.kind,text:row.text,itemId:row.itemId})
   parts.push(pcm)
   samples+=pcm.length/2
  }
  const data=wave(parts,samples,chapters)
  size+=data.length
  files.push({name,data},{name:stem+'.vtt',data:encode(captions(cues,samples))})
  const sheet=['TITLE "'+title+'"','FILE "'+name+'" WAVE']
  chapters.forEach((ch,i)=>sheet.push('  TRACK '+pad(i+1)+' AUDIO','    TITLE "'+ch.title+'"','    INDEX 01 '+stamp(ch.start)))
  files.push({name:stem+'.cue',data:encode(sheet.join('\r\n')+'\r\n')})
  tracks.push({name,title,lessonId,samples,chapters,cues})
  playlist.push('#EXTINF:'+Math.round(samples/rate)+','+title,name)
 }
 const index={format:'bhaasa-listening-v1',lang:base.lang,fingerprint:base.fingerprint,rate,tracks}
 files.push({name:'course.m3u8',data:encode(playlist.join('\n')+'\n')},
  {name:'chapters.json',data:encode(JSON.stringify(index))})
 const zip=packZip(files)
 if(zip.size>120*1024*1024)throw Error('Course exceeds 120 MB. Export individual lessons.')
 return {zip,index,wav:tracks.length===1?new Blob([files[0].data],{type:'audio/wav'}):null}
}
