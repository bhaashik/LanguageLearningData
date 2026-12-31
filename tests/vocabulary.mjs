import assert from 'node:assert/strict'
import {readReview,reviewCSV,validate,accepted} from '../web/vocabulary-data.js'
import {sources} from '../content/catalog.mjs'
const word=sources.fr.items.find(i=>i.kind==='word')
const row={lang:'fr',rank:'1',raw:word.ml,count:'120',form:word.ml.normalize().toLowerCase(),
 flags:'verify sense',matchedIds:word.id,glosses:word.meaning,lemma:word.ml,english:word.meaning,
 sense:'test',partOfSpeech:'noun',section:'words',pronunciation:'sample',reviewer:'test',
 example:'Hello, "world"\nline two',notes:'',decision:'link',linkedId:word.id}
const read=items=>readReview(reviewCSV(items),sources)
assert.deepEqual(read([row]),[row])
assert.ok(accepted(row))
for(const change of [{decision:'unknown'},{reviewer:''},{decision:'defer'},{decision:'reject'},
 {linkedId:'missing'},{section:'unavailable'},{lemma:''},{example:''}]){
 assert.throws(()=>validate({...row,...change}))
}
assert.throws(()=>read([row,row]),/duplicate/)
assert.throws(()=>read([{...row,form:'wrong'}]),/Stale/)
assert.throws(()=>readReview('"unfinished',sources),/Unclosed/)
assert.throws(()=>read([row,{...row,rank:'2',lang:'ml'}]),/mixed/)
assert.equal(read([{...row,notes:'=1+1'}])[0].notes,"'=1+1")
console.log('Vocabulary CSV, matching and decision checks passed.')

import {suggest,candidates} from '../web/vocabulary-ai.js'
const draft={...row,decision:'pending',lemma:'',linkedId:'',notes:'private'}
const model='gemini-2.5-flash'
const controller=new AbortController()
const reply=changes=>async({prompt,kind})=>{
 assert.deepEqual(JSON.parse(prompt),{term:row.raw,language:'French'})
 assert.equal(kind,'vocabulary')
 return {text:JSON.stringify({...row,term:row.raw,decision:'accept',reviewer:'untrusted',english:'overwrite',example:'Valid sentence.',...changes})}
}
const result=await suggest(draft,model,controller.signal,reply({}))
assert.equal(result.lemma,row.lemma)
assert.equal(result.decision,'pending')
assert.equal(result.reviewer,draft.reviewer)
assert.equal(result.english,draft.english)
assert.equal(result.notes,'private')
assert.equal(result.aiModel,model)
assert.equal(draft.lemma,'')
for(const changes of [{term:'mismatch'},{lemma:''},{section:'other'},{english:42},{example:'x'.repeat(501)}]){
 await assert.rejects(suggest(draft,model,controller.signal,reply(changes)),/Uncertain/)
}
await assert.rejects(suggest(row,model,controller.signal,reply({})),/pending/)
await assert.rejects(suggest(draft,model,controller.signal,async()=>({text:'{'})),/Invalid draft/)
await assert.rejects(suggest(draft,model,controller.signal,async args=>{
 controller.abort()
 return reply({})(args)
}),{name:'AbortError'})
const pending={decision:'pending',lemma:'',sense:'',partOfSpeech:'',english:'',example:'',section:'',pronunciation:''}
const queue=Array.from({length:9},(_,rank)=>({...pending,rank}))
assert.deepEqual(candidates([row,draft,...queue],row),queue.slice(0,5))
assert.deepEqual(candidates(queue,queue[7]),queue.slice(7))
console.log('Firebase drafts preserve manual fields and human decisions, reject invalid output and respect cancellation.')
assert.equal(read([row,{...result,rank:'2'}])[1].aiModel,model)
