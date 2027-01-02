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

for(const lang of ['ml','fr']){
 const base=plan(data,lang)
 const options={known:['en'],edits:{},target:'male',english:'female',pause:0,plays:5,swap:true,order:'hidden'}
 const rows=assemble(base,options)
 assert(rows.every(r=>r.language===lang))
 assert.deepEqual(rows.slice(0,5).map(r=>r.voice),['Charon','Kore','Charon','Kore','Charon'])
 assert.equal(missing(rows.slice(0,5),()=>null).length,2)
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
 const recall=assemble(base,{...options,order:'english',when:'before',pause:6,plays:1})
 const start=recall.findIndex(r=>r.kind==='Meaning')
 assert.deepEqual(recall.slice(start,start+3).map(r=>r.kind),['Meaning','Recall','Listen'])
 assert.equal(recall[start+1].seconds,6)
 assert.equal(recall[start+2].key,rows[0].key)
}

import {renderCourse} from '../web/course-audio.js'
const fr=plan(data,'fr')
const immersion=assemble(fr,{order:'hidden',plays:3,swap:true,pause:0,target:'female',known:[],edits:{}})
const firstLesson=immersion.filter(r=>r.lessonId===immersion[0].lessonId)
const take={status:'reviewed',blob:new Blob(['synthetic'])}
const {index}=await renderCourse(fr,firstLesson,()=>take,{decode:()=>new Uint8Array(2400)})
assert.equal(index.tracks[0].title,fr.entries[0].title)
assert.equal(index.tracks[0].chapters.length*3,firstLesson.length)
assert.equal(index.tracks[0].samples,1200*firstLesson.length)
console.log('Immersion export preserves course titles and timing.')
