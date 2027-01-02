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

// Keep only one decoded lesson in memory. Commit playlist entries after each file.
export async function batchVideos(base,rows,source,folder,signal,report,render=renderVideo,decode){
 const lessons=new Map()
 for(const row of rows){
  if(!row.seconds&&!['approved','reviewed'].includes(source(row)?.status))
   throw Error('Review all lessons before rendering.')
  if(!lessons.has(row.lessonId))lessons.set(row.lessonId,[])
  lessons.get(row.lessonId).push(row)
 }
 const playlist=['#EXTM3U'],warnings=[]
 let done=0
 for(const lines of lessons.values()){
  signal.throwIfAborted()
  const {wav,index}=await renderCourse(base,lines,source,{signal,decode})
  const track=index.tracks[0]
  const {blob,drift}=await render(wav,track,signal,n=>report(done+1,lessons.size,track.title,n))
  signal.throwIfAborted()
  const name=base.lang+'-'+String(++done).padStart(3,'0')+'.'+blob.type.split('/')[1]
  await write(folder,name,blob)
  if(drift>0.5)warnings.push(name)
  playlist.push('#EXTINF:-1,'+track.title,name)
  await write(folder,'course.m3u8',playlist.join('\n')+'\n')
 }
 return {done,warnings}
}
