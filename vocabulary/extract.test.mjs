import test from 'node:test'
import assert from 'node:assert/strict'
import {extract,csv} from './extract.mjs'

test('spelling variants stay separate for review',()=>{
 const [first,second]=extract('ml','ഞാന് 21\nഞാൻ 18',2)
 assert.equal(first.flags.includes('check ending'),true)
 assert.match(second.flags,/compare rank 1/)
 assert.notEqual(first.form,second.form)
 assert.equal(second.decision,'pending')
})
test('French accents, elisions and formula-safe CSV',()=>{
 const rows=extract('fr',"ÉCOLE 7\nl' 5\n=1 3",3)
 assert.equal(rows[0].form,'école')
 assert.match(rows[1].flags,/elision/)
 assert.match(csv(rows),/"'=1"/)
})
test('reject malformed, short and unordered input',()=>{
 for(const data of ['a 3','a 3\nb 4','a 3\nbad'])assert.throws(()=>extract('fr',data,2))
})
