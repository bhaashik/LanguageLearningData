import assert from 'node:assert/strict';
import {publish} from '../docs/publish.js';
import jobs from '../docs/sounds-plan.json' with {type:'json'};
import {approvedPack,readApproved} from '../docs/approved-pack.js';
const j=jobs[0],token='github_pat_fixture';
const c={itemId:j.id,text:j.text,section:j.section,language:j.languageCode,gender:j.gender,scope:j.scope,provider:'studio',voice:j.voice,model:'manual',mime:'audio/wav',blob:new Blob(['fixture']),review:{status:'approved'}};
const meta={private:true,has_pages:false,full_name:'bhaashik/BhaasaAudio',default_branch:'main'};
let puts=0;
function mock(config){
 return async(url,opts)=>{
   if(opts.method==='PUT'){puts++;return Response.json({});}
   return Response.json(url.includes('/contents')?[]:config);
 };
}
for(const status of ['pending','rejected']){
 await assert.rejects(publish([{...c,review:{status}}],jobs,token,()=>true,mock(meta)),/Only approved/);
}
for(const diff of [{private:false},{has_pages:true},{full_name:'wrong'}]){
 await assert.rejects(publish([c],jobs,token,()=>true,mock({...meta,...diff})),/Expected private/);
}
assert.equal(await publish([c],jobs,token,()=>false,mock(meta)),false);
assert.equal(puts,0);
assert.equal((await readApproved(await approvedPack([c],jobs),jobs))[0].provider,'studio');
console.log('Studio approval, destination and cancellation checks passed');
