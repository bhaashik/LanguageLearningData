import {collectionOf,pilot} from './collections.js';
import {repository,packName,readApproved,approvedPack} from './approved-pack.js';

export async function publish(clips,jobs,token,confirmWrite,send=fetch){
  if(collectionOf(jobs)!==pilot)throw Error('Private publishing supports Malayalam Sounds only.');
  if(!/^github_pat_[A-Za-z0-9_]+$/.test(token))throw Error('Enter a fine-grained token for BhaasaAudio.');
  await approvedPack(clips,jobs);
  const path='/contents/'+packName;
  async function call(url,accept='application/vnd.github+json',body){
    const r=await send('https://api.github.com/repos/'+repository+url,{
      method:body?'PUT':'GET',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      headers:{Authorization:'Bearer '+token,Accept:accept,'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined
    });
    if(!r.ok)throw Error('GitHub HTTP '+r.status+'. Check access or reload before retrying.');
    return r;
  }
  async function check(){
    const info=await (await call('')).json();
    if(info.full_name!==repository||info.private!==true||info.has_pages!==false||info.default_branch!=='main')
      throw Error('Expected private BhaasaAudio on main with Pages disabled.');
  }
  await check();
  const root=await (await call('/contents?ref=main')).json();
  const entry=root.find(f=>f.name===packName);
  let previous=[];
  if(entry){
    if(entry.type!=='file'||!entry.sha)throw Error('Unexpected library entry.');
    const r=await call(path+'?ref=main','application/vnd.github.raw+json');
    previous=await readApproved(await r.blob(),jobs);
  }
  const key=c=>JSON.stringify([c.itemId,c.language,c.gender]);
  const merged=new Map(previous.map(c=>[key(c),{...c,review:{status:'approved'}}]));
  const replaced=[];
  for(const c of clips){
    if(merged.has(key(c)))replaced.push(c.text+' ('+c.gender+')');
    merged.set(key(c),c);
  }
  const pack=await approvedPack([...merged.values()],jobs);
  if(!confirmWrite('Publish '+clips.length+' approved clips to private '+repository+'? '+merged.size+' total after merging. Replacements: '+(replaced.join(', ')||'none')+'. Prior versions remain in Git history.'))return false;
  const bytes=new Uint8Array(await pack.arrayBuffer());
  let binary='';
  for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  await check();
  await call(path,undefined,{message:'Publish reviewed Malayalam Sounds',branch:'main',content:btoa(binary),sha:entry?.sha});
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
