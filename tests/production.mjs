import assert from 'node:assert/strict'
import data from '../docs/data.json' with {type:'json'}
import {assemble,plan,missing,script,clipKey} from '../web/production.js'
for(const lang of ['ml','fr']){
 const base=plan(data,lang)
 const settings={known:['deva'],edits:{},target:'male',english:'female',pause:6}
 const rows=assemble(base,settings)
 assert.equal(rows[1].kind,'Compare')
 const [a,b,gap,c]=rows.slice(2,6)
 assert(a.slot&&b.slot)
 assert.equal(a.key,c.key)
 assert.equal(a.voice,'Charon')
 assert.equal(b.voice,'Kore')
 assert.equal(gap.seconds,6)
 const clip={language:lang,text:a.text,itemId:a.itemId,gender:'male'}
 assert.equal(clipKey(clip),a.track)
 const source=r=>r.track===a.track?{status:'approved',blob:'secret'}:null
 assert.deepEqual(missing([a,b,gap,c],source),[b])
 const exported=script(base,rows,source)
 assert(!JSON.stringify(exported).includes('secret'))
 assert.equal(exported.cues[2].status,'approved')
 settings.edits[b.id]='New English narration'
 settings.target='female'
 const changed=assemble(base,settings)
 assert.notEqual(changed[2].key,a.key)
 assert.notEqual(changed[3].key,b.key)
 assert(!changed[3].slot)
 assert.equal(missing([changed[2],changed[5]],source).length,1)
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
}
console.log('Production script, comparison, reuse, editing and export checks passed.')
