import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {snapshot} from '../content/snapshot.mjs'
import {packZip,unpackZip} from '../web/zip.js'
import {tasks,validate} from '../web/tasks.js'
import {slots} from '../web/collections.js'
import {readApproved} from '../web/approved-pack.js'
import {identity,compatible,storageKey,privateRevision} from '../web/compatibility.js'

const baseline=await snapshot()
function context(candidate){
 const {courses,plans,contract,fingerprint}=candidate
 const data={courses,plans}
 const work=identity({revision:candidate===baseline?storageKey:privateRevision(fingerprint),contract:{...contract,storageVersion:1,fingerprint}})
 const batches=new Map()
 for(const key of Object.keys(plans)){
  for(const task of tasks(data,...key.split('-'),false))batches.set(task.key,task.batch)
 }
 return {data,work,batches}
}
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
export const json=value=>Buffer.from(JSON.stringify(value)+'\n')
export const parse=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
export const versionPattern=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const file=(name,data)=>({name,data})
const inventory=({name,data})=>({name,bytes:data.length,sha256:sha(data)})
const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]))
const coreFiles=({courses,plans,contract,numbers,tracing})=>[
 file('sections.json',json(contract.sections)),file('numbers.json',json(numbers)),
 file('tracing-guides.json',tracing),
 ...Object.entries(courses).map(([lang,course])=>file('courses/'+lang+'.json',json(course))),
 ...Object.entries(plans).map(([id,plan])=>file('plans/'+id+'.json',json({
  key:plan.key,entries:plan.entries,clips:plan.clips.map(({prompt,...clip})=>clip)
 })))
]

function practiceFiles(lang,files,batches){
 const result=[]
 for(const [key,batch] of batches){
  if(!key.startsWith(lang+'/')||!files.has(key))continue
  const cards=validate(batch,Buffer.from(files.get(key)).toString())
  result.push(file(key,json(cards.map(c=>pick(c,['id','target','english','question','choices','answer','hint'])))))
 }
 assert(result.length,'No reviewed practice batches for '+lang)
 return result
}

// Only the simple PCM container produced by Studio. Extra metadata chunks
// can disclose recorder and location details. Never rewrite an approved take.
function validateWav(bytes){
 assert(bytes.length>44&&bytes.toString('latin1',0,4)==='RIFF'&&bytes.toString('latin1',8,16)==='WAVEfmt '
  &&bytes.readUInt32LE(4)===bytes.length-8&&bytes.readUInt32LE(16)===16
  &&bytes.readUInt16LE(20)===1&&bytes.toString('latin1',36,40)==='data'
  &&bytes.readUInt32LE(40)===bytes.length-44,'Invalid WAV or extra metadata chunks')
 const channels=bytes.readUInt16LE(22),rate=bytes.readUInt32LE(24),bits=bytes.readUInt16LE(34)
 const frame=channels*bits/8
 assert([1,2].includes(channels)&&[8,16,24,32].includes(bits)&&rate>0&&rate<=192000
  &&bytes.readUInt16LE(32)===frame&&bytes.readUInt32LE(28)===rate*frame
  &&(bytes.length-44)%frame===0,'Invalid WAV sample format')
}

async function audioFiles(id,blob,data){
 const jobs=slots(data,id)
 const clips=await readApproved(blob,jobs)
 const order=new Map(jobs.map((j,i)=>[j.file,i]))
 const rows=[],files=[]
 for(const c of clips){
  assert.equal(c.mime,'audio/wav','Course audio requires approved WAV recordings')
  const bytes=Buffer.from(await c.blob.arrayBuffer())
  validateWav(bytes)
  const row=pick(c,['path','itemId','language','text','section','scope','gender','provider','model','voice','mime'])
  if(c.origin==='gateway')row.origin='gateway'
  rows.push(row)
  files.push(file(c.path,bytes))
 }
 rows.sort((a,b)=>order.get(a.path)-order.get(b.path))
 files.sort((a,b)=>order.get(a.name)-order.get(b.name))
 return [file('audio.json',json({format:'bhaasa-audio-v1',approval:id+'-v1',clips:rows})),...files]
}

async function archive(files){
 return Buffer.from(await packZip(files).arrayBuffer())
}

// Recreate canonical payloads on verification. No extraction to the filesystem.
export async function build(version,inputs=[],candidate=baseline){
 // Optional media and practice inputs must match the exact authoring snapshot.
 const {data,work,batches}=context(candidate)
 const {courses,plans,contract,fingerprint}=candidate
 const {contentVersion,sourceLanguage,provenance}=contract
 assert(typeof version==='string'&&versionPattern.test(version),'Expected a numeric release version')
 const packages=[]
 async function add(id,kind,langs,files,counts,collection=null){
  assert(!packages.some(p=>p.meta.id===id),'Duplicate package '+id)
  const meta={
   id,kind,version,collection,counts,
   courses:langs.map(lang=>contract.courses[lang]),
   dependencies:packages.length?[pick(packages[0].meta,['id','version','sha256'])]:[],
   review:{core:'unapproved',practice:'reviewed',audio:'approved'}[kind]
  }
  const manifest={format:'bhaasa-course-pack',schemaVersion:1,contentVersion,sourceLanguage,
   fingerprint,provenance,requires:{courseReader:1},...meta,files:files.map(inventory)}
  const data=await archive([file('manifest.json',json(manifest)),...files])
  assert(data.length<=120*1024*1024,'Course pack exceeds reader limit')
  const name=id+'-v'+version+'.zip'
  packages.push({meta:{...meta,...inventory(file(name,data))},data})
 }
 await add('bhaasa-core','core',Object.keys(courses),coreFiles(candidate),{
  items:Object.values(courses).reduce((n,c)=>n+c.items.length,0),plans:Object.keys(plans).length,
  slots:Object.values(plans).reduce((n,p)=>n+p.clips.length,0)
 })
 const practice=new Map(),audio=new Map()
 for(const blob of inputs){
  const files=await unpackZip(blob)
  assert(!(files.has('work.json')&&files.has('manifest.json')),'Ambiguous source archive')
  if(files.has('work.json')){
   const m=parse(files.get('work.json'))
   assert(compatible(m,work)&&Array.isArray(m.files),'Incompatible Studio backup')
   const seen=new Set()
   for(const {name,reviewed} of m.files){
    assert(!seen.has(name),'Duplicate task')
    seen.add(name)
    if(reviewed!==true||!batches.has(name))continue
    assert(files.has(name)&&!practice.has(name),'Missing or duplicate reviewed batch')
    practice.set(name,files.get(name))
   }
   assert(m.files.some(r=>r.reviewed===true&&batches.has(r.name)),'No reviewed practice in backup')
  }else{
   assert(files.has('manifest.json'),'Expected an approved audio ZIP')
   const {approval}=parse(files.get('manifest.json'))
   const id=Object.keys(plans).find(k=>approval===k+'-v1')
   assert(id&&!audio.has(id),'Missing, duplicate or unsupported audio approval')
   audio.set(id,blob)
  }
 }
 for(const lang of Object.keys(courses)){
  if(![...practice.keys()].some(k=>k.startsWith(lang+'/')))continue
  const files=practiceFiles(lang,practice,batches)
  await add('bhaasa-'+lang+'-practice','practice',[lang],files,{
   batches:files.length,cards:files.reduce((n,f)=>n+batches.get(f.name).length,0)
  })
 }
 for(const id of [...audio.keys()].sort()){
  const files=await audioFiles(id,audio.get(id),data)
  await add('bhaasa-'+id+'-audio','audio',[id.split('-')[0]],files,{clips:files.length-1},id)
 }
 const index={format:'bhaasa-course-index',schemaVersion:1,version,contentVersion,fingerprint,
  sourceLanguage,provenance,publication:contract.publication,requires:{courseReader:1},
  packages:packages.map(p=>p.meta)}
 return new Map([['index.json',json(index)],...packages.map(p=>[p.meta.name,p.data])])
}

export async function verify(bundle,candidate=baseline){
 const {work}=context(candidate)
 const index=parse(bundle.get('index.json'))
 assert(index.format==='bhaasa-course-index'&&index.schemaVersion===1&&index.packages?.length,'Invalid index')
 const inputs=[]
 for(const meta of index.packages){
  const bytes=bundle.get(meta.name)
  assert(bytes&&bytes.length===meta.bytes&&sha(bytes)===meta.sha256,'Missing or damaged '+meta.name)
  if(meta.kind==='core')continue
  const files=await unpackZip(new Blob([bytes]))
  files.delete('manifest.json')
  if(meta.kind==='practice'){
   const rows=[...files.keys()].map(name=>({name,reviewed:true}))
   files.set('work.json',json({...work,source:'en',files:rows}))
  }else{
   assert(meta.kind==='audio'&&files.has('audio.json'),'Unknown package type')
   files.set('manifest.json',files.get('audio.json'))
   files.delete('audio.json')
  }
  inputs.push(packZip([...files].map(([name,data])=>file(name,data))))
 }
 const expected=await build(index.version,inputs,candidate)
 assert.equal(expected.size,bundle.size,'Unexpected release files')
 for(const [name,bytes] of expected)assert(bytes.equals(bundle.get(name)),'Noncanonical or incompatible '+name)
 return index
}
