import {renderCourse} from './course-audio.js'
import {renderVideo} from './video.js'

async function write(dir,name,data){
 const handle=await dir.getFileHandle(name,{create:true})
 const file=await handle.createWritable()
 try{
  await file.write(data)
  await file.close()
 }catch(error){
  await file.abort().catch(()=>{})
  throw error
 }
}

const checkpoint='bhaasa-batch.json'
const playlist='course.m3u8'
async function read(dir,name){
 try{return await (await dir.getFileHandle(name)).getFile()}
 catch(e){if(e.name!=='NotFoundError')throw e}
}
async function digest(blob){
 const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
function list(entries){
 return '#EXTM3U\n'+entries.map(e=>'#EXTINF:-1,'+e.title+'\n'+e.name+'\n').join('')
}

// Only hashes, output metadata and the existing playlist titles go into the checkpoint.
async function signature(base,rows,source,signal){
 const cache=new Map(),inputs=[]
 for(const row of rows){
  signal.throwIfAborted()
  const blob=row.seconds?null:source(row).blob
  if(blob&&!cache.has(blob))cache.set(blob,await digest(blob))
  inputs.push([row.lessonId,row.itemId,row.kind,row.text,row.seconds,row.language,row.voice,cache.get(blob)])
 }
 return digest(new Blob([JSON.stringify([base.lang,base.fingerprint,base.entries,inputs])]))
}

export async function batchVideos(base,rows,source,folder,signal,report,render=renderVideo,decode,resume=false){
 const lessons=new Map()
 for(const row of rows){
  if(!row.seconds&&!['approved','reviewed'].includes(source(row)?.status))
   throw Error('Review all lessons before rendering.')
  if(!lessons.has(row.lessonId))lessons.set(row.lessonId,[])
  lessons.get(row.lessonId).push(row)
 }
 const key=await signature(base,rows,source,signal)
 const prefix=i=>base.lang+'-'+String(i+1).padStart(3,'0')+'.'
 const saved=await read(folder,checkpoint)
 const previous=await read(folder,playlist)
 let entries=[]
 if(resume){
  if(!saved)throw Error('Select a resumable Bhaasa subfolder. Older exports require a new batch.')
  const state=JSON.parse(await saved.text())
  if(state.version!==1||state.key!==key)throw Error('Course, settings or audio changed. Restore the original inputs or start a new batch.')
  entries=state.entries
  if(!Array.isArray(entries)||entries.length>lessons.size||entries.some((e,i)=>
   !['webm','mp4'].some(ext=>e.name===prefix(i)+ext)||typeof e.title!=='string'||/[\r\n]/.test(e.title)))
   throw Error('Invalid batch checkpoint.')
  // The last checkpoint may precede the video or playlist if the browser closed.
  if(previous?.size&&![list(entries),list(entries.slice(0,-1))].includes(await previous.text()))
   throw Error('Playlist changed. Start a new batch to preserve it.')
  for(const [i,entry] of entries.entries()){
   signal.throwIfAborted()
   const video=await read(folder,entry.name)
   if(!video?.size&&i===entries.length-1){
    entries.pop()
    break
   }
   if(!video||await digest(video)!==entry.hash)
    throw Error('Missing or changed video '+entry.name+'. Restore it or start a new batch.')
  }
 }else if(saved||previous)throw Error('Choose an empty destination.')
 const skipped=entries.length
 const save=()=>write(folder,checkpoint,JSON.stringify({version:1,key,entries}))
 signal.throwIfAborted()
 if(!resume)await save()
 if(skipped&&(!previous||await previous.text()!==list(entries)))await write(folder,playlist,list(entries))
 for(const [i,lines] of Array.from(lessons.values()).entries()){
  if(i<skipped)continue
  signal.throwIfAborted()
  const {wav,index}=await renderCourse(base,lines,source,{signal,decode})
  const track=index.tracks[0]
  const {blob,drift}=await render(wav,track,signal,n=>report(i+1,lessons.size,track.title,n))
  const name=prefix(i)+blob.type.split('/')[1]
  const hash=await digest(blob)
  signal.throwIfAborted()
  if((await read(folder,name))?.size)throw Error('Existing file preserved. Start a new batch.')
  entries.push({name,title:track.title,hash,warning:drift>0.5})
  await save()
  await write(folder,name,blob)
  await write(folder,playlist,list(entries))
 }
 return {done:entries.length,skipped,warnings:entries.filter(e=>e.warning).map(e=>e.name)}
}
