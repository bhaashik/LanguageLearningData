// Use only the finished lesson mix. No microphone or screen capture.
export function videoType(){
 if(!globalThis.MediaRecorder?.isTypeSupported||!globalThis.AudioContext||!HTMLCanvasElement.prototype.captureStream)return
 return ['video/webm;codecs=vp8,opus','video/mp4'].find(type=>MediaRecorder.isTypeSupported(type))
}

export function slide(track,i){
 const cue=track.cues[i],chapter=track.chapters.findLast(c=>c.start<=cue.start)
 const target=c=>['Listen','Repeat'].includes(c.kind)
 const pause=cue.kind==='Recall'
 const heard=track.cues.slice(0,i).filter(c=>c.start>=chapter.start)
 const line=pause?(heard.findLast(target)||heard.at(-1)):cue
 const text=line?.itemId===cue.itemId?line.text:cue.text
 const guide=line&&target(line)&&text===chapter.title?
  [...new Set([chapter.roman,chapter.ipa,chapter.pronunciation,chapter.devanagari].filter(Boolean))].join('   ·   '):''
 // Pair only lines already heard in this chapter, including during recall.
 const other=line&&(target(line)||line.kind==='Meaning')?
  heard.findLast(c=>target(line)?c.kind==='Meaning':target(c)):null
 return {text,guide,paired:other?.text,kind:cue.kind,caption:cue.text}
}

function draw(ctx,track,i){
 const {text,kind,paired,guide,caption}=slide(track,i)
 ctx.fillStyle='#102d32'
 ctx.fillRect(0,0,1280,720)
 ctx.textAlign='center'
 ctx.textBaseline='middle'
 function block(value,y,size,height,color){
  if(!value)return
  let lines
  do{
   ctx.font=size+'px sans-serif, LessonML, LessonHI'
   lines=['']
   for(const word of value.split(/\s+/)){
    const next=(lines.at(-1)+' '+word).trim()
    if(lines.at(-1)&&ctx.measureText(next).width>1120)lines.push(word)
    else lines[lines.length-1]=next
   }
   if(lines.length*size*1.55<=height)break
   size-=2
  }while(size>14)
  ctx.fillStyle=color
  lines.forEach((s,j)=>ctx.fillText(s,640,y+(j-(lines.length-1)/2)*Math.min(size*1.55,height/lines.length),1120))
 }
 block('BHAASA    /    '+kind.toUpperCase()+'    ·    '+(i+1)+' / '+track.cues.length,62,26,50,'#6fe3c0')
 block(text,236,74,255,'#fff')
 block(guide,420,36,96,'#ffdb92')
 block(paired,530,40,116,'#c8e9e6')
 block(caption!==text?caption:track.title,650,28,85,'#90b9bd')
 ctx.fillStyle='#6fe3c0'
 ctx.fillRect(0,710,1280*(i+1)/track.cues.length,10)
}

export async function renderVideo(wav,track,signal,report){
 const mimeType=videoType()
 if(!mimeType)throw Error('Video export unavailable in this browser.')
 const audio=new AudioContext()
 let stream,recorder,frame
 const canvas=document.createElement('canvas')
 canvas.width=1280
 canvas.height=720
 const ctx=canvas.getContext('2d')
 try{
  await audio.resume()
  await Promise.all(['LessonML','LessonHI'].map(name=>document.fonts.load('40px '+name)))
  const source=audio.createBufferSource()
  source.buffer=await audio.decodeAudioData(await wav.arrayBuffer())
  signal.throwIfAborted()
  const dest=audio.createMediaStreamDestination()
  source.connect(dest)
  stream=canvas.captureStream(12)
  stream.addTrack(dest.stream.getAudioTracks()[0])
  recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:2000000})
  const chunks=[]
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
  const started=performance.now()
  await new Promise((resolve,reject)=>{
   const abort=()=>reject(signal.reason)
   const visibility=()=>{if(document.hidden)reject(Error('Keep this tab visible and retry video export.'))}
   signal.addEventListener('abort',abort,{once:true})
   document.addEventListener('visibilitychange',visibility)
   recorder.onerror=e=>reject(e.error)
   recorder.onstop=resolve
   source.onended=()=>{if(recorder.state==='recording')recorder.stop()}
   const start=audio.currentTime
   let i=0,last=-1,previous=-1
   function tick(){
    const sample=(audio.currentTime-start)*24000
    while(track.cues[i+1]?.start<=sample)i++
    const percent=Math.min(100,Math.floor(100*sample/track.samples))
    if(last!==i||previous!==percent){
     draw(ctx,track,i)
     stream.getVideoTracks()[0].requestFrame?.()
     if(previous!==percent)report(percent)
     previous=percent
     last=i
    }
    frame=requestAnimationFrame(tick)
   }
   recorder.start(1000)
   source.start(start)
   tick()
   visibility()
   function cleanup(){
    signal.removeEventListener('abort',abort)
    document.removeEventListener('visibilitychange',visibility)
   }
   recorder.addEventListener('stop',cleanup,{once:true})
  })
  if(!chunks.length)throw Error('The browser produced no video.')
  const drift=Math.abs((performance.now()-started)/1000-track.samples/24000)
  return {blob:new Blob(chunks,{type:mimeType.split(';')[0]}),drift}
 }finally{
  cancelAnimationFrame(frame)
  if(recorder?.state==='recording')recorder.stop()
  stream?.getTracks().forEach(t=>t.stop())
  await audio.close()
 }
}
