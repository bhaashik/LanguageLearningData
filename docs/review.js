import {validate,parseCards} from './tasks.js'

const $=id=>document.getElementById(id)
const raw=$('response')
const panel=$('cardEditor')
let batch,rows,index,compare

function message(){
 let ready=0
 for(const [i,row] of rows.entries()){
  try{validate([batch[i]],JSON.stringify([row]));ready++}catch{}
 }
 $('cardProgress').textContent=ready+' of '+rows.length+' valid'
 $('cardBack').disabled=index===0
 $('cardNext').disabled=index===rows.length-1
 try{
  validate([batch[index]],JSON.stringify([rows[index]]))
  $('cardError').textContent=''
 }catch{
  $('cardError').textContent='Complete every field and include the exact answer among four distinct choices.'
 }
}
function draw(){
 const row=rows[index],source=batch[index]
 $('cardNumber').value=index
 $('cardTarget').textContent=source.ml+' · '+source.meaning
 const fields=$('cardFields')
 fields.replaceChildren()
 function field(title,value,change){
  const label=document.createElement('label'),input=document.createElement('input')
  label.textContent=title
  input.value=value
  input.oninput=()=>{
   change(input.value)
   raw.value=JSON.stringify(rows,null,2)
   raw.dispatchEvent(new Event('input'))
   message()
  }
  label.append(input)
  fields.append(label)
 }
 for(const key of ['english','question','hint'])field(key==='english'?'English gloss':key==='question'?'Question':'Hint',row[key],v=>row[key]=v)
 row.choices.forEach((choice,i)=>field('Choice '+(i+1),choice,v=>row.choices[i]=v))
 message()
}
function close(){
 $('responseLabel').hidden=false
 panel.hidden=true
 raw.hidden=false
 $('editCards').textContent='Edit cards'
 $('editCards').setAttribute('aria-expanded','false')
}
$('editCards').onclick=()=>openCards(true)
function openCards(focus){
 $('cardWarning').textContent=''
 if(!panel.hidden){close();raw.focus();return}
 try{
  const blank=!raw.value.trim()
  rows=blank?batch.map(c=>({id:c.id,target:c.ml,answer:c.ml,english:c.meaning,question:'',hint:'',choices:[c.ml,'','','']})):parseCards(raw.value)
  if(!Array.isArray(rows)||rows.length!==batch.length)throw Error('Expected '+batch.length+' cards in order.')
  rows.forEach((r,i)=>{
   const source=batch[i]
   if(r?.id!==source.id||r.target!==source.ml||r.answer!==source.ml||
      !Array.isArray(r.choices)||r.choices.length!==4||
      ![r.english,r.question,r.hint,...r.choices].every(v=>typeof v==='string'))
    throw Error('Check card '+(i+1)+' in JSON. Keep the original ID, target, answer, text fields and four choices.')
  })
 }catch(e){$('cardWarning').textContent=e.message;return}
 $('cardNumber').replaceChildren(...rows.map((r,i)=>new Option((i+1)+' · '+r.target,i)))
 index=0
 draw()
 $('responseLabel').hidden=true
 panel.hidden=false
 raw.hidden=true
 $('editCards').textContent='Edit JSON'
 $('editCards').setAttribute('aria-expanded','true')
 if(focus)$('cardNumber').focus()
}
$('cardNumber').onchange=()=>{index=+$('cardNumber').value;draw()}
$('cardBack').onclick=()=>{index--;draw()}
$('cardNext').onclick=()=>{index++;draw()}

function showReference(on){
 $('reference').hidden=$('difference').hidden=!on
 $('toggleReference').textContent=on?'Hide reference':'Show reference'
 $('toggleReference').setAttribute('aria-expanded',String(on))
}
$('toggleReference').onclick=()=>showReference($('reference').hidden)
$('useReference').onclick=()=>{
 if(raw.value.trim()&&!confirm('Replace the current translation draft with the reference?'))return
 raw.value=$('reference').textContent
 raw.dispatchEvent(new Event('input'))
 raw.focus()
}
export function reviewTask(task,mode,saved,lang){
 const language=lang==='ml'?'Malayalam':'French'
 const title={practice:'Practice cards',asr:'Transcribe the recording',ocr:'Read the image',mt:'Translate into '+language}
 const label={practice:'Practice JSON',asr:'Transcript',ocr:'Text from image',mt:language+' translation'}
 $('responseTitle').textContent=title[mode]||''
 $('responseLabel').textContent=label[mode]||''
 raw.setAttribute('aria-label',label[mode]||'Response')
 raw.lang=$('reference').lang=mode==='practice'?'en':task.clip?.language||lang
 raw.placeholder={asr:'Type exactly what you hear',ocr:'Preserve spelling, punctuation and line breaks',mt:'Translate the English phrase into '+language}[mode]||'Paste the JSON array here'
 $('useReference').hidden=mode!=='mt'
 showReference(!$('reference').hidden)
 close()
 batch=task.batch
 raw.hidden=mode==='audio'
 $('editCards').hidden=!batch
 $('cardWarning').textContent=''
 $('comparison').hidden=!task.reference
 $('gloss').textContent=mode==='mt'?'English · '+task.item.meaning:''
 $('reference').textContent=task.reference||''
 $('previousText').hidden=!task.reference||!saved
 $('previousText').textContent=task.reference&&saved?'Saved · '+saved.value:''
 if(batch)openCards(false)
 if(compare)raw.removeEventListener('input',compare)
 compare=()=>{
  const text=raw.value.trim()
  $('difference').textContent=!text?'':text.normalize()===task.reference.normalize()?'Matches reference':'Different from reference · check before review'
 }
 if(task.reference){raw.addEventListener('input',compare);compare()}
}
