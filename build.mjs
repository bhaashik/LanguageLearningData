import {cp,mkdir,writeFile,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {catalog,sources} from './content/catalog.mjs'
import {planZip} from './content/recording-plan.mjs'
import defaults from './studio-defaults.json' with {type:'json'}
import {tasks} from './web/tasks.js'

import {identity,storageKey as revision} from './web/compatibility.js'
const {courses,plans,archives}=catalog()
const {contract,numbers}=sources
const fingerprint=createHash('sha256').update(JSON.stringify({courses,plans,numbers,sections:contract.sections}))
 .update(await readFile('content/tracing-guides.json')).digest('hex')
for(const [lang,course] of Object.entries(courses))course.progress=defaults.progress[lang]
const data={revision,sections:contract.sections,numbers,plans,courses,config:defaults.config,
 contract:{...contract,storageVersion:1,fingerprint}}
identity(data)
const prompts={}
for(const key in plans){
 const [lang,section]=key.split('-')
 for(const task of tasks(data,lang,section,false))prompts[task.key+'.txt']=task.prompt
}
await mkdir('docs',{recursive:true})
await cp('web','docs',{recursive:true})
for(const file of ['tracing-guides.json','test-audio'])await cp('content/'+file,'docs/'+file,{recursive:true})
await writeFile('docs/data.json',JSON.stringify(data))
for(const [name,files] of Object.entries({...archives,practice:prompts})){
 await writeFile('docs/'+name+'.zip',new Uint8Array(await planZip(files).arrayBuffer()))
}
console.log('Built Studio',contract.contentVersion,fingerprint)

// Preserve the learner's entry-first audition order across all four voice tracks.
const pilot=plans['ml-phonetics']
const items=new Map(courses.ml.items.map(item=>[item.id,item]))
const jobs=[...pilot.clips].sort((a,b)=>a.order-b.order).map(clip=>{
 const item=items.get(pilot.entries[clip.order-1].id)
 const languageCode=clip.language.split('-')[0]
 return {...clip,section:item.section,scope:languageCode==='en'?'translation':item.kind,
  languageCode,voiceName:clip.gender==='male'?'Charon':'Kore'}
})
await writeFile('docs/sounds-plan.json',JSON.stringify(jobs))
