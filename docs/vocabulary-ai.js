import {loadFirebaseSettings} from './firebase-client.js'
import {firebaseTask,taskModel,vocabularyFields} from './firebase-tasks.js'
import {sections} from './vocabulary-data.js'

export function configuredModel(){
 const {apiKey,siteKey}=loadFirebaseSettings()
 let prefs
 try{prefs=JSON.parse(localStorage.getItem('bhaasa.studio.speech.v1'))}catch{}
 if(!apiKey||!siteKey||prefs?.direct!==true)throw Error('Choose Firebase AI Logic and save the connection in Studio settings first.')
 return taskModel(prefs.taskModel||'')
}
export function candidates(rows,start){
 return rows.slice(rows.indexOf(start)).filter(row=>row.decision==='pending'&&
  !vocabularyFields.some(key=>row[key].trim())).slice(0,5)
}
export async function suggest(row,model,signal,request=firebaseTask){
 if(row.decision!=='pending'||!['ml','fr'].includes(row.lang)||row.raw.length>150||/[\r\n]/.test(row.raw))
  throw Error('Choose a pending entry with a short, single-line term.')
 const prompt=JSON.stringify({language:row.lang==='ml'?'Malayalam':'French',term:row.raw})
 const {text}=await request({kind:'vocabulary',model,prompt,signal})
 signal.throwIfAborted()
 let result
 try{result=JSON.parse(text)}catch{throw Error('Invalid draft. No fields changed.')}
 if(result?.term!==row.raw||!sections.includes(result.section)||vocabularyFields.some(k=>
  typeof result[k]!=='string'||!result[k].trim()||result[k].length>500||/[\r\n]/.test(result[k])))
  throw Error('Uncertain, incomplete or mismatched draft. Review this word manually.')
 const draft={...row,aiModel:model}
 for(const key of vocabularyFields)if(!row[key].trim())draft[key]=result[key].trim()
 return draft
}
