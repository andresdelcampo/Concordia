import assert from 'node:assert/strict'
import {advance,command,complement,fresh,restore,step} from './sim.js'
import {systems,surveys} from './systems.js'
import {scanRadius} from './missions.js'
import {callRange} from './flight.js'

function scenario(system=0){
 const w=fresh(),s=w.ships[0],wing=complement(w,s.id)
 s.system=system
 const send=(type,value,mode)=>command(w,s.id,{type,value,mode})
 assert(send('navPatrol'))
 assert(!send('watch'))
 assert(!send('navPatrol'))
 assert(!command(w,wing[0].id,{type:'recover'}))
 return {w,s,wing,send}
}
let hurt=0
for(const [i,system] of systems.entries()){
 const {w,s,wing,send}=scenario(i)
 // Keep enough fuel to recover after two fights on the longest route.
 send('speed',i===0?0:i===4?20:32)
 const visits=[],events=[]
 let replay
 for(let t=0;t<60*480&&s.routes.length;t++){
  if(t===60*40)send('heading',132)
  step(w,e=>{
   events.push(e.type)
   // Returning from the last nav point, the pilot asks for clearance only
   // once the carrier is close.
   if(e.type==='inbound'){
    const a=wing.find(a=>a.id===e.id)
    assert(Math.hypot(a.x-s.x,a.z-s.z)<=callRange+5,'clearance asked from afar')
   }
   if(e.type==='navClear'){
    visits.push(e.relay)
    const [x,z]=system.nav[e.relay]
    for(const a of wing.slice(0,2))assert(Math.hypot(a.x-x,a.z-z)<=scanRadius)
   }
  })
  if(replay)step(replay)
  else if(s.routes[0]?.leg===1&&s.routes[0].scan>10)replay=restore(JSON.stringify(w))
 }
 // A fight may cripple a fighter, and then the pair turns back early. It must
 // never be fuel, and most patrols still finish the route.
 const beaten=s.debrief?.reason==='Combat damage'
 if(beaten)assert(++hurt<=2&&visits.length>=(i===6?0:1),system.name)
 assert.deepEqual(visits,beaten?[0,1,2].slice(0,visits.length):[0,1,2])
 assert(events.includes('navAmbush')&&(beaten||events.includes('missionClear')))
 // Prince Thrakhath may well send them home with nothing to show for it.
 assert(s.debrief.kills>0||i===6)
 if(i===0)assert.equal(s.debrief.kills+s.debrief.withdrawn,6)
 assert.deepEqual(surveys(w,s).map(v=>v===1).slice(0,visits.length),visits.map(()=>true))
 assert(beaten||s.debrief?.reason==='Complete',system.name+': '+s.debrief?.reason)
 assert.equal(events.filter(e=>e==='secured').length,2)
 assert.equal(events.at(-1),'debrief')
 assert(beaten||replay);if(replay)assert.deepEqual(w,replay)
 // Unless another flight has just gone up to meet a raid.
 assert(wing.every(a=>a.mode==='bay'||a.i>>1===s.interceptors))
 advance(w,13)
 assert(wing.slice(0,2).every(a=>(beaten||a.pilot.available)&&a.sorties===1&&a.pilot.sorties===1&&a.frame.sorties===1))
 if(s.interceptors==null){
  assert(send('watch'))
  assert(!send('navPatrol'))
 }
}
for(const [seconds,reason] of [[3,'Recalled'],[9,'Recalled'],[38,'Emergency'],[42,'Fuel reserve'],[55,'Left behind']]){
 const {w,s,wing,send}=scenario()
 advance(w,seconds)
 if(reason==='Recalled')assert(send('recallPair',0))
 if(reason==='Emergency')assert(send('emergency'))
 if(reason==='Fuel reserve')wing[1].fuel=9
 if(reason==='Left behind')assert(send('jump',1,'now'))
 advance(w,170)
 assert.equal(s.debrief.reason,reason)
 assert(s.debrief.leg<3)
 assert(wing.slice(0,2).every(a=>a.mode===(reason==='Left behind'?'away':'bay')))
 restore(JSON.stringify(w))
}
{
 const {w,s,wing,send}=scenario()
 for(let i=0;i<270&&s.routes[0].phase!=='return';i++)advance(w,1)
 assert.equal(s.routes[0].phase,'return')
 assert(send('navPatrol'))
 assert.equal(s.routes[1].team,1)
 const replay=restore(JSON.stringify(w))
 advance(w,400)
 advance(replay,400)
 assert(beaten||replay);if(replay)assert.deepEqual(w,replay)
 assert.equal(s.debrief.reason,'Complete')
 assert.equal(s.routes.length,0)
 assert(wing.slice(0,4).every(a=>a.sorties===1))
}
{
 const {w,s}=scenario()
 s.routes[0].leg=8
 assert.throws(()=>restore(JSON.stringify(w)),/nav patrol/)
}
console.log('Six nav routes, moving recovery, replay, recall, emergency, fuel, jumps and overlapping sorties passed')
