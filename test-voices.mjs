// Fly long campaigns under changing orders. Every message the watch can put on
// the air must have a recording, whole or joined from phrases.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {advance,command,complement,fresh} from './sim.js'
import {compose} from './voice-lines.js'
import * as lanes from './traffic.js'
import {systems} from './systems.js'
import {pilots} from './campaign.js'
import {phrase,speaker,messages} from './comms.js'

const bank=readFileSync(new URL('./Voices.bin',import.meta.url)),size=bank.readUInt32LE(0)
const lines=new Set(JSON.parse(bank.subarray(4,4+size)).map(([who,text])=>who+'|'+text))
const heard=new Map()
function listen(s){
 // Sparks speaks in person, so deck notes are only read.
 for(const e of s.command.log)if(e.role!=='deck')for(const text of new Set([e.text,e.said??e.text]))heard.set(e.by+'|'+text,[e.by,text])
}
for(let run=0;run<4;run++){
 const w=fresh(),s=w.ships[0],craft=complement(w,s.id)
 let seed=run*7919+1
 const pick=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n
 const send=(type,value,extra)=>command(w,s.id,{type,value,...extra})
 if(run===1)s.ops.quiet=60*40
 // Run 0 flies the campaign with few questions. The others change orders often.
 send('fleet',true)
 for(let t=0;t<(run?5400:14400);t+=5){
  advance(w,5)
  if(pick(run?3:8)===0)send('captain',['report','delay'][pick(2)])
  if(run&&pick(14)===0){
   const order=pick(13)
   if(order===0)send('captain','power',{enabled:!s.command.autoPower})
   else if(order===1)send('captain','meet')
   else if(order===2)send('captain','prepare')
   else if(order===3)send('captain','repair',{tail:craft[pick(6)].frame?.id})
   else if(order===4)send('captain','patrol')
   else if(order===5)send('captain',['escort','relay'][pick(2)])
   else if(order===6)send('navPatrol',pick(3))
   else if(order===7)send('recover')
   else if(order===8)send('jump',pick(6),{mode:'recall'})
   else if(order===9)send('emergency')
   else send('captain','campaign')
  }
  listen(s)
 }
}
// Convoy calls in every system, along every route and from every pilot, so a
// renamed receiver or a new destination can't slip past the flights above.
const carrier=fresh().ships[0]
for(const system of systems.keys()){
 const [station,ship]=lanes.traffic({...carrier,system}),convoy=ship.name+' convoy'
 const call=(by,text)=>heard.set(by+'|'+text,[by,text])
 if(lanes.jumpRoute)for(const nav of [1,2])call(ship.name,'Transfer complete. Setting course for '+lanes.jumpRoute(system,nav)+'.')
 call(ship.name,'Transfer complete. '+convoy+' jumping out. Thank you, Concordia.')
 call(ship.name,'Cargo received at '+station.name+'. Thank you, Concordia.')
 call(station.name,convoy+' secured at '+station.name+'. Beginning transfer.')
 for(const [,callsign] of pilots)call(callsign,'Escort formed on '+ship.name+'. Bringing the convoy in to '+station.name+'.')
}
// Landing calls at every station and at the cruiser, from every flight lead.
for(const [i,{station}] of systems.entries())if(i&&station)for(const flight of [0,2,4]){
 const a={i:flight,visit:{stationName:station.name}},call=(type,bay)=>{const by=speaker(type,a);heard.set(by+'|'+phrase(type,a,bay),[by,phrase(type,a,bay)])}
 for(const [,callsign] of pilots){a.pilot={callsign};call('stationInbound')}
 for(let bay=1;bay<=10;bay++)call('stationCleared',bay)
 for(const type of ['stationParked','stationLaunch',...Object.keys(messages).filter(k=>k.startsWith('gettysburg'))])call(type)
 for(const [,callsign] of pilots)if(messages.gettysburgInbound){a.pilot={callsign};call('gettysburgInbound')}
}
// Not recorded yet: these appear as text only. Drop them from here once the
// voice kit has made them.
const unrecorded=/^(Jump drive charging\. \d+ percent|Combat damage|Transport lost)\./
const missing=[...heard.values()].filter(([who,text])=>!unrecorded.test(text)&&!lines.has(who+'|'+text)&&!compose(lines,who,text))
console.log(heard.size+' different messages, '+missing.length+' without a recording')
assert.deepEqual(missing,[])
