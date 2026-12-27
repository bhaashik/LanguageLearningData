// Keep each waveform tied to its own player, including when a URL is replaced.
export function waveform(player,label){
 const box=document.createElement('div')
 box.hidden=true
 box.className='wave'
 box.innerHTML='<div class="track"><canvas width="960" height="100" aria-hidden="true"></canvas><input type="range" min="0" step="any" value="0"></div><div class="row"><output></output><button>−1 s</button><button>+1 s</button><button aria-pressed="false">Loop</button></div>'
 player.before(box)
 const canvas=box.querySelector('canvas'),ctx=canvas.getContext('2d')
 const slider=box.querySelector('input'),time=box.querySelector('output')
 const [back,forward,loop]=box.querySelectorAll('button')
 slider.setAttribute('aria-label','Seek in '+label)
 let version=0
 function reset(){
  version++
  box.hidden=true
  player.loop=false
  loop.setAttribute('aria-pressed','false')
 }
 new MutationObserver(reset).observe(player,{attributes:true,attributeFilter:['src']})
 function sync(){
  if(box.hidden)return
  slider.value=player.currentTime
  time.textContent=player.currentTime.toFixed(1)+' / '+player.duration.toFixed(1)+' s'
  slider.setAttribute('aria-valuetext',time.textContent)
  canvas.style.setProperty('--played',100*player.currentTime/player.duration+'%')
 }
 player.addEventListener('loadedmetadata',async()=>{
  const url=player.currentSrc,ticket=++version
  if(!url.startsWith('blob:')||!Number.isFinite(player.duration)||!player.duration)return
  try{
   const bytes=await (await fetch(url)).arrayBuffer()
   const buffer=await new OfflineAudioContext(1,1,16000).decodeAudioData(bytes)
   if(ticket!==version||url!==player.src)return
   const samples=buffer.getChannelData(0),step=samples.length/canvas.width
   ctx.clearRect(0,0,canvas.width,canvas.height)
   ctx.fillStyle='#dff7ac'
   for(let x=0;x<canvas.width;x+=3){
    let peak=0
    for(let i=Math.floor(x*step);i<Math.min(samples.length,(x+3)*step);i++)peak=Math.max(peak,Math.abs(samples[i]))
    const h=Math.max(1,peak*49)
    ctx.fillRect(x,50-h,2,2*h)
   }
   slider.max=player.duration
   box.hidden=false
   sync()
  }catch{
   // The native player remains available if a preview cannot be decoded.
   if(ticket===version)box.hidden=true
  }
 })
 for(const event of ['timeupdate','seeked','ended'])player.addEventListener(event,sync)
 slider.oninput=()=>{player.currentTime=+slider.value;sync()}
 back.onclick=()=>player.currentTime=Math.max(0,player.currentTime-1)
 forward.onclick=()=>player.currentTime=Math.min(player.duration,player.currentTime+1)
 loop.onclick=()=>{
  player.loop=!player.loop
  loop.setAttribute('aria-pressed',String(player.loop))
 }
}

export function monitor(stream,meter){
 if(!window.AudioContext)return ()=>{}
 const context=new AudioContext()
 const analyzer=context.createAnalyser()
 context.createMediaStreamSource(stream).connect(analyzer)
 const data=new Float32Array(analyzer.fftSize)
 meter.hidden=false
 const timer=setInterval(()=>{
  analyzer.getFloatTimeDomainData(data)
  let peak=0
  for(const value of data)peak=Math.max(peak,Math.abs(value))
  meter.value=peak
 },60)
 return ()=>{clearInterval(timer);meter.hidden=true;context.close()}
}
