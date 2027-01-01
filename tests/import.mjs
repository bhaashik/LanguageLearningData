import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {sources} from '../content/catalog.mjs'
import {snapshot} from '../content/snapshot.mjs'
import {reviewCSV} from '../web/vocabulary-data.js'
import {extend,prepare,checkAppend} from '../vocabulary/import.mjs'
import {verify} from '../publishing/packages.mjs'

const version='1.1.0'
const secret='private-review-must-not-ship'
const files=[]
for(const lang of ['ml','fr']){
 const existing=sources[lang].items.find(i=>i.kind==='word')
 const lemma=lang==='fr'?'parapluie':'കുട'
 const row={lang,rank:'1',count:'20',raw:lemma,form:lemma,matchedIds:'',linkedId:'',lemma,english:'umbrella',
  example:lang==='fr'?'Un parapluie rouge.':'ചുവന്ന കുട',partOfSpeech:'noun',section:'words',
  sense:'rain protection',pronunciation:lang==='fr'?'paʁaplyi':'kuṭa',decision:'accept',reviewer:secret,notes:secret,aiModel:secret}
 const link={...row,decision:'link',rank:'2',matchedIds:existing.id,linkedId:existing.id,raw:existing.ml,form:existing.ml.normalize().toLowerCase()}
 const csv=reviewCSV([row,link])
 // A partial lesson must keep its checkpoint ID when later CSVs are appended.
 const more=sources[lang].items.filter(i=>i.kind==='word'&&i.id!==existing.id).slice(0,6)
 const appendix=reviewCSV(more.map((i,n)=>({...link,rank:String(n+3),raw:i.ml,
  form:i.ml.normalize().toLowerCase(),linkedId:i.id,matchedIds:i.id})))
 // A lesson composed entirely of links must reuse the existing review keys.
 const linked=extend([appendix],version)
 assert.deepEqual(linked.source[lang].items,sources[lang].items)
 assert.deepEqual(linked.source[lang].lessons.slice(-2).flatMap(l=>l.items),more.map(i=>i.id))
 assert.deepEqual(linked.source.recordings,sources.recordings)
 assert.equal(linked.summary[0].newRecordingSlots,0)
 const original=extend([csv],version).source[lang].lessons
 const expanded=extend([csv,appendix],'1.2.0').source[lang].lessons
 assert.deepEqual(expanded.slice(0,original.length),original)
 assert.deepEqual(expanded.slice(-2).map(l=>l.items.length),[5,1])
 assert.equal(new Set(expanded.map(l=>l.id)).size,expanded.length)
 files.push(csv)
 for(const change of [{decision:'pending'},{decision:'reject'},{reviewer:''},{example:'<b>unsafe</b>'},{decision:'link',linkedId:'stale'}])
  assert.throws(()=>extend([reviewCSV([{...row,...change}])],version))
 assert.throws(()=>extend([csv,csv],version))
}
const before=await snapshot()
const {candidate,bundle}=await prepare(files,version)
assert.equal(JSON.stringify(candidate.courses).includes(secret),false)
assert.notEqual(candidate.fingerprint,before.fingerprint)
await assert.rejects(verify(bundle))
for(const lang of ['ml','fr']){
 const now=candidate.courses[lang],old=before.courses[lang]
 assert.deepEqual(now.lessons.slice(0,-1),old.lessons)
 assert.deepEqual(now.items.filter(i=>!i.id.startsWith(lang+'-vocab-')),old.items)
 assert.equal(now.lessons.at(-1).items.length,2)
 assert.equal(now.lessons.at(-1).items[1],old.items.find(i=>i.kind==='word').id)
}
for(const [id,plan] of Object.entries(before.plans)){
 const next=candidate.plans[id]
 assert.deepEqual(next.entries.slice(0,plan.entries.length),plan.entries)
 assert.deepEqual(next.clips.filter(c=>c.order<=plan.entries.length),plan.clips)
 assert.equal(next.clips.length-plan.clips.length,id.endsWith('-words')?4:0)
}
assert.deepEqual((await snapshot()).fingerprint,before.fingerprint)
await checkAppend(bundle,candidate)
await assert.rejects(checkAppend(bundle,before),/previous words changed/)
const reordered=structuredClone(candidate)
reordered.plans['fr-words'].entries.reverse()
await assert.rejects(checkAppend(bundle,reordered),/previous recording order changed/)
if(process.env.FIXTURE_DIR)for(const [i,csv] of files.entries())
 await writeFile(process.env.FIXTURE_DIR+'/'+['ml','fr'][i]+'.csv',csv,{flag:'wx'})
console.log('Approved vocabulary, stable lessons, recording slots, private metadata and release isolation passed.')

import {tasks} from '../web/tasks.js'
import {slots} from '../web/collections.js'
import {approvedPack} from '../web/approved-pack.js'
import {packZip} from '../web/zip.js'
import {identity,privateRevision} from '../web/compatibility.js'
import {json,build} from '../publishing/packages.mjs'
const {contract,fingerprint}=candidate
const work=identity({revision:privateRevision(fingerprint),contract:{...contract,fingerprint,storageVersion:1}})
const {key,batch}=tasks(candidate,'fr','words',false).at(-1)
assert(batch.some(i=>i.id.startsWith('fr-vocab-')))
const rows=batch.map(({id,ml,meaning})=>({id,target:ml,answer:ml,english:meaning,
 question:'Recall',choices:[ml,'x','y','z'],hint:'Tip',custom:secret}))
const backup=reviewed=>packZip([{name:'work.json',data:json({...work,source:'en',files:[{name:key,reviewed}]})},
 {name:key,data:json(rows)}])
const jobs=slots(candidate,'ml-words'),j=jobs.find(j=>j.id.startsWith('ml-vocab-'))
const wav=Buffer.from('UklGRigAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQQAAAAAAAAA','base64')
const audio=await approvedPack([{itemId:j.id,text:j.text,section:j.section,language:j.languageCode,gender:j.gender,
 scope:j.scope,provider:'studio',voice:j.voice,model:'manual',mime:'audio/wav',blob:new Blob([wav]),review:{status:'approved'}}],jobs)
await assert.rejects(build(version,[backup(false)],candidate),/No reviewed/)
await assert.rejects(build(version,[backup(true)]),/Incompatible/)
const enriched=await build(version,[backup(true),audio],candidate)
assert.deepEqual((await verify(enriched,candidate)).packages.map(p=>p.kind),['core','practice','audio'])
for(const bytes of enriched.values())assert(!bytes.includes(secret))
if(process.env.FIXTURE_DIR)for(const [name,bytes] of enriched)await writeFile(process.env.FIXTURE_DIR+'/'+name,bytes)

import {productionIndex} from '../web/timeline.js'
for(const lang of ['ml','fr']){
 const course=candidate.courses[lang]
 const {entries}=productionIndex(course,lang,fingerprint)
 assert.deepEqual(entries.map(e=>e.itemId),course.lessons.flatMap(l=>l.items))
 assert.equal(new Set(entries.map(e=>e.id)).size,entries.length)
 assert(entries[0].comparisons.deva)
 assert(!JSON.stringify(entries).includes(secret))
 assert.equal(entries.at(-1).cues.at(-1).kind,'Repeat')
}
