// Reconstruct audition slots from the same ordered plan used by the recording UI.
export const pilot='ml-phonetics'
export function slots(data,id){
 if(!Object.hasOwn(data.plans,id))throw Error('Unknown recording collection.')
 const plan=data.plans[id],lang=id.split('-')[0]
 const items=new Map(data.courses[lang].items.map(i=>[i.id,i]))
 return [...plan.clips].sort((a,b)=>a.order-b.order).map(clip=>{
  const item=items.get(plan.entries[clip.order-1].id)
  const languageCode=clip.language.split('-')[0]
  const scope=languageCode==='en'&&item.kind!=='number'?'translation':item.kind
  const job={...clip,section:item.section,scope,languageCode,voiceName:clip.gender==='male'?'Charon':'Kore'}
  // Existing pilot consumers compare the complete job shape.
  if(id!==pilot)job.collection=id
  return job
 })
}
export function collectionOf(jobs){
 const id=jobs[0]?.collection??pilot
 if(!/^(ml|fr)-(phonetics|script|words|grammar|numbers|constructions)$/.test(id)||
    !jobs.length||jobs.some(j=>(j.collection??pilot)!==id))throw Error('Invalid recording collection.')
 return id
}
