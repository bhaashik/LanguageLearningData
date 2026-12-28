import assert from 'node:assert/strict'
import contract from './contract.json' with {type:'json'}
import ml from './ml.json' with {type:'json'}
import fr from './fr.json' with {type:'json'}
import numbers from './numbers.json' with {type:'json'}
import recordings from './recordings.json' with {type:'json'}
import {recordingFiles} from './recording-plan.mjs'

export const sources={contract,ml,fr,numbers,recordings}

function index(rows,name){
 const map=new Map()
 for(const row of rows){
  assert(typeof row.id==='string' && /^[\w-]+$/.test(row.id),name+' invalid ID '+row.id)
  assert(!map.has(row.id),name+' duplicate '+row.id)
  map.set(row.id,row)
 }
 return map
}

// Materialize the legacy curriculum shape without learner progress or preferences.
export function catalog(source=sources){
 const {contract,numbers,recordings}=source
 assert.equal(contract.schemaVersion,1)
 assert.match(contract.contentVersion,/^\d+\.\d+\.\d+$/)
 assert.equal(contract.sourceLanguage,'en')
 assert.deepEqual(Object.keys(contract.courses),['ml','fr'])
 assert.equal(contract.publication,'unapproved')
 const courses={},plans={},archives={}
 for(const [lang,meta] of Object.entries(contract.courses)){
  assert.equal(meta.id,'bhaasa-'+lang)
  const {items:base,lessons,units,topics}=source[lang]
  const items=[...base]
  if(lang==='ml')for(const [i,n] of numbers.entries()){
   assert.equal(n.value,i+1)
   items.push({id:'number-ml-'+n.value,language:lang,kind:'number',section:'numbers',
    title:n.value+' · Malayalam',ml:n.ml,roman:n.iast,meaning:n.english})
  }
  const byId=index(items,lang)
  function resolve(id){
   assert(byId.has(id),lang+' unknown item '+id)
   return byId.get(id)
  }
  for(const item of items){
   assert.equal(item.language,lang)
   assert(item.section==='phrases'||Object.hasOwn(contract.sections,item.section),item.id)
   for(const field of ['ml','meaning','kind'])assert(typeof item[field]==='string'&&item[field].trim(),item.id+' missing '+field)
  }
  index(lessons,'lessons')
  index(units,'units')
  index(topics,'topics')
  for(const lesson of lessons)lesson.items.forEach(resolve)
  courses[lang]={items,lessons,units:units.map(u=>({...u,items:u.items.map(resolve)})),topics}
  for(const section of Object.keys(contract.sections)){
   if(lang==='fr'&&section==='numbers')continue
   const id=lang+'-'+section,ids=recordings[id]
   assert(ids?.length&&new Set(ids).size===ids.length,'Invalid recording selection '+id)
   const pairs=ids.map(key=>{
    const item=resolve(key)
    const englishId=item.kind==='number'?key.replace('number-ml-','number-en-'):'translation-'+lang+'-'+key
    return [item,{id:englishId,language:'en',ml:item.meaning}]
   })
   const key=section==='numbers'?'numbers':id
   const files=recordingFiles({key,pairs})
   const plan=JSON.parse(files['manifest.json'])
   assert.equal(plan.clips.length,4*ids.length)
   assert.equal(plan.entries[0].language,meta.locale)
   plans[id]=plan
   archives[key]=files
  }
 }
 assert.equal(Object.keys(recordings).length,Object.keys(plans).length)
 return {courses,plans,archives}
}
