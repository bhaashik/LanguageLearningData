import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {renderCourse} from '../web/course-audio.js'
import {unpackZip} from '../web/zip.js'

const rows=['first','second'].flatMap(lessonId=>[
 {lessonId,itemId:'a',kind:'Lesson',text:'Lesson\n#EXTINF:bad'},
 {lessonId,itemId:'a',kind:'Listen',text:'ചായ'},
 {lessonId,itemId:'a',kind:'Recall',text:'Repeat',seconds:2},
 {lessonId,itemId:'b',kind:'Listen',text:'വെള്ളം'}
])
const blob=new Blob(['no metadata allowed'])
const source=()=>({status:'reviewed',blob})
const base={lang:'ml',fingerprint:'synthetic'}
const decode=()=>new Uint8Array(24000).fill(5)
for(const value of [null,{status:'draft',blob}]){
 await assert.rejects(renderCourse(base,rows,()=>value,{decode}),/review/)
}
await assert.rejects(renderCourse(base,rows,source,{decode,signal:AbortSignal.abort()}),/abort/i)
const {zip,index,wav}=await renderCourse(base,rows,source,{decode})
assert.equal(wav,null)
const files=await unpackZip(zip)
assert.equal(files.size,8)
assert.equal(index.tracks[0].samples,84000)
assert.equal(index.tracks[0].chapters[1].start,72000)
const bytes=Buffer.from(files.get('ml-001.wav'))
assert.equal(bytes.readUInt32LE(4),bytes.length-8)
assert.equal(bytes.readUInt32LE(40),168000)
assert.equal(bytes.subarray(44+48000,44+144000).every(n=>!n),true)
assert(!bytes.includes('no metadata allowed'))
assert(bytes.includes('cue ')&&bytes.includes('adtl'))
assert(Buffer.from(files.get('ml-001.cue')).includes('00:03:00'))
assert.equal(Buffer.from(files.get('course.m3u8')).toString().trim().split('\n').length,5)
if(process.env.AUDIO_FIXTURE)await writeFile(process.env.AUDIO_FIXTURE,Buffer.from(await zip.arrayBuffer()))
console.log('Audio export, timing, approval and cancellation checks passed')
const vtt=Buffer.from(files.get('ml-001.vtt')).toString()
assert(vtt.startsWith('WEBVTT\n\n00:00:00.000 --> 00:00:00.500'))
assert(vtt.includes('00:00:01.000 --> 00:00:03.000\nRepeat'))
assert(vtt.endsWith('00:00:03.000 --> 00:00:03.500\nവെള്ളം\n\n'))
