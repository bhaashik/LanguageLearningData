import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sources} from '../content/catalog.mjs'

const ref='525f9b560de45753a5ea01069454e72e9aa541c6'
const hashes={
 ml:'da3be7b22ee5c9f5456723b5f87bc0fd99dae875efef19a13df5464a0e201882',
 fr:'f81f7c570b6433764da99aa30f4dfb08d81c5926301377b709af23a13b1f9596'
}
const normalize=s=>s.normalize('NFC').toLowerCase()
const scripts={ml:/^[\p{Script=Malayalam}\u200c\u200d]+$/u,fr:/^[\p{Script=Latin}’'-]+$/u}
const endings={'ണ്':'ൺ','ന്':'ൻ','ര്':'ർ','ല്':'ൽ','ള്':'ൾ','ക്':'ൿ'}
function variant(s){
 return s.replace(/(?:ണ്|ന്|ര്|ല്|ള്|ക്)\u200d?$/u,k=>endings[k.replace('\u200d','')])
}
export function extract(lang,text,limit=1500){
 if(!Object.hasOwn(hashes,lang)||!Number.isInteger(limit)||limit<1||limit>50000)throw Error('Invalid language or row count')
 const words=sources[lang].items.filter(i=>i.kind==='word')
 const lines=text.trimEnd().split(/\r?\n/)
 if(lines.length<limit)throw Error('Incomplete frequency list')
 let previous=Infinity
 const seen=new Map()
 const rows=lines.slice(0,limit).map((line,i)=>{
  const match=/^(\S+) ([1-9]\d*)$/u.exec(line)
  if(!match||!Number.isSafeInteger(+match[2])||+match[2]>previous)throw Error('Invalid frequency row '+(i+1))
  const [,raw,n]=match,form=normalize(raw),rank=i+1
  previous=+n
  const matches=words.filter(w=>normalize(w.ml)===form)
  const flags=[]
  if(!scripts[lang].test(form))flags.push('check script')
  if(lang==='fr'&&/['’]$/.test(form))flags.push('elision')
  if(lang==='ml'&&variant(form)!==form)flags.push('check ending')
  const key=lang==='ml'?variant(form):form.replaceAll('’',"'")
  if(seen.has(key))flags.push('compare rank '+seen.get(key))
  else seen.set(key,rank)
  if(matches.length)flags.push('verify sense')
  return {lang,rank,raw,count:+n,form,flags:flags.join(' | '),matchedIds:matches.map(w=>w.id).join(' | '),
   glosses:matches.map(w=>w.meaning).join(' | '),lemma:'',sense:'',partOfSpeech:'',section:'',example:'',
   english:'',pronunciation:'',decision:'pending',reviewer:'',notes:''}
 })
 return rows
}
export function csv(rows){
 const cell=value=>{
  const s=String(value)
  return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 }
 return '\uFEFF'+[Object.keys(rows[0]),...rows.map(Object.values)].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n'
}
async function run(dir,limit='1500'){
 const results={}
 for(const lang of Object.keys(hashes)){
  const file=lang+'_50k.txt',path='content/2018/'+lang+'/'+file
  const raw=dir?await readFile(join(dir,file)):await fetch('https://api.github.com/repos/hermitdave/FrequencyWords/contents/'+path+'?ref='+ref,
   {headers:{Accept:'application/vnd.github.raw+json'},signal:AbortSignal.timeout(30000)}).then(async r=>{
    if(!r.ok)throw Error('Source unavailable '+r.status)
    return Buffer.from(await r.arrayBuffer())
   })
  if(createHash('sha256').update(raw).digest('hex')!==hashes[lang])throw Error('Unexpected source bytes for '+file)
  const rows=extract(lang,raw.toString(),Number(limit))
  const pilot=rows.filter(r=>r.matchedIds&&!r.matchedIds.includes('|')&&r.flags==='verify sense').slice(0,50)
  const info={source:'https://github.com/hermitdave/FrequencyWords/blob/'+ref+'/'+path,
   credit:'FrequencyWords by hermitdave, OpenSubtitles 2018',license:'https://creativecommons.org/licenses/by-sa/4.0/',
   changes:'Ranked subset with NFC lowercase matching, candidate flags and course references. Pilot selects single matches.',
   sha256:hashes[lang],rows:rows.length,first500Matches:rows.slice(0,500).filter(r=>r.matchedIds).length,
   matches:rows.filter(r=>r.matchedIds).length,pilot:pilot.length}
  results[lang]={rows,pilot,info}
 }
 const dest='vocabulary-work/'+new Date().toISOString().replaceAll(':','-')
 await mkdir('vocabulary-work',{recursive:true})
 await mkdir(dest)
 for(const [lang,{rows,pilot,info}] of Object.entries(results)){
  await writeFile(join(dest,lang+'-review.csv'),csv(rows))
  if(pilot.length)await writeFile(join(dest,lang+'-pilot.csv'),csv(pilot))
  await writeFile(join(dest,lang+'-source.json'),JSON.stringify(info,null,2))
  console.log(lang,info.rows,'rows,',info.matches,'matches,',info.pilot,'pilot candidates')
 }
 if(Object.values(results).every(r=>r.pilot.length===50)){
  const ids=Object.fromEntries(Object.entries(results).map(([lang,r])=>[lang,r.pilot.map(row=>row.matchedIds)]))
  await writeFile(join(dest,'pilot.json'),JSON.stringify(ids,null,2))
 }
 console.log(dest)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run(...process.argv.slice(2))
