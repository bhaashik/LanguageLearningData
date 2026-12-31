// Build a private, reproducible core without rewriting Studio's authoring files.
import assert from 'node:assert/strict'
import {writeStudio} from '../build.mjs'
import {mkdir,readFile,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {unpackZip} from '../web/zip.js'
import {pathToFileURL} from 'node:url'
import {accepted,readReview} from '../web/vocabulary-data.js'
import {sources} from '../content/catalog.mjs'
import {snapshot} from '../content/snapshot.mjs'
import {build,sha,json,parse,versionPattern,verify} from '../publishing/packages.mjs'
import {writeVersion} from '../publishing/release.mjs'

const normalize=s=>s.trim().normalize('NFC')
const key=s=>normalize(s).toLowerCase()
const idFor=(lang,type,identity)=>lang+'-'+type+'-'+sha(json(identity)).slice(0,24)
const label={...sources.contract.sections,phrases:'Phrases'}
const text=(row,name)=>{
 const value=normalize(row[name])
 assert(value&&value.length<=500&&!/[<>\u0000-\u001f]/.test(value),'Invalid '+name+' at rank '+row.rank)
 return value
}

export function extend(files,version){
 assert(versionPattern.test(version)&&version!==sources.contract.contentVersion,'Choose a new numeric content version')
 assert(files.length,'Supply accepted CSV exports')
 const source=structuredClone(sources)
 source.contract.contentVersion=version
 const used=new Set(),summary=[]
 for(const csv of files){
  const rows=readReview(csv,sources)
  assert(rows.every(accepted),'Use Export accepted. Non-approved rows found.')
  const lang=rows[0].lang,course=source[lang],slots=source.recordings[lang+'-words']
  const sections=new Map()
  let added=0,lessons=0
  for(const row of rows){
   const section=row.section
   let id=row.linkedId
   if(row.decision==='accept'){
    assert(!id,'An accepted new word cannot carry a linked ID')
    const ml=text(row,'lemma'),meaning=text(row,'english'),pos=text(row,'partOfSpeech')
    const sense=text(row,'sense'),pronunciation=text(row,'pronunciation'),example=text(row,'example')
    assert(lang==='ml'?/\p{Script=Malayalam}/u.test(ml):/\p{Script=Latin}/u.test(ml),'Check the headword language at rank '+row.rank)
    assert(!course.items.some(i=>i.kind==='word'&&key(i.ml)===key(ml)&&key(i.meaning)===key(meaning)),
     'Duplicate word and meaning at rank '+row.rank+'. Link the existing word instead.')
    id=idFor(lang,'vocab',[key(ml),key(pos),key(sense)])
    const roman=lang==='fr'?ml:pronunciation
    course.items.push({id,language:lang,kind:'word',section:'words',group:'Reviewed · '+label[section],
     ml,meaning,roman,pronunciation,partOfSpeech:pos,sense,usage:example,topic:section,
     note:pos+' · '+sense,gloss:[{ml,roman,gloss:meaning}],glossType:'Reviewed vocabulary'})
    slots.push(id)
    added++
   }
   assert(!used.has(lang+'/'+id),'Repeated vocabulary ID at rank '+row.rank)
   used.add(lang+'/'+id)
   if(!sections.has(section))sections.set(section,[])
   sections.get(section).push(id)
  }
  // Close every batch at its file boundary. Later files cannot alter a previous lesson.
  for(const [section,ids] of sections){
   for(let i=0;i<ids.length;i+=5){
    const items=ids.slice(i,i+5)
    const id=idFor(lang,'set',[section,items])
    course.lessons.push({id,items,title:label[section]+' · '+(course.lessons.length+1),
     subtitle:'Reviewed vocabulary',tag:'Vocabulary',icon:lang==='ml'?'അ':'Aa',
     note:'Read each word, listen when available and practise recall.'})
    lessons++
   }
  }
  summary.push({lang,added,linked:rows.length-added,lessons,newRecordingSlots:added*4})
 }
 return {source,summary}
}

export async function prepare(files,version,inputs=[]){
 const {source,summary}=extend(files,version)
 const candidate=await snapshot(source)
 const bundle=await build(version,inputs,candidate)
 await verify(bundle,candidate)
 return {candidate,bundle,summary}
}

// Compare the original snapshots, not frequency ranks or mutable reviewer fields.
export async function checkAppend(previous,candidate){
 const index=parse(previous.get('index.json'))
 const [core]=index.packages
 const bytes=previous.get('bhaasa-core-v'+index.version+'.zip')
 assert(core.kind==='core'&&bytes&&sha(bytes)===core.sha256,'Damaged previous core')
 const files=await unpackZip(new Blob([bytes]))
 for(const [lang,course] of Object.entries(candidate.courses)){
  const old=parse(files.get('courses/'+lang+'.json'))
  const items=c=>c.items.filter(i=>i.kind!=='number')
  const before=items(old)
  assert.deepEqual(items(course).slice(0,before.length),before,lang+' previous words changed')
  assert.deepEqual(course.lessons.slice(0,old.lessons.length),old.lessons,lang+' previous lessons changed')
 }
 for(const [id,plan] of Object.entries(candidate.plans)){
  const old=parse(files.get('plans/'+id+'.json'))
  assert.deepEqual(plan.entries.slice(0,old.entries.length),old.entries,id+' previous recording order changed')
  const tracks=plan.clips.filter(c=>c.order<=old.entries.length).map(({prompt,...clip})=>clip)
  assert.deepEqual(tracks,old.clips,id+' previous recording slots changed')
 }
}

async function main([command,version,...paths]){
 assert(['check','studio','build'].includes(command),'Use check, studio or build, version and accepted CSV files')
 const previous=paths[0]==='--previous'?paths.splice(0,2)[1]:null
 const inputs=[]
 const split=paths.indexOf('--supplements')
 if(split>=0){
  assert(command!=='studio'&&split+1<paths.length,'Supply supplements to check or build')
  for(const path of paths.splice(split).slice(1)){
   assert((await stat(path)).size<=120*1024*1024,'Supplement too large')
   inputs.push(new Blob([await readFile(path)]))
  }
 }
 const files=[]
 for(const path of paths){
  assert((await stat(path)).size<=20*1024*1024,'CSV exceeds 20 MB')
  files.push(new TextDecoder('utf-8',{fatal:true}).decode(await readFile(path)))
 }
 const {candidate,bundle,summary}=await prepare(files,version,inputs)
 if(previous){
  const index=await readFile(join(previous,'index.json'))
  const old=parse(index).version
  assert(versionPattern.test(old)&&old!==version,'Choose a distinct version')
  const name='bhaasa-core-v'+old+'.zip'
  const path=join(previous,name)
  assert((await stat(path)).size<=120*1024*1024,'Previous core exceeds reader limit')
  await checkAppend(new Map([['index.json',index],[name,await readFile(path)]]),candidate)
 }
 console.table(summary)
 console.log('Index SHA-256',sha(bundle.get('index.json')))
 if(command==='studio'){
  const dir='vocabulary-work/studio-v'+version
  await mkdir('vocabulary-work',{recursive:true})
  await mkdir(dir)
  await writeStudio(candidate,dir)
  console.log('Private Studio',dir)
 }
 if(command==='build')console.log('Private course',await writeVersion('vocabulary-work',bundle,candidate))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main(process.argv.slice(2))
