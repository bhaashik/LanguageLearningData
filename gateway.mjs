import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {pathToFileURL} from 'node:url'

export function wav(pcm){
 const out=Buffer.alloc(44+pcm.length)
 out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8)
 out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22)
 out.writeUInt32LE(24000,24);out.writeUInt32LE(48000,28)
 out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);out.write('data',36)
 out.writeUInt32LE(pcm.length,40);pcm.copy(out,44)
 return out
}
export function gateway({token,key,origin,send=fetch,rpm=2}){
 let next=0,busy=false
 return createServer(async(req,res)=>{
  const fail=(status,message)=>{res.writeHead(status);res.end(message)}
  if(![origin,'http://localhost:8080','http://127.0.0.1:8080'].includes(req.headers.origin))return fail(403,'Origin denied')
  res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type')
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
  res.setHeader('Access-Control-Expose-Headers','Retry-After')
  res.setHeader('Cache-Control','no-store')
  if(req.method==='OPTIONS')return fail(204,'')
  if(req.method!=='POST'||!['/generate','/status'].includes(req.url))return fail(404,'Use POST /generate')
  if(req.headers.authorization!=='Bearer '+token)return fail(401,'Check the temporary access token.')
  if(!key)return fail(503,'Set GEMINI_API_KEY locally.')
  const tts=process.env.TTS_MODEL||'gemini-2.5-flash-preview-tts'
  if(req.url==='/status'){
   res.setHeader('Content-Type','application/json')
   return res.end(JSON.stringify({model:tts,rpm}))
  }
  let body=''
  try{
   req.setEncoding('utf8')
   for await(const chunk of req){
    body+=chunk
    if(body.length>5800000)return fail(413,'Request too large')
   }
   const {prompt,kind,voice,media,expectedModel}=JSON.parse(body)
   if(!['audio','practice','asr','ocr','mt'].includes(kind)||typeof prompt!=='string'||!prompt.trim())return fail(400,'Invalid task')
   if(['asr','ocr'].includes(kind)&&(!media||!['audio/wav','image/png','image/jpeg'].includes(media.mimeType)||typeof media.data!=='string'))return fail(400,'Missing media')
   const audio=kind==='audio'
   if(audio&&expectedModel&&expectedModel!==tts)return fail(409,'Model changed')
   const model=audio?tts:process.env.TEXT_MODEL||'gemini-2.5-flash'
   const generationConfig=audio?{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice==='male'?'Charon':'Kore'}}}}:kind==='practice'?{responseMimeType:'application/json'}:{}
   if(busy||Date.now()<next){
    res.setHeader('Retry-After',Math.max(2,Math.ceil((next-Date.now())/1000)))
    return fail(429,'Gateway rate limit')
   }
   busy=true
   next=Date.now()+60000/rpm
   try{
    const upstream=await send('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
     method:'POST',headers:{'x-goog-api-key':key,'Content-Type':'application/json'},
     body:JSON.stringify({contents:[{parts:media?[{text:prompt},{inlineData:{mimeType:media.mimeType,data:media.data}}]:[{text:prompt}]}],generationConfig}),signal:AbortSignal.timeout(150000)
    })
    if(!upstream.ok){
     if(upstream.status===429){
      const wait=Number(upstream.headers.get('retry-after'))||60
      next=Math.max(next,Date.now()+wait*1000)
      res.setHeader('Retry-After',wait)
     }
     return fail(upstream.status,'Gemini returned '+upstream.status+'. Check model, key and quota.')
    }
    const parts=(await upstream.json()).candidates?.[0]?.content?.parts||[]
    res.setHeader('Content-Type','application/json')
    if(audio){
     const inline=parts.find(p=>p.inlineData)?.inlineData
     if(!inline?.data||!/^audio\/(l16|pcm)/i.test(inline.mimeType))throw Error()
     res.end(JSON.stringify({model,wav:wav(Buffer.from(inline.data,'base64')).toString('base64')}))
    }else res.end(JSON.stringify({model,text:parts.map(p=>p.text||'').join('')}))
   }finally{busy=false}
  }catch{fail(502,'Invalid request or unavailable model response')}
 })
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const token=randomBytes(24).toString('hex')
 if(!process.env.GEMINI_API_KEY)throw Error('Set GEMINI_API_KEY in the local environment first.')
 gateway({token,key:process.env.GEMINI_API_KEY,origin:'https://bhaashik.github.io',rpm:Math.min(60,Math.max(1,Number(process.env.RPM)||2))})
 .listen(8787,'127.0.0.1',()=>console.log('Local gateway http://127.0.0.1:8787\nTemporary token '+token))
}
