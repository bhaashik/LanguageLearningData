const base='lang rank raw count form flags matchedIds glosses lemma sense partOfSpeech section example english pronunciation decision reviewer notes'.split(' ')
const fields=[...base,'linkedId']
const assisted=[...fields,'aiModel']
export const decisions=['pending','accept','link','defer','reject']
export const sections=['words','phrases','grammar','constructions','phonetics','script']
export const accepted=row=>['accept','link'].includes(row.decision)

export function validate(row){
 if(!decisions.includes(row.decision))throw Error('Unknown decision.')
 if(row.section&&!sections.includes(row.section))throw Error('Choose a valid section.')
 if(row.decision!=='pending'&&!row.reviewer.trim())throw Error('Enter your reviewer name.')
 if(accepted(row)){
  for(const field of ['lemma','sense','partOfSpeech','section','example','english','pronunciation']){
   if(!row[field].trim())throw Error('Complete all vocabulary fields before accepting or linking.')
  }
  if(row.decision==='link'&&(!row.linkedId||!row.matchedIds.split(' | ').includes(row.linkedId)))
   throw Error('Choose a matching catalog ID.')
 }
 if(['defer','reject'].includes(row.decision)&&!row.notes.trim())throw Error('Add a reason in Notes.')
}

// Accept quoted commas, escaped quotes and multiline fields from spreadsheet editors.
function parse(text){
 const rows=[]
 let row=[],cell='',quoted=false,closed=false
 for(let i=0;i<=text.length;i++){
  const c=text[i]
  if(quoted){
   if(c===undefined)throw Error('Unclosed CSV quote.')
   if(c!=='"')cell+=c
   else if(text[i+1]==='"'){cell+='"';i++}
   else{quoted=false;closed=true}
  }else if(c===','||c==='\r'||c==='\n'||c===undefined){
   row.push(cell)
   cell='';closed=false
   if(c!==','){
    if(row.length>1||row[0])rows.push(row)
    row=[]
    if(c==='\r'&&text[i+1]==='\n')i++
   }
  }else if(closed)throw Error('Unexpected text after CSV quote.')
  else if(c==='"'&&!cell)quoted=true
  else if(c==='"')throw Error('Unexpected CSV quote.')
  else cell+=c
  if(cell.length>8000||row.length>assisted.length||rows.length>50001)throw Error('CSV exceeds review limits.')
 }
 return rows
}
export function readReview(text,courses){
 const [header,...records]=parse(text.replace(/^\uFEFF/,''))
 if(!rowsMatch(header)||!records.length)throw Error('Choose a nonempty Phase 5A review or pilot CSV.')
 const lang=records[0][0],ranks=new Set()
 if(!['ml','fr'].includes(lang))throw Error('Unsupported language.')
 const words=new Map(courses[lang].items.filter(i=>i.kind==='word').map(i=>[i.id,i]))
 return records.map((values,i)=>{
  const row={linkedId:'',...Object.fromEntries(header.map((k,n)=>[k,values[n]]))}
  if(values.length!==header.length||row.lang!==lang||!row.raw.trim()||!row.form.trim()||
   !/^[1-9]\d{0,4}$/.test(row.rank)||Number(row.rank)>50000||ranks.has(row.rank)||
   !/^[1-9]\d*$/.test(row.count)||!Number.isSafeInteger(Number(row.count)))
   throw Error('Invalid, duplicate or mixed-language row '+(i+2)+'.')
  ranks.add(row.rank)
  if(row.matchedIds)for(const id of row.matchedIds.split(' | ')){
   if(words.get(id)?.ml.normalize().toLowerCase()!==row.form)throw Error('Stale catalog match at rank '+row.rank+'.')
  }
  try{validate(row)}catch(e){throw Error('Rank '+row.rank+' · '+e.message)}
  return row
 })
}
function rowsMatch(header){
 return [base,fields,assisted].some(keys=>header?.length===keys.length&&keys.every((k,i)=>header[i]===k))
}
export function reviewCSV(rows){
 const quote=s=>'"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 const columns=rows.some(row=>row.aiModel)?assisted:fields
 return '\uFEFF'+[columns,...rows.map(r=>columns.map(k=>r[k]??''))].map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n'
}
