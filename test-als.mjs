import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {command,complement,fresh,step} from './sim.js'
import {alsCall,markLead,railSide} from './flight.js'
import {radio,echo,radioQueue,slot,book} from './comms.js'

// Clip lengths from the voice bank: 64 kbit/s MP3, so 8000 bytes a second.
const bank=readFileSync(new URL('./Voices.bin',import.meta.url)),size=bank.readUInt32LE(0)
const length=new Map(JSON.parse(bank.subarray(4,4+size)).map(([who,text,bytes])=>[who+'|'+text,bytes/8000]))
const mark=4.0 // "mark" begins 4.0 s into Edmond's ALS line

// Recover flights and play their calls through the radio, on the same queue
// as voices.js without the audio, to hear when each line actually starts.
function recover(order,value,wait){
 const w=fresh(),s=w.ships[0],craft=complement(w,s.id)
 const ctx={currentTime:0},played=[],calls=[],finals=new Map(),gates=new Map(),q=radioQueue()
 const voices={say(who,text,urgent,timing){
  const key=who+'|'+text
  if(!length.has(key))return false
  if(urgent){q.lines=[];q.free=0}
  const start=slot(q,ctx.currentTime,length.get(key),timing)
  played.push({who,text,at:ctx.currentTime,start})
  return true
 },book(who,text,delay){book(q,ctx.currentTime+delay,length.get(who+'|'+text))},busy:()=>q.free>ctx.currentTime}
 const transmit=radio(ctx,voices)
 const notify=e=>{
  const a=craft.find(f=>f.id===e.id)
  if(!a||!['inbound','landing','engaged','secured','waveOff'].includes(e.type))return
  ctx.currentTime=e.tick/60
  const quiet=echo(s.ops.history,e,craft)
  calls.push({...e,quiet})
  if(!quiet)transmit(e.type,a,e.tick/60)
 }
 const run=seconds=>{for(let i=0;i<seconds*60;i++){
  const before=craft.map(a=>[a.mode,!!a.final])
  step(w,notify)
  craft.forEach((a,k)=>{
   if(a.final&&!before[k][1])finals.set(a.id,w.tick/60)
   if(a.mode==='land'&&before[k][0]!=='land')gates.set(a.id,w.tick/60)
  })
 }}
 assert(command(w,s.id,{type:order,value}))
 run(wait)
 assert(command(w,s.id,{type:order==='patrol'?'recover':'recallPair',value}))
 run(150)
 assert(craft.every(a=>a.mode==='bay'))
 return {craft,calls,played,finals,gates}
}

for(const [order,value,flights,wait] of [['launchPair',0,1,60],['launchPair',2,1,75],['patrol',undefined,3,60],['patrol',undefined,3,130]]){
 const {craft,calls,played,finals,gates}=recover(order,value,wait)
 console.log((order+(value??'')).padEnd(11),'gates',craft.map(a=>gates.get(a.id)?.toFixed(1)).join(' '))
 for(const p of played)console.log('  ',p.at.toFixed(2).padStart(6),p.start===null?'SKIPPED     ':('start '+p.start.toFixed(2)).padEnd(12),p.who.padEnd(12),p.text)
 const time=(type,a)=>calls.find(e=>e.type===type&&e.id===a.id).tick/60
 let held=0
 for(const a of craft.filter(a=>gates.has(a.id))){
  // Clearance, then the countdown, and the ALS turns the fighter onto final
  // on the "mark".
  assert(Math.abs(time('engaged',a)-time('landing',a)-alsCall)<.02)
  // One pilot in a full recovery may have to let another cross first.
  const late=Math.abs(finals.get(a.id)-time('engaged',a)-markLead)
  assert(late<.2||order==='patrol'&&late<1&&!held++,'final '+(finals.get(a.id)-time('engaged',a)))
  // A flight lands as it launches: both rails, a few seconds apart at most.
  const mate=craft[a.i^1]
  assert.notEqual(railSide(a.stand),railSide(mate.stand))
  assert(Math.abs(gates.get(a.id)-gates.get(mate.id))<7,'pair landed apart')
 }
 // Every fighter logs its own calls; only the first of each pair is heard.
 for(const type of ['inbound','landing','engaged'])assert.equal(calls.filter(e=>e.type===type&&!e.quiet).length,flights)
 // The countdown is never held back or talked over, so "mark" goes out as
 // the final starts.
 const als=played.filter(p=>p.text.startsWith('ALS'))
 for(const p of als)for(const o of played)if(o!==p&&o.start!==null)
  assert(o.start+length.get(o.who+'|'+o.text)<=p.start+.01||o.start>=p.start+length.get(p.who+'|'+p.text),'line over the countdown: '+o.text)
 assert.equal(als.length,flights)
 for(const p of als){
  const call=calls.find(e=>e.type==='engaged'&&!e.quiet&&Math.abs(e.tick/60-p.at)<1e-6)
  assert(p.start!==null,'countdown dropped')
  const off=p.start+mark-finals.get(call.id)
  assert(Math.abs(off)<.25,'mark off by '+off)
 }
}
console.log('ALS: one call set per pair, final on the "mark", pairs land side by side')
