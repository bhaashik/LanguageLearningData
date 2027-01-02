import {productionIndex,sequence} from './timeline.js'
import {slots} from './collections.js'
import {FIREBASE_MODELS} from './firebase-client.js'

export const voices={female:'Kore',male:'Charon'}
export function plan(data,lang){
 const base=productionIndex(data.courses[lang],lang,data.contract.fingerprint)
 const tracks=new Map()
 for(const id in data.plans){
  if(!id.startsWith(lang+'-')||id.endsWith('-phonetics'))continue
  for(const job of slots(data,id)){
   tracks.set(trackKey(job.id,job.languageCode,job.text,job.gender),{
    collection:id,slot:data.plans[id].key+'/'+job.file
   })
  }
 }
 return {...base,tracks}
}
const trackKey=(id,language,text,gender)=>JSON.stringify([id,language,text,gender])
export const clipKey=c=>trackKey(c.itemId,c.language,c.text,c.gender)
export function assemble(base,settings){
 const rows=[]
 for(const [ordinal,entry] of base.entries.entries()){
  const {lessonId,itemId,comparisons}=entry
  function add(cue,variant=''){
   const id=JSON.stringify([lessonId,itemId,cue.kind,variant])
   const row={id,lessonId,itemId,kind:cue.kind,text:cue.text}
   if(cue.seconds){
    rows.push({...row,seconds:cue.seconds})
    return
   }
   const language=cue.language
   const alternate=settings.target==='male'?'female':'male'
   const gender=language==='en'?settings.english:cue.alternate?alternate:settings.target
   const text=settings.edits[id]??cue.text
   const track=trackKey(cue.itemId,language,text,gender)
   const voice=voices[gender]
   const key=JSON.stringify([base.fingerprint,base.lang,FIREBASE_MODELS.tts,language,voice,cue.itemId||id,text])
   rows.push({...row,text,language,voice,gender,key,track,original:cue.text,...base.tracks.get(track)})
  }
  for(const cue of sequence(entry.cues,settings,ordinal)){
   add(cue,cue.variant)
   if(cue.kind==='Lesson'){
    for(const [key,text] of Object.entries(comparisons||{})){
     if(settings.known.includes(key))add({kind:'Compare',text,language:'en'},key)
    }
   }
  }
 }
 return rows
}
export function missing(rows,source){
 return [...new Map(rows.filter(r=>!r.seconds&&!source(r)).map(r=>[r.key,r])).values()]
}
export function script(base,rows,source){
 const cues=rows.map(({key,track,original,...row},i)=>{
  const take=source(rows[i])
  return {...row,status:row.seconds?'pause':take?.status||'missing'}
 })
 return {format:'bhaasa-production-v1',fingerprint:base.fingerprint,lang:base.lang,model:FIREBASE_MODELS.tts,cues}
}
