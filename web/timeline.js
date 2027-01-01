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
export function timeline(lessons,lang,known=[]){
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
    return {id,unit,offset,lesson,item,cues};
  }));
}

export function productionIndex(course,lang,fingerprint){
  const byId=new Map(course.items.map(item=>[item.id,item]));
  const lessons=course.lessons.map(l=>({...l,items:l.items.map(id=>byId.get(id))}));
  const entries=timeline(lessons,lang).map(({id,lesson,item,cues,offset})=>({
    id,lessonId:lesson.id,title:lesson.title,itemId:item.id,roman:item.roman,
    comparisons:offset?undefined:Object.fromEntries(
      Object.keys({...backgrounds.languages,...backgrounds.scripts}).flatMap(key=>{
        const [line]=comparisons(lang,item.section,[key],lesson.id);
        return line?[[key,line]]:[];
      })),
    cues
  }));
  return {format:'bhaasa-timeline-v1',lang,fingerprint,entries};
}
