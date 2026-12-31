import {slots,pilot} from './collections.js';
import {identity} from './compatibility.js';
import {unpackZip} from './zip.js';
import {approvedPack,readPilot,readApproved,studioHandoff,packName} from './approved-pack.js';
import {publish} from './publish.js';
const $=id=>document.getElementById(id);
const message=text=>$('message').textContent=text;
const collection=location.hash.slice(1)||pilot;
const isPilot=collection===pilot;
let data,jobs,rows=[],url,source='';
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
  $('collection').disabled=true;
  message('Working…');
  try{message(await fn()||'');}catch(e){message(e.message);}
  finally{$('tools').disabled=$('collection').disabled=!jobs;}
}
async function decisionKey(job,blob){
  const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return (data.revision.startsWith('private-')?data.revision+'/':'')+'bhaasa.decision.v1/'+(isPilot?'':collection+'/')+job.file+'/'+job.id+'/'+job.text+'/'+Array.from(new Uint8Array(digest)).join('.');
}
async function load(clips,name,prior=false){
  const next=[];
  for(const job of jobs){
    const c=clips.find(c=>c.itemId===job.id&&c.language===job.languageCode&&c.gender===job.gender);
    if(!c)continue;
    const key=await decisionKey(job,c.blob);
    const status=localStorage.getItem(key)||'pending';
    next.push({...c,key,job,label:job.order+' · '+job.text+' · '+job.languageCode+' '+job.gender,review:{status}});
  }
  if(next.length!==clips.length||!next.length)throw Error('No matching set. Save or import recordings for this collection first.');
  if(prior&&confirm('Accept the prior approvals for '+next.length+' clips from this trusted source? Cancel to review them here. Your existing decisions take priority.')){
    for(const c of next)if(!localStorage.getItem(c.key))c.review.status='approved';
  }
  rows=next;source=name;draw();
  return 'Reviewing '+name+'. No upload has been made.';
}
async function fromZip(file){
  if(!file||file.size>90*1024*1024)throw Error('Choose a recording ZIP up to 90 MB.');
  const files=await unpackZip(file);
  const m=JSON.parse(new TextDecoder().decode(files.get('manifest.json')));
  if(m.approval)return load(await readApproved(file,jobs),'approved ZIP',true);
  if(!isPilot)throw Error('Choose an approved ZIP for this collection.');
  return load(await readPilot(file,jobs),'generator ZIP');
}
function read(req){return new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);});}
async function studioClips(){
  const plan=data.plans[collection];
  const open=indexedDB.open('bhaasa-data-studio',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('work');
  const db=await read(open);
  try{
    const store=db.transaction('work').objectStore('work');
    const values=await Promise.all(jobs.map(j=>read(store.get(data.revision+'/'+plan.key+'/'+j.file))));
    const clips=[];
    for(const [i,r] of values.entries()){
      if(!r?.value)continue;
      const j=jobs[i];
      clips.push({itemId:j.id,language:j.languageCode,gender:j.gender,section:j.section,scope:j.scope,text:j.text,
        voice:r.provider==='firebase'?j.voiceName:j.voice,model:r.model||'manual',
        provider:r.provider==='firebase'?'firebase':'studio',origin:r.provider==='gateway'?'gateway':undefined,mime:'audio/wav',blob:r.value});
    }
    return clips;
  }finally{db.close();}
}
async function fromStudio(){
  return load(await studioClips(),'Studio snapshot');
}
async function selection(){
  const clips=approved();
  if(!clips.length)throw Error('Approve a recording first.');
  const current=source==='Studio snapshot'?await studioClips():null;
  for(const c of clips){
    const status=localStorage.getItem(c.key);
    if(status&&status!=='approved')throw Error('Approval changed in another tab. Reload the recordings.');
    if(current){
      const active=current.find(v=>v.itemId===c.itemId&&v.language===c.language&&v.gender===c.gender);
      if(!active||await decisionKey(c.job,active.blob)!==c.key)
        throw Error('A saved take changed. Load Studio takes again and review the new recording.');
    }
  }
  return clips;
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
  a.href=URL.createObjectURL(await approvedPack(await selection(),jobs));a.download=isPilot?packName:collection+'-approved.zip';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  return 'Exported approved recordings only.';
});
$('publish').onclick=()=>run(async()=>{
  const token=$('token').value.trim();$('token').value='';
  if(!approved().length)throw Error('Approve a recording first.');
  if(data.revision.startsWith('private-'))throw Error('Private Studio is export only.')
  const version=await publish(await selection(),jobs,token,text=>confirm(text));
  if(!version)return 'Publication cancelled.';
  try{localStorage.setItem('bhaasa.sounds.published',version);}catch{}
  return 'Published to BhaasaAudio. Reload the library in the learner.';
});
await run(async()=>{
  data=await (await fetch('data.json')).json();
  identity(data);
  jobs=slots(data,collection);
  const label=id=>(id.startsWith('ml-')?'Malayalam':'French')+' · '+data.sections[id.split('-')[1]];
  const picker=$('collection');
  for(const id of Object.keys(data.plans))picker.add(new Option(label(id),id,false,id===collection));
  picker.disabled=false;
  picker.onchange=()=>{location.hash=picker.value};
  window.onhashchange=()=>location.reload();
  $('back').href='./#'+collection;
  $('localOnly').hidden=isPilot;
  for(const el of document.querySelectorAll('.pilot'))el.hidden=!isPilot||data.revision.startsWith('private-');
  if(!isPilot){
    document.title=$('heading').textContent=label(collection);
    $('coverage').textContent=jobs.length/4+' entries · two voices per language.';
  }
  draw();
});
