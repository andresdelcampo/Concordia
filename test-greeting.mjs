// Sparks's "Glad you made it back alive" is for close calls, and only now and
// then after a routine landing.
import assert from 'node:assert/strict'
import {greets,closeCall,radio} from './comms.js'
assert.ok(greets({i:0,fault:'surge',frame:{condition:90},pilot:{sorties:3}}))
assert.ok(greets({i:1,frame:{condition:30},pilot:{sorties:3}}))
assert.ok(!closeCall({i:1,frame:{condition:90},pilot:{sorties:3}}))
let said=0,n=0
for(let i=0;i<6;i++)for(let sorties=1;sorties<=40;sorties++,n++)said+=greets({i,frame:{condition:80},pilot:{sorties}})
assert.ok(said/n>.05&&said/n<.2,'routine greetings '+said+'/'+n)
// Routine landings without the greeting stay silent on the deck.
const lines=[],ctx={currentTime:10}
const say=radio(ctx,{say:(who,text)=>(lines.push(text),true)})
say('secured',{i:0,frame:{condition:80},pilot:{sorties:2}})
assert.equal(lines.length,0)
say('secured',{i:0,fault:'surge',frame:{condition:80},pilot:{sorties:2}})
assert.deepEqual(lines,['Glad you made it back alive, sir.'])
console.log('greeting ok',said+'/'+n)
