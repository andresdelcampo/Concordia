import assert from 'node:assert/strict'
import {fresh,step,command,complement,restore} from './sim.js'

// A won fight over the carrier sends the best pair down the deck.
const w=fresh(),s=w.ships[0];command(w,'cv',{type:'patrol'})
const craft=complement(w,'cv'),rad=Math.PI/180,seen=[]
for(let i=0;i<1560;i++)step(w)
s.spawnIndex=4;command(w,'cv',{type:'spawnKilrathi'})
let copy,rolled=false,low=1e9,lead
for(let i=0;i<60*150;i++){
 const had=s.flypast
 step(w,e=>seen.push(e))
 if(copy)step(copy)
 if(s.flypast&&!copy)copy=restore(JSON.stringify(w))
 if(s.flypast?.stage==='run'){
  lead=s.flypast.lead
  const a=craft[lead],c=Math.cos(s.h*rad),b=Math.sin(s.h*rad),x=a.x-s.x,z=a.z-s.z
  rolled||=Math.abs(a.spin)>90
  if(Math.abs(z*c-x*b)<300){assert(Math.abs(x*c+z*b)<40,'flies down the middle of the deck');low=Math.min(low,a.y-(s.y??0))}
 }
 if(had&&!s.flypast&&rolled)break
}
const over=seen.find(e=>e.type==='battleOver')
assert(over&&/\d/.test(over.relay),'the score names who shot down whom')
assert(seen.some(e=>e.type==='flypast')&&rolled&&!s.flypast)
assert(low>60&&low<110,'clears the bridge: '+low)
assert(!craft[lead].spin)
assert.deepEqual(copy.ships[0],s)
// A new raid calls the pair straight back to work.
{
 const c=fresh(),q=c.ships[0];command(c,'cv',{type:'patrol'})
 for(let i=0;i<1560;i++)step(c)
 q.flypast={lead:0,since:q.sectorTick,stage:'join'};step(c);assert(q.flypast)
 command(c,'cv',{type:'spawnKilrathi'});step(c)
 const pair=complement(c,'cv').slice(0,2)
 for(let i=0;i<600&&q.flypast;i++)step(c)
 assert(!q.flypast&&pair.every(a=>!a.spin))
}
// A damaged save starts without one.
{
 const c=fresh();c.ships[0].flypast={lead:99,stage:'?'}
 const r=restore(JSON.stringify(c));assert(!r.ships[0].flypast);step(r)
}
console.log('Flypast tests passed')
