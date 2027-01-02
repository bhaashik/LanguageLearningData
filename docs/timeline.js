// Shared by course production and the learner. Cue positions are semantic:
// speech duration depends on the selected recording or device voice.
export const backgrounds={
  languages:{en:'English',hi:'Hindi',fr:'French',ml:'Malayalam'},
  scripts:{latin:'Latin',deva:'Devanagari',mlym:'Malayalam'}
};
const bridges={
  ml:{
    script:{
      latin:'In the Latin alphabet vowels are usually separate letters. In Malayalam a vowel can also be a mark attached to a consonant.',
      deva:'Like Devanagari, Malayalam has independent vowels and vowel signs. Compare क and का with ക and കാ.',
      mlym:'You already read Malayalam. Listen for vowel length as you follow the letters.'
    },
    words:{
      en:'English often puts a preposition before a noun. Malayalam often adds a case ending to the noun instead.',
      hi:'In Hindi you often use a postposition after a noun. In Malayalam listen for a case ending on the noun.',
      fr:'French nouns often come with an article. Malayalam has no direct equivalent of the French definite article.'
    },
    phrases:{
      en:'English usually puts the verb before its object. In Malayalam listen for the verb near the end.',
      hi:'As in Hindi, a Malayalam statement often places the verb last. Listen for how the ending changes.',
      fr:'French statements usually place the verb before its object. Malayalam often places it last.'
    }
  },
  fr:{
    script:{
      latin:'French uses the Latin alphabet. Familiar letters can represent different sounds, and accents can change the reading.',
      deva:'Unlike a Devanagari consonant, a French consonant letter carries no inherent vowel.',
      mlym:'Malayalam can attach a vowel sign to a consonant. French writes vowels as separate letters, sometimes in pairs.'
    },
    words:{
      en:'Unlike English, French assigns grammatical gender to nouns. Learn the article together with the noun when you hear one.',
      hi:'French and Hindi both have grammatical gender. The same noun can have different genders in the two languages.',
      ml:'French often uses an article before a noun where Malayalam needs none.'
    },
    phrases:{
      en:'As in English, French statements often put the subject before the verb. Listen for short unstressed pronouns.',
      hi:'Hindi often puts the verb last. In French listen for it just after the subject.',
      ml:'Malayalam often puts the verb last. French usually puts it before a noun object.'
    }
  }
};
// Topic-specific English prompts override the general section comparison.
const prompts={
  'first-vowels':'English vowel letters can have many readings. In Malayalam listen for pairs of short and long vowels.',
  'more-vowels':'English often uses several letters for a diphthong. Malayalam can write one with a single independent vowel.',
  consonants:'English speakers often vary the puff of air after a consonant without noticing. Malayalam spelling distinguishes aspirated letters.',
  'vowel-signs':'English writes a vowel after a consonant. A Malayalam vowel sign may appear to its left, right, or on both sides.',
  endings:'English can end a word with a bare consonant. Malayalam has special letters called chillus for several such endings.',
  food:'English often uses a separate word for a request. In Malayalam listen for the expression of need after the thing requested.',
  home:'English uses one common word for you. Malayalam offers different forms depending on familiarity and respect.',
  around:'Where English puts to before a place name, Malayalam can mark direction at the end of the name.',
  help:'In English we often start a request with please. Listen for how Malayalam can mark politeness on the verb.',
  'ml-use-identity':'Where English uses am, is or are before a description, listen for the linking verb at the end in Malayalam.',
  'ml-use-possession':'English says I have something. Malayalam often expresses this as something existing for me.',
  'ml-use-questions':'English often moves a question word to the front. Malayalam can keep it where the answer would go.',
  'ml-use-relative':'English usually puts a relative clause after the noun. Malayalam puts a participial description before it.',
  'fr-start-vowels':'English and French share vowel letters, but compare the English and French names of the letter A.',
  'fr-start-consonants':'English often pronounces the last consonant of a word. Many final consonants in French are silent.',
  'fr-start-accents':'English rarely needs an accent to distinguish words. In French an accent can distinguish two words even when they sound alike.',
  'fr-use-avoir':'English says I am a certain age. French uses the verb meaning to have and counts years.',
  'fr-use-agreement':'English adjectives usually keep one form. French adjectives can change with gender and number.',
  'fr-use-possessives':'English his and her refer to the owner. French possessives also reflect the noun that follows.',
  'fr-use-questions':'English sometimes adds do to form a question. French can keep statement word order and change intonation.',
  'fr-use-negation':'English often uses one negative word. Written French often puts two negative elements around a verb.',
  'fr-use-pronouns':'An English object pronoun usually follows the verb. In an ordinary French statement it often comes before the verb.',
  'fr-use-near-future':'As in English going to, French can use a verb of motion followed by an infinitive for future plans.'
};
export function comparisons(lang,section,known=[],lessonId){
  const topic=section==='constructions'?'phrases':section;
  const table={...bridges[lang]?.[topic]};
  if(Object.hasOwn(prompts,lessonId))table.en=prompts[lessonId];
  return Object.entries(table).filter(([key])=>known.includes(key)).map(([,text])=>text);
}
// Both apps start with the same canonical cues. Only the presentation order
// changes. Keep the first Repeat and Recall IDs compatible with saved scripts.
const orders={target:'Target first',english:'English first',alternating:'Alternate by item',hidden:'Target only'}
const timing={after:'After the pair',before:'Before the answer'}
const presets={
 standard:['Listen and repeat','target',2,4,'after'],
 recall:['Recall the target','english',1,6,'before'],
 meaning:['Recall the meaning','target',1,4,'before'],
 mixed:['Two-way review','alternating',1,4,'before'],
 dictation:['Dictation','target',2,10,'before'],
 immersion:['Immersion','hidden',1,0,'after'],
 quick:['Quick revision','target',1,0,'after']
}
function preset(name){
  const [,order,plays,pause,when]=presets[name]
  return {order,plays,pause,when}
}
export function practiceSettings(value={}){
  return {
    order:Object.hasOwn(orders,value.order)?value.order:'target',
    plays:[1,2,3,5].includes(value.plays)?value.plays:2,
    pause:[0,2,4,6,10].includes(value.pause)?value.pause:4,
    when:Object.hasOwn(timing,value.when)?value.when:'after',
    swap:value.swap===true
  }
}
export function sequence(cues,options,ordinal){
  const {order,plays,pause,when,swap}=practiceSettings(options)
  const listen=cues.find(c=>c.kind==='Listen')
  const meaning=cues.find(c=>c.kind==='Meaning')
  const english=order==='english'||(order==='alternating'&&ordinal%2===1)
  const hidden=order==='hidden'
  const out=hidden?[]:cues.filter(c=>c.kind==='Lesson'||c.kind==='Compare')
  const gap=text=>{if(pause)out.push({kind:'Recall',text,seconds:pause})}
  out.push(english?meaning:listen)
  if(!hidden){
    if(when==='before')gap(english?'Say it in the target language':'Recall the meaning')
    out.push(english?listen:meaning)
  }
  if(hidden||when==='after')gap('Say it aloud')
  for(let i=1;i<plays;i++){
    const repeat={...listen,kind:'Repeat'}
    if(i>1)repeat.variant=String(i)
    if(swap&&i%2===1)repeat.alternate=true
    out.push(repeat)
  }
  return out
}

export function practiceControls(root,initial,change){
  function select(id,label,choices){
    const field=document.createElement('label')
    field.textContent=label+' '
    const input=document.createElement('select')
    input.id=id
    for(const [key,name] of Object.entries(choices))input.add(new Option(name,key))
    field.append(input)
    root.append(field)
    return input
  }
  const style=select('preset','Learning style',{...Object.fromEntries(Object.entries(presets).map(([k,v])=>[k,v[0]])),custom:'Custom'})
  const order=select('order','Translation order',orders)
  const plays=select('plays','Target plays per item',{1:1,2:2,3:3,5:5})
  const pause=select('pause','Recall pause',{0:'Off',2:'2 s',4:'4 s',6:'6 s',10:'10 s'})
  const when=select('when','Pause placement',timing)
  const swap=select('swap','Target voice on repeats',{same:'Same voice',alternate:'Alternate voices'})
  const summary=document.createElement('p')
  root.append(summary)
  function show(options){
    const values=practiceSettings(options)
    for(const input of [order,plays,pause,when])input.value=values[input.id]
    swap.value=values.swap?'alternate':'same'
    style.value=Object.keys(presets).find(k=>Object.entries(preset(k)).every(([key,v])=>values[key]===v))||'custom'
    when.disabled=!values.pause||values.order==='hidden'
    swap.disabled=values.plays===1
    const describe=i=>sequence([{kind:'Listen'},{kind:'Meaning'}],values,i).map(c=>
      c.seconds?c.seconds+' s':c.kind==='Meaning'?'English':'Target').join(' → ')
    summary.textContent=describe(0)+(values.order==='alternating'?' / '+describe(1):'')
  }
  root.onchange=e=>{
    const settings=practiceSettings({order:order.value,plays:+plays.value,pause:+pause.value,when:when.value,swap:swap.value==='alternate'})
    if(e.target===style&&style.value!=='custom')Object.assign(settings,preset(style.value))
    show(settings)
    change(settings)
  }
  show(initial)
  return show
}

export function timeline(lessons,lang,known=[],options={}){
  let ordinal=0;
  return lessons.flatMap((lesson,unit)=>lesson.items.map((item,offset)=>{
    const id=JSON.stringify([lesson.id,item.id]);
    const cues=[];
    const say=(kind,text,language='en',itemId)=>cues.push({kind,text,language,itemId});
    if(!offset){
      say('Lesson',lesson.title);
      for(const line of comparisons(lang,item.section,known,lesson.id))say('Compare',line);
    }
    say('Listen',item.ml,lang,item.id);
    say('Meaning',item.meaning,'en','translation-'+lang+'-'+item.id);
    cues.push({kind:'Recall',text:'Say it aloud',seconds:4});
    say('Repeat',item.ml,lang,item.id);
    return {id,unit,offset,lesson,item,cues:sequence(cues,options,ordinal++)};
  }));
}

export function productionIndex(course,lang,fingerprint){
  const byId=new Map(course.items.map(item=>[item.id,item]));
  const lessons=course.lessons.map(l=>({...l,items:l.items.map(id=>byId.get(id))}));
  const entries=timeline(lessons,lang).map(({id,lesson,item,cues,offset})=>({
    id,lessonId:lesson.id,title:lesson.title,itemId:item.id,roman:item.roman,
    ipa:item.ipa,devanagari:item.devanagari,pronunciation:item.pronunciation,
    comparisons:offset?undefined:Object.fromEntries(
      Object.keys({...backgrounds.languages,...backgrounds.scripts}).flatMap(key=>{
        const [line]=comparisons(lang,item.section,[key],lesson.id);
        return line?[[key,line]]:[];
      })),
    cues
  }));
  return {format:'bhaasa-timeline-v1',lang,fingerprint,entries};
}
