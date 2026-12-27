import {readFile,writeFile,copyFile} from 'node:fs/promises';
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
await copyFile(resolve(root,'approved-pack.js'),'docs/approved-pack.js');
await writeFile('docs/sounds-plan.json',JSON.stringify(jobs));
for(const f of ['sounds.html','sounds.js','publish.js','index.html','app.js','sw.js'])await copyFile('web/'+f,'docs/'+f);
