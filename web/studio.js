import {detect,validate} from './split.js';
export function studio(group){
  return `<section class="studio">
    <details id="splitter"><summary>Split a continuous recording</summary>
    <p>Record one voice in script order with two seconds of quiet between entries. Use MP3 or WAV up to 50 MB and 15 minutes. Processing stays on this device. Keep the original file. Unsaved edits disappear when you leave this page.</p>
    <fieldset id="editor"><div class="numbers-fields">
    <label>Voice<select id="track">${[group.name,'English'].flatMap(name=>['male','female'].map(g=>`<option>${name} ${g}</option>`)).join('')}</select></label>
    <label>Continuous recording<input id="track-file" type="file" accept="audio/*"></label>
    <label>Minimum silence (s)<input id="gap" type="number" value="1.2" min=".1" max="10" step=".1"></label>
    <label>Threshold (dB)<input id="db" type="number" value="-40" min="-90" max="-1"></label>
    <label>Padding (s)<input id="pad" type="number" value="0.1" min="0" max="1" step=".01"></label></div>
    <button class="button primary" id="detect">Detect pauses</button>
    <div id="review-track" hidden>
      <p>Preview each clip and check its assigned entry. Times are in seconds. Split divides at the midpoint. Edit the boundaries to fine-tune. Changing the count resets assignments to script order.</p>
      <div class="numbers-actions"><button id="undo">Undo</button><button id="stop-preview">Stop preview</button><button id="timings">Download timings</button></div>
      <label>Missing speech? Append one separate audio clip, then check its assignment (up to 60 seconds).
        <input type="file" id="extra" accept="audio/*">
      </label>
      <div id="segments"></div>
      <button class="button primary" id="commit">Approve and save clips</button>
    </div></fieldset></details>
    <p role="status" id="studio-status"></p></section>`;
}
function mono(buffer){
  const data=new Float32Array(buffer.length);
  for(let i=0;i<buffer.numberOfChannels;i++){
    const channel=buffer.getChannelData(i);
    for(let j=0;j<data.length;j++)data[j]+=channel[j]/buffer.numberOfChannels;
  }
  return data;
}

export function setupStudio(group,control,saveClips,exportFile){
  const $=id=>document.getElementById(id),say=t=>$('studio-status').textContent=t;
  const editor=$('editor'),voice=$('track'),rows=$('segments'),history=[];
  let pcm,parts=[],preview,alive=true;
  const rate=24000,duration=()=>pcm.length/rate;
  const stop=()=>{$('previewBar').hidden=true;if(preview){preview.pause();URL.revokeObjectURL(preview.src);preview=null;}};
  const target=i=>group.pairs[i]?.[Math.floor(voice.selectedIndex/2)];
  const clip=p=>numberWav([{samples:(p.samples||pcm).subarray(Math.round(p.start*rate),Math.round(p.end*rate)),pauseAfter:0}],rate);
  const remember=()=>{history.push(parts.map(p=>({...p})));if(history.length>50)history.shift();};
  function render(reset=false){
    stop();
    if(reset)parts.forEach((p,i)=>p.entry=i);
    $('review-track').hidden=false;
    $('undo').disabled=!history.length;
    const expected=group.pairs.length;
    rows.replaceChildren();
    const options=document.createElement('select');
    options.add(new Option('Unassigned','-1'));
    group.pairs.forEach((_,i)=>options.add(new Option((i+1)+' · '+target(i).ml,i)));
    for(const [i,p] of parts.entries()){
      const row=document.createElement('div');
      row.className='segment';
      row.innerHTML=`<strong>#${i+1}</strong><label>Assign to </label>
        <label>Start<input type="number" step="any" data-time="start"></label>
        <label>End<input type="number" step="any" data-time="end"></label>
        <div class="numbers-actions"><button data-edit="play">Preview</button><button data-edit="split">Split</button>
        <button data-edit="merge" ${i===parts.length-1?'disabled':''}>Merge next</button><button data-edit="remove">Remove</button></div>`;
      if(p.samples){
        row.querySelector('strong').textContent+=' · '+p.file;
        row.querySelector('[data-edit=split]').disabled=true;
      }
      if(p.samples||parts[i+1]?.samples)row.querySelector('[data-edit=merge]').disabled=true;
      const select=options.cloneNode(true);
      row.querySelector('label').append(select);
      select.value=p.entry<expected?p.entry:-1;
      select.onchange=()=>{remember();p.entry=Number(select.value);check();};
      for(const input of row.querySelectorAll('input')){
        const field=input.dataset.time;
        input.value=Number(p[field].toFixed(6)).toString();
        input.onchange=()=>{remember();p[field]=input.valueAsNumber;stop();check();};
      }
      row.onclick=async e=>{
        const action=e.target.dataset.edit;
        if(!action)return;
        stop();
        if(action==='play'){
          if(!(p.start>=0&&p.end>p.start&&p.end<=(p.samples?p.samples.length/rate:duration())))return say('Check start and end.');
          control.pause();
          preview=new Audio(URL.createObjectURL(clip(p)));
          preview.onended=stop;
          $('previewBar').hidden=false;
          try{await preview.play();}catch{if(alive&&preview){stop();say('Cannot preview this clip.');}}
          return;
        }
        remember();
        if(action==='split'){
          const mid=(p.start+p.end)/2;
          parts.splice(i,1,{start:p.start,end:mid},{start:mid,end:p.end});
        }else if(action==='merge')parts.splice(i,2,{start:p.start,end:parts[i+1].end});
        else parts.splice(i,1);
        render(true);
      };
      rows.append(row);
    }
    check();
  }
  function check(){
    const count=group.pairs.length;
    let message=parts.length+' of '+count+' segments. ';
    try{validate(parts,duration(),count);$('commit').disabled=false;message+='Check every assignment before saving.';}
    catch(e){$('commit').disabled=true;message+=e.message;}
    $('undo').disabled=!history.length;
    $('extra').disabled=parts.length>=count;
    say(message);
  }
  voice.onchange=()=>{if(pcm)render();};
  $('undo').onclick=()=>{parts=history.pop();render();};
  $('endPreview').onclick=$('stop-preview').onclick=stop;
  $('track-file').onchange=()=>{stop();pcm=null;parts=[];history.length=0;$('review-track').hidden=true;say('');};
  $('extra').onchange=async e=>{
    const file=e.target.files[0];
    if(!file)return;
    editor.disabled=true;stop();
    try{
      if(file.size>10*1024*1024)throw Error('Choose a clip under 10 MB.');
      const ctx=new (globalThis.AudioContext||globalThis.webkitAudioContext)({sampleRate:rate});
      try{
        const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
        if(!alive)return;
        if(buffer.duration>60||buffer.sampleRate!==rate)throw Error('Choose a short clip that can be decoded at 24 kHz.');
        const entry=group.pairs.findIndex((_,i)=>!parts.some(p=>p.entry===i));
        remember();
        parts.push({start:0,end:buffer.duration,entry,file:file.name,samples:mono(buffer),length:buffer.duration});
        render();
        rows.lastChild.scrollIntoView({block:'nearest'});
      }finally{await ctx.close();}
    }catch(err){if(alive)say(err.message);}
    finally{e.target.value='';editor.disabled=false;}
  };
  $('detect').onclick=async()=>{
    const file=$('track-file').files[0];
    if(!file||file.size>50*1024*1024)return say('Choose a recording up to 50 MB.');
    for(const id of ['gap','db','pad'])if(!$(id).value||!$(id).reportValidity())return say('Check detection settings.');
    stop();editor.disabled=true;say('Detecting pauses…');
    try{
      if(!pcm){
        const ctx=new (globalThis.AudioContext||globalThis.webkitAudioContext)({sampleRate:rate});
        try{
          const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
          if(!alive)return;
          if(buffer.duration>900)throw Error('Choose a track up to 15 minutes.');
          if(buffer.sampleRate!==rate)throw Error('Browser cannot decode at 24 kHz.');
          pcm=mono(buffer);
        }finally{await ctx.close();}
      }
      if(!alive)return;
      const found=detect(pcm,rate,{gap:+$('gap').value,db:+$('db').value,pad:+$('pad').value});
      if(!found.length)throw Error('No speech detected. Lower the threshold.');
      if(found.length>250)throw Error('Too many segments. Increase minimum silence.');
      if(parts.length)remember();
      parts=found;render(true);
    }catch(e){if(alive)say(e.message);}
    finally{editor.disabled=false;}
  };
  $('timings').onclick=()=>{
    const data={key:group.key,voice:voice.value,segments:parts.map(({samples,...p})=>({...p,id:target(p.entry)?.id}))};
    exportFile(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),group.key+'-timings.json').catch(e=>say(e.message));
  };
  $('commit').onclick=async()=>{
    try{
      validate(parts,duration(),group.pairs.length);
      if(!confirm('Save '+parts.length+' '+voice.value+' clips? This replaces existing supplied recordings for these items and this voice in this collection.'))return;
      stop();control.pause();editor.disabled=true;
      const gender=voice.selectedIndex%2?'female':'male';
      const profile={provider:'section-file',model:'v1',voice:gender,gender,name:'Supplied · '+voice.value};
      await saveClips(parts.map(p=>({order:p.entry+1,english:voice.selectedIndex>=2,profile,blob:clip(p)})));
      if(!alive)return;
      await control.useSupplied();
      if(alive)say('Saved '+parts.length+' clips on this device. Play the range below or navigate entry by entry.');
    }catch(e){if(alive)say(e.message);}
    finally{editor.disabled=false;}
  };
  return {stop,cleanup(){alive=false;stop();pcm=null;}};
}
export function numberWav(segments,rate=24000){
  const length=segments.reduce((sum,s)=>sum+s.samples.length+Math.round(s.pauseAfter*rate),0);
  if(length>50*1024*1024)throw Error('Choose a smaller range for a recording under 100 MB.');
  const buffer=new ArrayBuffer(44+length*2),view=new DataView(buffer);let at=44;
  const text=(at,s)=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i));};
  text(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,length*2,true);
  for(const segment of segments){for(const sample of segment.samples){const value=Math.max(-1,Math.min(1,sample));view.setInt16(at,Math.round(value*(value<0?32768:32767)),true);at+=2;}at+=Math.round(segment.pauseAfter*rate)*2;}
  return new Blob([buffer],{type:'audio/wav'});
}
