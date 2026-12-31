import {configuredModel,candidates,suggest} from './vocabulary-ai.js'
import {vocabularyFields} from './firebase-tasks.js'
import {readReview,reviewCSV,validate,accepted,sections,decisions} from './vocabulary-data.js'

const $=id=>document.getElementById(id)
const form=$('editor'),fields=form.elements
const title=s=>s[0].toUpperCase()+s.slice(1)
const project=$('project'),queue=$('queue'),filter=$('filter'),search=$('search')
const compact=matchMedia('(max-width:740px)')
function resize(){queue.size=compact.matches?1:8}
compact.onchange=resize
resize()
for(const value of decisions){
 fields.decision.add(new Option(title(value),value))
 filter.add(new Option(title(value),value))
}
for(const value of sections)fields.section.add(new Option(title(value),value))

let db,courses,list,selected,visible=[],dirty=false,busy=false
function report(text,error=false){
 for(const node of [$('message'),$('feedback')]){
  node.textContent=text
  node.classList.toggle('error',error)
 }
}
function guard(){
 if(!dirty&&!busy)return true
 report('Save or discard your edits before switching.',true)
 return false
}
window.onbeforeunload=e=>{if(dirty||busy){e.preventDefault();e.returnValue=true}}

// Separate database and optimistic revision check keep other Studio tools and tabs isolated.
function store(action,record){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('lists',['add','put'].includes(action)?'readwrite':'readonly')
  const table=tx.objectStore('lists')
  let output,reason
  tx.oncomplete=()=>resolve(output)
  tx.onabort=()=>reject(reason||tx.error||Error('Local save failed.'))
  if(action==='put'){
   const read=table.get(record.id)
   read.onsuccess=()=>{
    if(read.result?.revision!==record.revision){
     reason=Error('Another tab saved changes. Copy your edits and reload before saving.')
     tx.abort()
     return
    }
    table.put({...record,revision:record.revision+1})
   }
  }else{
   const req=action==='getAll'?table.getAll():table[action](record)
   req.onsuccess=()=>{output=req.result}
  }
 })
}
async function run(task){
 busy=true
 document.querySelector('main').inert=true
 try{await task()}catch(e){report(e.message,true)}
 finally{busy=false;document.querySelector('main').inert=false}
}
function addOption(record){
 project.add(new Option('#'+record.id+' · '+record.name,record.id))
}
function open(record){
 list=record
 project.value=record.id
 search.value=''
 filter.value='all'
 $('workspace').hidden=false
 refresh(record.current)
 report('Opened '+list.name+' · '+(list.rows[0].lang==='ml'?'Malayalam':'French'))
}
function matches(row){
 const key=filter.value
 if(key==='matched')return !!row.matchedIds
 if(key==='new')return !row.matchedIds
 if(key==='flags')return !!row.flags
 return key==='all'||row.decision===key
}
function refresh(current){
 const term=search.value.trim().normalize().toLowerCase()
 const done=list.rows.filter(accepted)
 const total=new Set(done.map(r=>r.lemma.trim().normalize().toLowerCase())).size
 $('stats').textContent=total+' / 500 headwords · '+done.length+' accepted or linked · '+
  list.rows.filter(r=>r.decision==='pending').length+' pending of '+list.rows.length
 $('goal').value=total
 $('approved').disabled=!done.length
 visible=list.rows.filter(r=>matches(r)&&(!term||
  [r.raw,r.form,r.lemma,r.english,r.matchedIds,r.glosses,r.rank].some(v=>v.normalize().toLowerCase().includes(term))))
 queue.replaceChildren(...visible.map(r=>new Option(r.rank+' · '+r.raw+' · '+r.decision,r.rank)))
 show(visible.find(r=>r.rank===current)||visible[0])
}
let draftModel=''
function provenance(model){
 draftModel=model||''
 $('origin').hidden=!model
 $('origin').textContent=model?'AI-assisted · '+model+' · Check all fields':''
}
function show(row){
 provenance(row?.aiModel)
 $('aiStatus').textContent=''
 selected=row
 dirty=false
 for(const el of [search,filter])el.disabled=false
 form.hidden=!row
 const index=visible.indexOf(row)
 $('prev').disabled=index<=0
 $('next').disabled=index<0||index===visible.length-1
 $('position').textContent=row?(index+1)+' of '+visible.length+' shown':'No matches. Change the filters.'
 if(!row)return
 queue.value=row.rank
 $('term').textContent=row.raw
 $('term').lang=row.lang
 $('rank').textContent='Rank '+row.rank+' · '+Number(row.count).toLocaleString()+' occurrences'
 $('flags').textContent=row.flags||'No flags'
 $('match').textContent=row.matchedIds?'Catalog · '+row.matchedIds+' — '+row.glosses:'No exact word match'
 fields.linkedId.replaceChildren(new Option('Choose a match',''))
 for(const id of row.matchedIds.split(' | ').filter(Boolean)){
  const item=courses[row.lang].items.find(i=>i.id===id)
  fields.linkedId.add(new Option(id+' · '+item.meaning,id))
 }
 for(const field of fields)if(field.name)field.value=row[field.name]
 $('fill').hidden=fields.linkedId.options.length!==2
 fields.decision.querySelector('[value=link]').disabled=!row.matchedIds
 $('linkField').hidden=row.decision!=='link'
 $('feedback').textContent=''
}
function move(offset){
 if(guard())show(visible[visible.indexOf(selected)+offset])
}
$('prev').onclick=()=>move(-1)
$('next').onclick=()=>move(1)
queue.onchange=()=>{
 if(!guard()){queue.value=selected.rank;return}
 show(visible[queue.selectedIndex])
}
filter.onchange=search.oninput=()=>refresh(selected?.rank)
form.oninput=()=>{
 dirty=true
 filter.disabled=search.disabled=true
 $('linkField').hidden=fields.decision.value!=='link'
 report('Unsaved edits')
}
$('fill').onclick=()=>{
 const word=courses[selected.lang].items.find(i=>i.id===selected.matchedIds)
 for(const [field,value] of Object.entries({lemma:word.ml,english:word.meaning,pronunciation:word.ipa||word.roman,section:word.section})){
  if(value&&!fields[field].value)fields[field].value=value
 }
 form.oninput()
 fields.sense.focus()
}
$('undo').onclick=()=>{show(selected);report('Reverted to the last saved values.')}
form.onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 const advance=e.submitter?.value==='advance'
 await run(async()=>{
  const updated={...selected,...Object.fromEntries(new FormData(form)),aiModel:draftModel}
  if(updated.decision!=='link')updated.linkedId=''
  validate(updated)
  const rows=list.rows.map(r=>r===selected?updated:r)
  const i=rows.indexOf(updated)
  const next=advance&&[...rows.slice(i+1),...rows.slice(0,i)].find(r=>r.decision==='pending')
  const record={...list,rows,current:next?next.rank:updated.rank}
  await store('put',record)
  list={...record,revision:record.revision+1}
  if(next){filter.value='all';search.value=''}
  refresh(record.current)
  report('Saved rank '+updated.rank+(advance&&!next?' · No other pending entries.':''))
 })
 if(!dirty&&!form.hidden)$('term').focus()
}
$('file').onchange=async e=>{
 const file=e.target.files[0]
 e.target.value=''
 if(!file||!guard())return
 await run(async()=>{
  if(file.size>20*1024*1024)throw Error('Choose a CSV under 20 MB.')
  const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
  const rows=readReview(text,courses)
  const record={name:file.name,rows,revision:0,current:rows[0].rank}
  record.id=await store('add',record)
  addOption(record)
  open(record)
 })
}
project.onchange=async()=>{
 const id=Number(project.value)
 project.value=list?.id??''
 if(id&&guard())await run(async()=>open(await store('get',id)))
}
function download(only){
 if(!guard())return
 const rows=only?list.rows.filter(accepted):list.rows
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([reviewCSV(rows)],{type:'text/csv;charset=utf-8'}))
 link.download=rows[0].lang+'-'+(only?'accepted':'review')+'-'+list.id+'.csv'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 report('Exported '+rows.length+' entries. Keep the source attribution with this CSV.')
}
$('backup').onclick=()=>download(false)
$('approved').onclick=()=>download(true)
try{
 courses=(await (await fetch('data.json')).json()).courses
 db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('bhaasa.studio.vocabulary.v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('lists',{keyPath:'id',autoIncrement:true})
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
 for(const record of await store('getAll'))addOption(record)
 project.disabled=$('file').disabled=false
 report('Ready · Local review · Firebase drafts require separate confirmation.')
}catch(e){report('Cannot open local vocabulary storage. '+e.message,true)}

let controller
$('suggest').onclick=()=>enrich(false)
$('batch').onclick=()=>enrich(true)
$('cancel').onclick=()=>controller?.abort()
function lockDraft(active){
 busy=active
 for(const el of document.querySelectorAll('.tools,.layout>section,#editor>:not(#assistant)'))el.inert=active
 $('suggest').disabled=$('batch').disabled=active
 $('cancel').hidden=!active
}
async function enrich(batch){
 if(busy||!selected)return
 const status=$('aiStatus')
 const current={...selected,...Object.fromEntries(new FormData(form))}
 if(batch&&dirty){status.textContent='Save or discard current edits before starting a batch.';return}
 if(!batch&&(selected.decision!=='pending'||current.decision!=='pending'||vocabularyFields.every(k=>current[k].trim()))){
  status.textContent='Choose a pending word with blank fields.'
  return
 }
 const jobs=batch?candidates(visible,selected):[current]
 if(jobs.some(r=>r.raw.length>150||/[\r\n]/.test(r.raw))){status.textContent='Skip multiline or oversized terms before requesting drafts.';return}
 if(!jobs.length){status.textContent='No blank pending entries remain in this view.';return}
 let model
 try{model=configuredModel()}catch(e){status.textContent=e.message;return}
 if(!confirm('Send these '+(selected.lang==='ml'?'Malayalam':'French')+' terms to Firebase AI Logic using '+model+'? Charges may apply.\n'+jobs.map(r=>r.raw).join(' · ')))return
 controller=new AbortController()
 const {signal}=controller
 lockDraft(true)
 let saved=0,message=''
 try{
  for(const row of jobs){
   status.textContent='Drafting rank '+row.rank+' · '+(saved+1)+' of '+jobs.length
   if(configuredModel()!==model)throw Error('Firebase settings changed. Start again.')
   const draft=await suggest(row,model,signal)
   signal.throwIfAborted()
   if(!batch){
    for(const key of vocabularyFields)fields[key].value=draft[key]
    provenance(model)
    form.oninput()
    message='Draft ready. Check the entries, then save or discard your edits.'
   }else{
    const record={...list,rows:list.rows.map(r=>r===row?draft:r),current:jobs[0].rank}
    await store('put',record)
    list={...record,revision:record.revision+1}
    saved++
    signal.throwIfAborted()
   }
  }
 }catch(e){
  message=signal.aborted?'Stopped.':e.message
 }finally{
  if(saved){
   search.value=''
   filter.value='pending'
   refresh(list.current)
  }
  lockDraft(false)
  controller=null
  status.textContent=(batch?saved+' pending drafts saved. ':'')+message
 }
}
