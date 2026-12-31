import {slots,pilot} from './web/collections.js'
import {cp,mkdir,writeFile} from 'node:fs/promises'
import {snapshot} from './content/snapshot.mjs'
import {planZip} from './content/recording-plan.mjs'
import defaults from './studio-defaults.json' with {type:'json'}
import {tasks} from './web/tasks.js'

import {identity,storageKey,privateRevision} from './web/compatibility.js'
import {pathToFileURL} from 'node:url'
export async function writeStudio(candidate,dir){
 const {courses,plans,archives,contract,numbers,fingerprint}=structuredClone(candidate)
 const revision=dir==='docs'?storageKey:privateRevision(fingerprint)
 for(const [lang,course] of Object.entries(courses))course.progress=defaults.progress[lang]
 const data={revision,sections:contract.sections,numbers,plans,courses,config:defaults.config,
  contract:{...contract,storageVersion:1,fingerprint}}
 identity(data)
 const prompts={}
 for(const key in plans){
  const [lang,section]=key.split('-')
  for(const task of tasks(data,lang,section,false))prompts[task.key+'.txt']=task.prompt
 }
 await mkdir(dir,{recursive:true})
 await cp(new URL('./web/',import.meta.url),dir,{recursive:true})
 for(const file of ['tracing-guides.json','test-audio'])await cp(new URL('./content/'+file,import.meta.url),dir+'/'+file,{recursive:true})
 await writeFile(dir+'/data.json',JSON.stringify(data))
 for(const [name,files] of Object.entries({...archives,practice:prompts})){
  await writeFile(dir+'/'+name+'.zip',new Uint8Array(await planZip(files).arrayBuffer()))
 }
 console.log('Built Studio',contract.contentVersion,fingerprint)

 await writeFile(dir+'/sounds-plan.json',JSON.stringify(slots(data,pilot)))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await writeStudio(await snapshot(),'docs')
