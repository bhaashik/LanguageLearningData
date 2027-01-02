import assert from 'node:assert/strict'
import {slide} from '../web/video.js'
const track={chapters:[{start:0,title:'ചായ',roman:'chaaya'}],
 cues:[['Meaning','Tea'],['Recall','Say it'],['Listen','ചായ'],['Repeat','ചായ']]
 .map(([kind,text],start)=>({kind,text,start,itemId:'a'}))}
assert.deepEqual(slide(track,1),{kind:'Recall',text:'Tea',caption:'Say it',paired:undefined,guide:''})
assert.equal(slide(track,2).guide,'chaaya')
assert.equal(slide(track,2).paired,'Tea')
track.cues=[track.cues[2],track.cues[1],track.cues[0]].map((cue,start)=>({...cue,start}))
assert.equal(slide(track,1).paired,undefined)
assert.equal(slide(track,2).paired,'ചായ')
console.log('Recall masking and guide timing passed')
