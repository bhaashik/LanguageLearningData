import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]||'../LanguageLearning');
const {jobs}=await import(pathToFileURL(resolve(root,'scripts/audio-pilot.mjs')));
const plan=JSON.parse(await readFile('docs/data.json')).plans['ml-phonetics'];
assert.equal(jobs.length,52);
assert.equal(plan.clips.length,jobs.length);
assert.equal(new Set(jobs.map(j=>j.file)).size,jobs.length);
for(const job of jobs){
  assert(plan.clips.some(c=>['file','id','text','spoken','language','gender','voice'].every(k=>job[k]===c[k])), 'Studio needs a course update for '+job.file);
}
assert.deepEqual(JSON.parse(await readFile('docs/sounds-plan.json')),jobs)
import * as studio from './web/approved-pack.js'
const learner=await import(pathToFileURL(resolve(root,'approved-pack.js')))
const wav=new Uint8Array(Buffer.from('UklGRigAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQQAAAAAAAAA','base64'))
const clips=jobs.map(j=>({itemId:j.id,text:j.text,language:j.languageCode,gender:j.gender,
 section:j.section,scope:j.scope,voice:j.voice,model:'manual',provider:'studio',
 mime:'audio/wav',blob:new Blob([wav]),review:{status:'approved'}}))
for(const [writer,reader] of [[studio,learner],[learner,studio]]){
 const result=await reader.readApproved(await writer.approvedPack(clips,jobs),jobs)
 assert.deepEqual(result.map(c=>c.path),jobs.map(j=>j.file))
 for(const c of result)assert.deepEqual(new Uint8Array(await c.blob.arrayBuffer()),wav)
}
console.log('52 matching jobs and bidirectional approved audio exchange passed.')
