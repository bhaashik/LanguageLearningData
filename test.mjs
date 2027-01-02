import './tests/course-audio.mjs'
import './tests/production.mjs'
import './tests/import.mjs'
import './tests/vocabulary.mjs'
import './tests/packages.mjs'
import './tests/sounds.mjs'
import './tests/contract.mjs'
import assert from 'node:assert/strict'
import data from './docs/data.json' with {type:'json'}
import {tasks,validate} from './web/tasks.js'
const paths=new Set()
for(const [lang,course] of Object.entries(data.courses)){
 const ids=[]
 for(const section in data.sections){
  const plan=data.plans[lang+'-'+section]
  if(!plan)continue
  for(const job of tasks(data,lang,section,false)){
   ids.push(...job.batch.map(i=>i.id))
   const rows=job.batch.map(({id,ml,meaning})=>({id,target:ml,english:meaning,question:'test',choices:[ml,'alternative1','alternative2','alternative3'],answer:ml,hint:'test'}))
   assert.deepEqual(validate(job.batch,JSON.stringify(rows)),rows)
   rows[0].answer='wrong'
   assert.throws(()=>validate(job.batch,JSON.stringify(rows)))
   assert(!paths.has(job.key))
   paths.add(job.key)
  }
  for(const [i,job] of tasks(data,lang,section,true).entries()){
   assert.equal(job.prompt,plan.clips[i].prompt)
   assert(!paths.has(job.key))
   paths.add(job.key)
  }
 }
 assert.deepEqual(ids.sort(),course.items.map(i=>i.id).sort())
}
assert.equal(paths.size,2210)
console.log('All 182 practice batches and 2,028 audio paths checked.')

import {units} from './web/tasks.js'
import {clipMetadata} from './web/media.js'
import {gateway} from './gateway.mjs'
const keys=new Set()
for(const key in data.plans){
 const [lang,section]=key.split('-')
 for(const mode of ['practice','audio','asr','mt','ocr']){
  for(const task of units(data,lang,section,mode)){
   assert(!keys.has(task.key))
   keys.add(task.key)
   if(task.clip)assert.equal(clipMetadata(data,lang,task,{}).itemId,task.clip.id)
   if(mode==='asr')assert(paths.has(task.source))
  }
 }
}
assert.equal(keys.size,7094)
const origin='http://localhost:8080'
const server=gateway({origin,key:'fixture',token:'test',send:async(url,options)=>{
 const request=JSON.parse(options.body)
 assert.equal(request.contents[0].parts[0].text,'test')
 return Response.json({candidates:[{content:{parts:[{text:'answer'}]}}]})
}})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
try{
 const send=token=>fetch('http://127.0.0.1:'+server.address().port+'/generate',{
  method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},
  body:JSON.stringify({kind:'mt',prompt:'test'})
 })
 assert.equal((await send('wrong')).status,401)
 assert.equal((await (await send('test')).json()).text,'answer')
 assert.equal((await send('test')).status,429)
}finally{server.close()}
console.log('7,094 unique tasks, gateway access and throttling checked.')

for(const [gender,voice] of [['male','Charon'],['female','Kore']]){
 let calls=0
 const tts=gateway({origin,key:'fixture',token:'test',send:async(url,options)=>{
  calls++
  const config=JSON.parse(options.body).generationConfig
  assert.equal(config.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,voice)
  const inlineData={mimeType:'audio/L16',data:Buffer.alloc(4800).toString('base64')}
  return Response.json({candidates:[{content:{parts:[{inlineData}]}}]})
 }})
 await new Promise(resolve=>tts.listen(0,'127.0.0.1',resolve))
 try{
  const post=(path,body={},token='test')=>fetch('http://127.0.0.1:'+tts.address().port+'/'+path,{
   method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token},body:JSON.stringify(body)
  })
  assert.equal((await post('status',{},'bad')).status,401)
  const status=await (await post('status')).json()
  assert.deepEqual(Object.keys(status).sort(),['model','rpm'])
  const body={kind:'audio',prompt:'One clip',voice:gender,expectedModel:status.model}
  assert.equal((await post('generate',{...body,expectedModel:'changed-'+status.model})).status,409)
  assert.equal(calls,0)
  const clip=await (await post('generate',body)).json()
  assert.equal(clip.model,status.model)
  assert.equal(Buffer.from(clip.wav,'base64').toString('ascii',0,4),'RIFF')
  assert.equal(calls,1)
 }finally{tts.close()}
}
console.log('Gateway connection, model guard and both synthetic speech profiles passed.')
