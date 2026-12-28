import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import legacy from './fixtures/legacy.json' with {type:'json'}
import data from '../docs/data.json' with {type:'json'}
import {units} from '../web/tasks.js'
import {identity,compatible} from '../web/compatibility.js'
import {catalog,sources} from '../content/catalog.mjs'

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const {contract,...original}=data
assert.equal(original.revision,legacy.revision)
assert.equal(contract.provenance.sourceRevision,legacy.revision)
assert.equal(contract.provenance.rights,'pending-review')
for(const [name,digest] of Object.entries(legacy.files)){
 const bytes=name==='data.json'?JSON.stringify(original):readFileSync(new URL('../docs/'+name,import.meta.url))
 assert.equal(hash(bytes),digest,'Legacy file changed: '+name)
}
assert.deepEqual(Object.keys(data.plans),Object.keys(legacy.tasks))
for(const [id,digest] of Object.entries(legacy.tasks)){
 const keys=['audio','practice','asr','ocr','mt'].flatMap(m=>units(data,...id.split('-'),m).map(t=>t.key))
 assert.equal(hash(JSON.stringify(keys)),digest,'Storage keys changed: '+id)
}
const current=identity(data)
const old={revision:legacy.revision,source:'en'}
assert(compatible(old,current))
assert(compatible({...current,source:'en'},current))
for(const field of [...Object.keys(current),'source']){
 assert(!compatible({...old,...current,[field]:'invalid'},current))
}
assert(!compatible({...old,storageVersion:1},current))
assert.throws(()=>identity({...data,contract:{...contract,fingerprint:'invalid'}}),/migration/)
for(const breakSource of [
 s=>s.ml.items.push(s.ml.items[0]),
 s=>s.fr.lessons[0].items.push('missing'),
 s=>s.recordings['ml-script'][0]='missing',
 s=>s.contract.schemaVersion++,
 s=>s.ml.items[0].meaning=''
]){
 const bad=structuredClone(sources)
 breakSource(bad)
 assert.throws(()=>catalog(bad))
}
console.log('Legacy catalog, assets, task keys, backup compatibility and invalid source checks passed.')
