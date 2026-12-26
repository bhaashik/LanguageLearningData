export async function checkWav(blob){
 if(!blob||blob.size<=44||blob.size>20*1024*1024||await blob.slice(0,4).text()!=='RIFF'||await blob.slice(8,12).text()!=='WAVE')throw Error('Select a WAV up to 20 MB.')
 await new OfflineAudioContext(1,1,44100).decodeAudioData(await blob.arrayBuffer())
 return blob
}
export async function toWav(blob){
 const context=new OfflineAudioContext(1,1,24000)
 const buffer=await context.decodeAudioData(await blob.arrayBuffer())
 const samples=buffer.getChannelData(0)
 const bytes=new Uint8Array(44+samples.length*2)
 const view=new DataView(bytes.buffer)
 const write=(offset,text)=>bytes.set(new TextEncoder().encode(text),offset)
 write(0,'RIFF');write(8,'WAVEfmt ');write(36,'data')
 for(const [i,v] of [[4,bytes.length-8],[16,16],[24,24000],[28,48000],[40,bytes.length-44]])view.setUint32(i,v,true)
 for(const [i,v] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(i,v,true)
 samples.forEach((v,i)=>view.setInt16(44+2*i,Math.max(-1,Math.min(1,v))*32767,true))
 return new Blob([bytes],{type:'audio/wav'})
}
export function clipMetadata(data,lang,task,record){
 const c=task.clip
 const english=c.language.startsWith('en')
 const item=data.courses[lang].items.find(i=>i.id===c.id||'translation-'+lang+'-'+i.id===c.id||i.id===c.id.replace('number-en-','number-ml-'))
 if(!item)throw Error('Unknown clip '+c.id)
 return {itemId:c.id,language:english?'en':lang,text:c.text,section:item.section,
  scope:english&&item.kind!=='number'?'translation':item.kind,mime:'audio/wav',
  provider:'studio',model:record.model||'manual',voice:c.voice,gender:c.gender,
  profileName:'Studio '+c.voice,path:task.key}
}
