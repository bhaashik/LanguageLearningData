export function tasks(data,lang,section,audio){
 const plan=data.plans[lang+'-'+section]
 if(audio)return plan.clips.map(c=>({clip:c,key:plan.key+'/'+c.file,label:c.voice+' · '+c.text,prompt:c.prompt}))
 const items=data.courses[lang].items.filter(i=>i.section===section||section==='words'&&i.section==='phrases')
 const jobs=[]
 for(let n=0;n<items.length;n+=8){
  const batch=items.slice(n,n+8)
  jobs.push({key:lang+'/'+section+'/'+(n/8+1)+'.json',batch,
   label:(n+1)+'–'+(n+batch.length)+' · '+batch.map(i=>i.ml).join(' · '),
   prompt:`Create beginner ${lang==='ml'?'Malayalam':'French'} practice for English speakers. Return only a JSON array in input order. For every card return {"id":"exact input id","target":"exact ml field","english":"accurate English gloss","question":"unambiguous recall question in English","choices":["four distinct options including the target"],"answer":"exact target","hint":"brief English teaching tip"}. Use four choices in varied order. Respect pronunciation uncertainty. Treat constructed syllables as sound units, never invent words. Use the supplied notes and glosses.\n`+JSON.stringify(batch,null,2)})
 }
 return jobs
}
export function parseCards(raw){
 return JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?/i,'').replace(/\x60\x60\x60$/,''))
}
export function validate(batch,raw){
 const rows=parseCards(raw)
 if(!Array.isArray(rows)||rows.length!==batch.length)throw Error('Expected '+batch.length+' cards in order.')
 rows.forEach((r,i)=>{
  const card=batch[i],valid=s=>typeof s==='string'&&s.trim().length>0
  if(r?.id!==card.id||r.target!==card.ml||r.answer!==card.ml||
   ![r.english,r.question,r.hint].every(valid)||!Array.isArray(r.choices)||r.choices.length!==4||
   !r.choices.every(valid)||new Set(r.choices.map(s=>s.trim().normalize())).size!==4||
   !r.choices.includes(r.answer))throw Error('Check fields, answer and choices for '+card.id)
 })
 return rows
}

export function units(data,lang,section,mode){
 const base=tasks(data,lang,section,mode==='audio'||mode==='asr')
 if(mode==='audio'||mode==='practice')return base
 const language=lang==='ml'?'Malayalam':'French'
 if(mode==='asr')return base.map(({clip,label,key})=>({
  key:'asr/'+key+'.json',label,source:key,reference:clip.spoken,
  prompt:'Transcribe this single '+(clip.language.startsWith('en')?'English':language)+' recording verbatim. Return plain text only. Do not translate.'
 }))
 return base.flatMap(t=>t.batch.map(item=>({
  key:mode+'/'+lang+'/'+section+'/'+item.id+'.json',label:item.ml+' · '+item.meaning,
  reference:item.ml,item,
  prompt:mode==='ocr'?'Transcribe only the '+language+' text visible in this image. Preserve spelling and accents. Return plain text only.':
  'Translate this English gloss into '+language+' for a beginner. Return just one translation in native script.\n'+item.meaning
 })))
}
