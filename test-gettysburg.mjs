import assert from 'node:assert/strict'
import {fresh,command,complement,restore,step,local} from './sim.js'
import {cruiserDeck,localCruiser,visitTime} from './station-flight.js'
import {destinationOf} from './missions.js'

for(const loadout of ['standard','strike','escort'])for(const team of [0,1,2]){
 const w=fresh(),s=w.ships[0],flight=complement(w,s.id).slice(team*2,team*2+2)
 const send=(type,value)=>command(w,s.id,{type,value})
 if(loadout!=='standard')assert(send('loadout',loadout))
 s.system=team
 assert(send('gettysburg',team))
 assert(!send('gettysburg'))
 assert(!send('caernarvon'))
 const events=[]
 let replay
 const distance=[0,0]
 for(let i=0;i<60*260&&s.routes.length;i++){
  step(w,e=>{
   assert(!e.type.startsWith('station'))
   if(e.type.startsWith('gettysburg'))events.push(e)
  })
  if(replay)step(replay)
  const v=s.routes[0]?.visit
  if(!v)continue
  const t=visitTime(v,w.tick),gb=localCruiser(s)
  const [a,b]=flight
  assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>9)
  if(t===0){
   assert.equal(destinationOf(s,a).name,'TCS GETTYSBURG')
   assert(send('heading',110))
  }
  if(t===12)assert(flight.every(f=>f.visit.gear===1))
  flight.forEach((f,j)=>{
   if(t<v.release+4*j)return
   const z=(f.x-v.x)*Math.sin(v.yaw)+(f.z-v.z)*Math.cos(v.yaw)
   assert(z>=distance[j]-1e-7)
   distance[j]=z
  })
  if(t>=17&&t<v.release-6){
   const {lane,center,scale,floor}=cruiserDeck
   for(const [j,f] of flight.entries()){
    const p=local(gb,j?-lane:lane,0,center*scale)
    assert(Math.hypot(f.x-p.x,f.z-p.z)<1e-6)
    assert(Math.abs(f.y-gb.y-floor*scale-f.visit.height)<1e-6)
    assert(Math.abs(Math.cos((f.h-gb.h)*Math.PI/180)+1)<1e-6)
    assert.equal(f.visit.power,0)
    assert.equal(f.sorties,0)
   }
  }
  if(t===23){
   if(team===1)assert(send('recallPair',team))
   replay=restore(JSON.stringify(w))
  }
 }
 assert.equal(s.routes.length,0)
 assert.equal(s.debrief.reason,team===1?'Recalled':'Complete')
 assert.deepEqual(events.map(e=>e.type.slice('gettysburg'.length)),['Outbound','Inbound','Cleared','Approach',
  'Touchdown','Touchdown','Parked','Launch','Go','Go',...(team===1?[]:['Clear'])])
 assert.equal(events[9].tick-events[8].tick,240)
 assert(flight.every(f=>f.mode==='bay'&&f.sorties===1&&!f.visit))
 assert.equal(JSON.stringify(w),JSON.stringify(replay))
}
const w=fresh(),s=w.ships[0]
assert(command(w,s.id,{type:'fleet',value:true}))
step(w)
assert(!localCruiser(s))
assert(!command(w,s.id,{type:'gettysburg'}))
// Wait for the supply run and issue a visit after the escort has formed.
for(let i=0;i<60*240&&!s.routes?.some(r=>r.phase==='escort');i++)step(w)
const escort=s.routes.find(r=>r.phase==='escort')
assert(escort&&localCruiser(s))
assert(command(w,s.id,{type:'gettysburg'}))
const guest=s.routes.find(r=>r.cruiser)
assert.notEqual(guest.team,escort.team)
assert(!command(w,s.id,{type:'station'}))
let replay
for(let i=0;i<60*300&&s.routes.length;i++){
 step(w)
 if(replay)step(replay)
 else if(guest.visit&&visitTime(guest.visit,w.tick)===20)replay=restore(JSON.stringify(w))
 assert(s.fleet.active)
}
assert.equal(guest.reason,'Complete')
assert.equal(escort.reason,'Complete')
assert.equal(s.fleet.completed,2)
assert.equal(s.fleet.ports[0].deliveries,1)
assert.deepEqual(w,replay)
for(const system of [0,1,2,3,4,5]){
 const world=fresh(),ship=world.ships[0]
 ship.system=system
 const send=(type,value)=>command(world,ship.id,{type,value})
 assert(send('navPatrol',0))
 assert.equal(send('station',1),system%2===0)
 if(system%2)continue
 const [mission,visit]=ship.routes
 for(let i=0;i<60*300&&ship.routes.length;i++){
  step(world)
  if(visit.visit&&visitTime(visit.visit,world.tick)===20){
   restore(JSON.stringify(world))
   assert(send('recallPair',1))
   assert.notEqual(mission.reason,'Recalled')
  }
 }
 assert.equal(visit.reason,'Recalled')
 assert.equal(mission.reason,'Complete')
 assert.equal(ship.routes.length,0)
}
console.log('Moving deck, all wings, parallel convoy and station visits, recall, replay and recovery passed')
