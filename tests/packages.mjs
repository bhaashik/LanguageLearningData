import assert from 'node:assert/strict'
import {mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {build,verify,json,parse,sha} from '../publishing/packages.mjs'
import {draft,load,writeVersion} from '../publishing/release.mjs'
import {packZip,unpackZip} from '../web/zip.js'
import {tasks} from '../web/tasks.js'
import {slots} from '../web/collections.js'
import {approvedPack} from '../web/approved-pack.js'
import data from '../docs/data.json' with {type:'json'}

const version='1.0.0',secret='private-fixture-do-not-ship'
const entries=values=>packZip(Object.entries(values).map(([name,value])=>({name,data:json(value)})))
const [first,second]=tasks(data,'fr','words',false)
const cards=first.batch.map(({id,ml,meaning})=>({id,target:ml,answer:ml,english:meaning,
 question:'Question',choices:[ml,'x','y','z'],hint:'Tip',custom:secret}))
function work(reviewed=true,revision=data.revision,rows=cards){
 return entries({'work.json':{source:'en',revision,inputs:[secret],files:[
  {name:first.key,reviewed},{name:second.key,reviewed:false},{name:'asr/private.json',reviewed:true}]},
  [first.key]:rows,[second.key]:secret,'asr/private.json':secret})
}
const group=slots(data,'ml-phonetics'),j=group[0]
const wav=Buffer.from('UklGRigAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQQAAAAAAAAA','base64')
const clip={itemId:j.id,text:j.text,section:j.section,language:j.languageCode,gender:j.gender,
 scope:j.scope,provider:'studio',voice:j.voice,model:'manual',mime:'audio/wav',blob:new Blob([wav]),review:{status:'approved'}}
const audio=await approvedPack([clip],group)
const bundle=await build(version,[audio,work()])
const index=await verify(bundle)
assert.deepEqual(index.packages.map(p=>p.kind),['core','practice','audio'])
const [core,practice,speech]=index.packages
assert.deepEqual(core.counts,{items:1428,plans:11,slots:2028})
assert.deepEqual(practice.counts,{batches:1,cards:first.batch.length})
assert.equal(speech.counts.clips,1)
const repeat=await build(version,[work(),audio])
for(const meta of index.packages){
 const bytes=bundle.get(meta.name)
 assert(bytes.equals(repeat.get(meta.name)))
 assert(!bytes.includes(secret))
 const files=await unpackZip(new Blob([bytes]))
 const m=parse(files.get('manifest.json'))
 assert.equal(m.files.length,files.size-1)
 for(const f of m.files){
  assert.equal(f.sha256,sha(files.get(f.name)))
  assert.equal(f.bytes,files.get(f.name).length)
 }
 if(meta===core){
  assert(!('progress' in parse(files.get('courses/ml.json'))))
  assert(!('prompt' in parse(files.get('plans/ml-phonetics.json')).clips[0]))
 }else assert.equal(m.dependencies[0].sha256,core.sha256)
 if(meta===speech)assert(wav.equals(files.get(j.file)))
}
await assert.rejects(build('../bad'))
await assert.rejects(build(version,[work(false)]),/No reviewed/)
await assert.rejects(build(version,[work(true,'wrong')]),/Incompatible/)
await assert.rejects(build(version,[work(true,data.revision,[])]),/Expected/)
await assert.rejects(build(version,[work(),work()]),/duplicate/)
await assert.rejects(build(version,[entries({'manifest.json':{format:'bhaasa-audio-v1'}})]),/approval/)
await assert.rejects(build(version,[await approvedPack([{...clip,blob:new Blob(['invalid'])}],group)]),/WAV/)
const damaged=new Map(bundle)
damaged.delete(core.name)
await assert.rejects(verify(damaged),/Missing/)
damaged.set(core.name,Buffer.from('corrupt'))
await assert.rejects(verify(damaged),/damaged/)
const altered=structuredClone(index)
altered.packages[1].dependencies[0].sha256='wrong'
await assert.rejects(verify(new Map(bundle).set('index.json',json(altered))),/incompatible/)
const base=await build(version)
const dir=await mkdtemp(join(tmpdir(),'bhaasa-pack-test-'))
const saved=await writeVersion(dir,base)
await load(saved)
await assert.rejects(writeVersion(dir,base),/EEXIST/)
let calls=0
const receipt={version,repository:'bhaashik/LanguageLearningData',status:'approved',rights:'cleared',
 visibility:'public',reference:'synthetic-test-only',indexSha256:sha(base.get('index.json'))}
const mock=args=>{
 calls++
 assert(args.includes('--draft')&&args.includes('--verify-tag'))
 assert.equal(args[2],'course-v1.0.0')
}
await assert.rejects(draft(base,[],mock),/decision/)
await assert.rejects(draft(bundle,[receipt],mock),/private/)
await assert.rejects(draft(base,[{...receipt,rights:'pending'}],mock),/clearance/)
await assert.rejects(draft(base,[{...receipt,indexSha256:'wrong'}],mock),/clearance/)
assert.equal(calls,0)
await draft(base,[receipt],mock)
assert.equal(calls,1)
console.log('Course packs passed reproducibility, privacy, integrity, dependency and release controls.')
