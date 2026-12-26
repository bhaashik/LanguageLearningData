import assert from 'node:assert/strict'
import data from './docs/data.json' with {type:'json'}
import {tasks,validate} from './web/tasks.js'
const paths=new Set()
for(const [lang,course] of Object.entries(data.courses)){
 const ids=[]
 for(const section in data.sections){
  const plan=data.plans[lang+'-'+section]
  if(!plan)continue
  for(const job of tasks(data,lang,section,false)){
   ids.push(...job.batch.map(i=>i.id))
   const rows=job.batch.map(({id,ml,meaning})=>({id,target:ml,english:meaning,question:'test',choices:[ml,'alternative1','alternative2','alternative3'],answer:ml,hint:'test'}))
   assert.deepEqual(validate(job.batch,JSON.stringify(rows)),rows)
   rows[0].answer='wrong'
   assert.throws(()=>validate(job.batch,JSON.stringify(rows)))
   assert(!paths.has(job.key))
   paths.add(job.key)
  }
  for(const [i,job] of tasks(data,lang,section,true).entries()){
   assert.equal(job.prompt,plan.clips[i].prompt)
   assert(!paths.has(job.key))
   paths.add(job.key)
  }
 }
 assert.deepEqual(ids.sort(),course.items.map(i=>i.id).sort())
}
assert.equal(paths.size,2210)
console.log('All 182 practice batches and 2,028 audio paths checked.')
