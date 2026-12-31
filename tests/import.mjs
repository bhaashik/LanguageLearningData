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
