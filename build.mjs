import {cp,mkdir,writeFile,readFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const root=resolve(process.argv[2])
const revision='1fadf4f5384a69368f0a1a5593bf7a885808aa8c'
assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),revision)
const {getCatalog}=await import(root+'/catalog.js')
const {sections,collection,recordingFiles,planZip}=await import(root+'/recording-plan.js')
const {numberPairs,numbers,DEFAULT_NUMBER_SETTINGS}=await import(root+'/numbers.js')
const {emptyProgress}=await import(root+'/learning.js')
await mkdir('docs',{recursive:true})
await cp('web','docs',{recursive:true})
await cp(root+'/zip.js','docs/zip.js')
// Both Pages apps share an origin. Keep Studio settings independent.
const client=await readFile(root+'/firebase-client.js','utf8')
assert.ok(client.includes("const KEY='bhaasa.firebase.web.v1'"))
await writeFile('docs/firebase-client.js',client.replace("const KEY='bhaasa.firebase.web.v1'","const KEY='bhaasa.studio.firebase.web.v1'"))
await mkdir('docs/vendor',{recursive:true})
for(const file of ['firebase-ai.js','firebase-ai.js.LEGAL.txt'])await cp(root+'/vendor/'+file,'docs/vendor/'+file)
const data={revision,sections,numbers,plans:{},courses:{}}
for(const lang of ['ml','fr']){
 const c=getCatalog(lang)
 const items=[...c.allItems]
 if(lang==='ml')items.push(...numberPairs.map(([t,en])=>({...t,meaning:en.ml,section:'numbers'})))
 assert.equal(new Set(items.map(i=>i.id)).size,items.length)
 data.courses[lang]={items,lessons:c.lessons.map(l=>({...l,items:l.items.map(i=>i.id)})),units:c.units,topics:c.soundTopics,progress:emptyProgress(lang)}
 for(const section in sections){
  if(lang==='fr'&&section==='numbers')continue
  const files=recordingFiles(collection(c,lang,section))
  const plan=JSON.parse(files['manifest.json'])
  assert.equal(plan.clips.length,4*plan.entries.length)
  data.plans[lang+'-'+section]=plan
  await writeFile('docs/'+plan.key+'.zip',new Uint8Array(await planZip(files).arrayBuffer()))
 }
 console.log(lang,items.length,items.filter(i=>!i.meaning||!i.ml).length)
}
await cp(root+'/data/tracing-guides.json','docs/tracing-guides.json')
console.log(Object.values(data.plans).reduce((n,p)=>n+p.clips.length,0),'clips')
const {FIREBASE_MODELS,FIREBASE_VOICES}=await import(root+'/firebase-client.js')
const {OCR_PROVIDERS}=await import(root+'/ocr-settings.js')
const {ASR_PROVIDERS}=await import(root+'/asr.js')
const {REVIEW_DAYS}=await import(root+'/repetition.js')
data.config={source:'en',targets:['ml','fr'],DEFAULT_NUMBER_SETTINGS,FIREBASE_MODELS,FIREBASE_VOICES,OCR_PROVIDERS,ASR_PROVIDERS,REVIEW_DAYS}
await writeFile('docs/data.json',JSON.stringify(data))
const {tasks}=await import('./web/tasks.js')
const prompts={}
for(const key in data.plans){
 const [lang,section]=key.split('-')
 for(const task of tasks(data,lang,section,false))prompts[task.key+'.txt']=task.prompt
}
await writeFile('docs/practice.zip',new Uint8Array(await planZip(prompts).arrayBuffer()))
await cp(root+'/data/test-audio','docs/test-audio',{recursive:true})
