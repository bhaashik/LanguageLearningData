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
