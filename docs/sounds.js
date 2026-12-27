import {unpackZip} from './zip.js';
import {approvedPack,readPilot,readApproved,studioHandoff,packName} from './approved-pack.js';
import {publish} from './publish.js';
const $=id=>document.getElementById(id);
const message=text=>$('message').textContent=text;
let jobs,rows=[],url,source='';
const selected=()=>rows[$('take').selectedIndex];
const approved=()=>rows.filter(c=>c.review.status==='approved');
function show(){
  $('player').pause();
  if(url)URL.revokeObjectURL(url);
  $('player').removeAttribute('src');
  if(selected())$('player').src=url=URL.createObjectURL(selected().blob);
  $('player').load();
}
function draw(index=0){
  $('take').replaceChildren(...rows.map((c,i)=>new Option(c.label+' · '+c.review.status,i)));
  $('take').selectedIndex=index;
  $('count').textContent=source+' · '+rows.length+' of '+jobs.length+' clips · '+approved().length+' approved · '+rows.filter(c=>c.review.status==='rejected').length+' rejected';
  for(const id of ['approve','reject','undo','next'])$(id).disabled=!rows.length;
  $('export').disabled=$('publish').disabled=!approved().length;
  show();
}
async function run(fn){
  $('tools').disabled=true;
  message('Working…');
  try{message(await fn()||'');}catch(e){message(e.message);}
  finally{$('tools').disabled=!jobs;}
}
async function load(clips,name,prior=false){
  const next=[];
  for(const job of jobs){
    const c=clips.find(c=>c.itemId===job.id&&c.language===job.languageCode&&c.gender===job.gender);
    if(!c)continue;
    const digest=await crypto.subtle.digest('SHA-256',await c.blob.arrayBuffer());
    const key='bhaasa.decision.v1/'+job.file+'/'+job.id+'/'+job.text+'/'+Array.from(new Uint8Array(digest)).join('.');
    const status=localStorage.getItem(key)||'pending';
    next.push({...c,key,label:job.order+' · '+job.text+' · '+job.languageCode+' '+job.gender,review:{status}});
  }
  if(next.length!==clips.length||!next.length)throw Error('No matching set. Save or import Malayalam Sounds first.');
  if(prior&&confirm('Accept the prior approvals for '+next.length+' clips from this trusted source? Cancel to review them here. Your existing decisions take priority.')){
    for(const c of next)if(!localStorage.getItem(c.key))c.review.status='approved';
  }
  rows=next;source=name;draw();
  return 'Reviewing '+name+'. No upload has been made.';
}
async function fromZip(file){
  if(!file||file.size>90*1024*1024)throw Error('Choose a Malayalam Sounds ZIP up to 90 MB.');
  const files=await unpackZip(file);
  const m=JSON.parse(new TextDecoder().decode(files.get('manifest.json')));
  if(m.approval)return load(await readApproved(file,jobs),'approved ZIP',true);
  return load(await readPilot(file,jobs),'generator ZIP');
}
function read(req){return new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);});}
async function fromStudio(){
  const data=await (await fetch('data.json')).json();
  const open=indexedDB.open('bhaasa-data-studio',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('work');
  const db=await read(open);
  try{
    const store=db.transaction('work').objectStore('work');
    const values=await Promise.all(jobs.map(j=>read(store.get(data.revision+'/ml-phonetics/'+j.file))));
    const clips=[];
    for(const [i,r] of values.entries()){
      if(!r?.value)continue;
      const j=jobs[i];
      clips.push({itemId:j.id,language:j.languageCode,gender:j.gender,section:j.section,scope:j.scope,text:j.text,
        voice:j.voice,model:r.model||'manual',provider:'studio',mime:'audio/wav',blob:r.value});
    }
    return load(clips,'Studio snapshot');
  }finally{db.close();}
}
function next(){
  const start=$('take').selectedIndex;
  for(let i=1;i<=rows.length;i++){
    const n=(start+i)%rows.length;
    if(rows[n].review.status==='pending'){draw(n);return;}
  }
  draw(start);
  return 'All loaded clips have decisions.';
}
$('take').onchange=show;
$('next').onclick=()=>run(next);
for(const [id,status] of Object.entries({approve:'approved',reject:'rejected',undo:'pending'})){
  $(id).onclick=()=>run(()=>{
    const c=selected();
    localStorage.setItem(c.key,status);
    c.review.status=status;
    if(id==='undo')draw($('take').selectedIndex);
    else next();
    return c.label+' · '+status;
  });
}
$('studio').onclick=()=>run(fromStudio);
$('learner').onclick=()=>run(async()=>{
  const blob=await studioHandoff('get');
  if(!blob)throw Error('No shared pack. Share approved clips in the learner or open an approved ZIP.');
  return fromZip(blob);
});
$('clear').onclick=()=>run(async()=>{await studioHandoff('delete');return 'Cleared shared copy. Loaded selections remain until you close this page.';});
$('file').onchange=()=>run(()=>{const f=$('file').files[0];$('file').value='';return fromZip(f);});
$('export').onclick=()=>run(async()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(await approvedPack(approved(),jobs));a.download=packName;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  return 'Exported approved recordings only.';
});
$('publish').onclick=()=>run(async()=>{
  const token=$('token').value.trim();$('token').value='';
  if(!approved().length)throw Error('Approve a recording first.');
  const version=await publish(approved(),jobs,token,text=>confirm(text));
  if(!version)return 'Publication cancelled.';
  try{localStorage.setItem('bhaasa.sounds.published',version);}catch{}
  return 'Published to BhaasaAudio. Reload the library in the learner.';
});
await run(async()=>{
  const r=await fetch('sounds-plan.json');
  if(!r.ok)throw Error('Could not load the Malayalam Sounds plan.');
  jobs=await r.json();draw();
});
