import assert from 'node:assert/strict'
import {fresh,advance,command,restore,complement} from './sim.js'
import {traffic,convoyStage,berth,planJumpNav,waypoints,jumpRoute,jumpTime} from './traffic.js'
import {screenGroup} from './campaign.js'
import {systems} from './systems.js'
import {outbound} from './missions.js'
import {fleetActive} from './fleet-orders.js'

const send=(w,type,value)=>command(w,'cv',{type,value})
const copy=w=>restore(JSON.stringify(w))
const w=fresh(),s=w.ships[0],craft=complement(w,s.id)
// Successive assignments use different destinations and physical jump gates.
for(const [system,{nav,hostile}] of systems.entries()){
 if(hostile)continue
 const ship={...s,system,fleet:{ports:systems.map(()=>({convoy:0,deliveries:0}))}}
 const port=ship.fleet.ports[system],routes=new Set()
 for(port.deliveries=0;port.deliveries<2;port.deliveries++){
  const jumpNav=port.jumpNav=planJumpNav(ship)
  routes.add(jumpRoute(system,jumpNav))
  assert.deepEqual(waypoints(ship,{task:'supply',jumpNav})[2],nav[jumpNav])
  const c=convoyStage(ship)
  ship.sectorTick=Math.floor((c.leave-1)*60)
  const [a,b]=traffic(ship).slice(1,3).map(t=>t.jump.gate)
  assert.ok(Math.hypot((a.x+b.x)/2-nav[jumpNav][0],(a.z+b.z)/2-nav[jumpNav][1])<.001)
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>200)
 }
 assert.equal(routes.size,2)
}
const original=traffic(s)
const present=ship=>traffic(ship).filter(a=>!a.gone)
const codes=()=>screenGroup(s).map(a=>a.code)
assert.deepEqual(systems.map((_,system)=>present({...s,system}).find(a=>a.kind==='station')?.name),
 ['Caernarvon Station',undefined,'Olympus Station',undefined,'Pembroke Station',undefined,undefined])
assert.equal(present(s).length,4)
assert.equal(original[3].kind,'contact')
assert.equal(send(w,'fleet',true),true)
assert.equal(send(w,'fleet',true),false)
advance(w,1)
assert.ok(screenGroup(s).find(a=>a.code==='GB').jump)
const departing=copy(w)
advance(w,19);advance(departing,19)
assert.deepEqual(departing,w)
assert.deepEqual(codes(),['WT'])
assert.equal(s.routes[0].task,'identify')
assert.notEqual(traffic(s)[1].x,original[1].x)
const manual=copy(w)
assert.ok(send(manual,'wingOrder','Return to base'))
assert.ok(!fleetActive(manual.ships[0]))
advance(manual,160)
assert.equal(manual.ships[0].fleet.completed,0)
assert.equal(manual.ships[0].fleet.ports[0].identified,false)
assert.ok(send(manual,'fleet',true))
assert.ok(send(manual,'heading',115))
assert.ok(!fleetActive(manual.ships[0]))
const emergency=copy(w)
emergency.ships[0].ops.quiet=1
advance(emergency,180)
assert.ok(emergency.ships[0].fleet.log.some(e=>e.message.includes('Emergency')))
assert.ok(fleetActive(emergency.ships[0]))
for(let t=0;t<400&&!s.fleet.ports[0].convoy;t++)advance(w,1)
assert.ok(s.fleet.ports[0].convoy)
assert.equal(s.fleet.completed,1)
assert.deepEqual(codes(),['GB','WT','HC'])
assert.equal(traffic(s)[3].kind,'courier')
assert.ok(craft.some(a=>a.pilot.duty?.missions))
const replay=copy(w),escort=outbound(s)
assert.equal(escort.phase,'escort')
// Recall during rendezvous removes the defensive screen. Replay the same
// attack with the pair on station, then force a hull loss during combat.
{
 const unprotected=copy(w),u=unprotected.ships[0],events=[]
 assert(send(unprotected,'recallPair',escort.team))
 advance(unprotected,38,1,e=>events.push(e.type))
 assert(events.includes('convoyAttack')&&events.includes('transportLost'))
 assert(traffic(u).slice(1,3).some(a=>a.gone&&!a.armor))
 assert.equal(u.fleet.ports[0].deliveries,0)
 const guarded=copy(w),g=guarded.ships[0]
 advance(guarded,10)
 assert(outbound(g).fighting&&g.skirmish.escort)
 const saved=copy(guarded),loss=copy(guarded)
 advance(saved,30);advance(guarded,30)
 assert.deepEqual(saved,guarded)
 assert(outbound(g).kills>0&&g.fleet.ports[0].hulls.every(h=>h.armor>0))
 const failed=loss.ships[0]
 for(const h of failed.fleet.ports[0].hulls){h.armor=1;h.shield=0}
 for(const a of complement(loss,'cv').filter(a=>a.battle))a.battle.cool=loss.tick+1800
 advance(loss,28)
 assert.equal((failed.routes[0]??failed.debrief).reason,'Transport lost')
 assert.equal(failed.fleet.ports[0].deliveries,0)
 assert(failed.fleet.ports[0].lost)
}
// The flight rides with the convoy, lead on the freighter and wingman on the tender.
let elapsed=0,escortEnd=-10
for(;elapsed+5<convoyStage(s).transit;){
 advance(w,5);elapsed+=5
 const [,ship,tender]=traffic(s),[lead,mate]=[craft[escort.team*2],craft[escort.team*2+1]]
 if(escort.fighting)escortEnd=elapsed
 if(elapsed>=10)for(const [a,b] of [[lead,ship],[mate,tender]])assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<(elapsed-escortEnd<=7?550:200))
}
const wait=n=>{advance(w,n);elapsed+=n}
wait(Math.ceil(convoyStage(s).transit)-elapsed+1)
const [terminal,ship,tender]=traffic(s)
assert.equal(convoyStage(s).stage,'docked')
for(const a of [ship,tender])assert.equal(Math.round(Math.hypot(a.x-terminal.x,a.z-terminal.z)),berth)
assert.equal(escort.leg,2)
const departureReplay=copy(w),dockedAt=elapsed
while(convoyStage(s).age<convoyStage(s).leave-2){
 assert.equal(outbound(s),escort)
 for(const j of [0,1]){
  const a=craft[escort.team*2+j],b=traffic(s)[1+j]
  // Fighters circle at minimum speed while the transports are stationary, and
  // may still be on their way back from a fight.
  const limit=convoyStage(s).age<convoyStage(s).docked+15?310:200
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<limit)
 }
 wait(1)
}
assert.equal(escort.jumpNav,1)
assert.equal(s.fleet.ports[0].jumpNav,escort.jumpNav)
const [gx,gz]=systems[0].nav[escort.jumpNav]
for(const a of traffic(s).slice(1,3))assert.ok(Math.abs(Math.hypot(a.jump.gate.x-gx,a.jump.gate.z-gz)-110)<.01)
wait(3)
assert.equal(escort.reason,'Complete')
advance(departureReplay,elapsed-dockedAt)
assert.deepEqual(departureReplay,w)
assert.ok(traffic(s)[1].gone&&traffic(s)[2].gone)
assert.ok(s.fleet.log.some(e=>e.message.includes('jumped out')))
// The transports' jump call airs while they are still in sight, before the surge.
{
 const c=convoyStage(s),call=s.command.log.find(e=>e.text.includes('jumping out'))
 assert.ok(call&&call.air!=null)
 assert.ok(call.air/60-c.start<c.leave-jumpTime-4,'jump call airs too late')
}
// With the supplies in, the cruiser that followed Concordia is next.
while(!s.war.visit.served||!outbound(s))wait(1)
assert.equal(outbound(s).title,'Fralthra strike')
while(s.system===0&&elapsed<900)wait(1)
assert.ok(s.fleet.log.some(e=>e.message.startsWith('Fralthra strike complete')))
advance(replay,elapsed)
assert.deepEqual(w,replay)
assert.equal(s.fleet.ports[0].deliveries,1)
assert.equal(s.system,1)
assert.deepEqual(codes(),['WT'])
assert.ok(!present(s).some(a=>a.kind==='station'))
// Niven's relief cruiser arrives for the transfer, then jumps out.
const niven=copy(w).ships[0]
niven.fleet.ports[1].convoy=niven.sectorTick
const stage=convoyStage(niven)
assert.equal(traffic(niven)[4].jump.arriving,true)
assert.equal(traffic(niven)[4].jump.size,240/435)
niven.sectorTick+=Math.ceil(stage.transit*60)
const [point,freighter]=traffic(niven),receiver=traffic(niven)[4]
assert.equal(receiver.name,'TCS Vigilant')
assert.equal(receiver.kind,'relief cruiser')
assert.ok(!receiver.gone&&point.gone)
assert.equal(Math.round(Math.hypot(freighter.x-receiver.x,freighter.z-receiver.z)),berth)
niven.sectorTick=Math.ceil((stage.start+stage.leave+4)*60)
assert.equal(traffic(niven)[4].jump.arriving,false)
niven.sectorTick+=240
assert.ok(traffic(niven)[4].gone)
const invalid=copy(w)
invalid.ships[0].fleet.ports[0].convoy=-1
assert.throws(()=>copy(invalid),/Invalid fleet/)
// Calls for help come first, so the last port can take two and a half hours.
for(let i=0;i<75&&!s.fleet.ports.slice(0,6).every(p=>p.identified&&p.deliveries);i++)advance(w,120)
assert.ok(s.fleet.ports.slice(0,6).every(p=>p.identified&&p.deliveries>=1))
// Interceptor recovery can hold a fleet jump. Allow one survey and a
// maintenance retry to finish after the six ports have received supplies.
const surveyReported=()=>s.fleet.log.some(e=>e.message.includes('Sector survey'))
for(let i=0;i<1800&&!surveyReported();i++)advance(w,1)
assert.ok(s.fleet.log.length<=60)
assert.ok(surveyReported())
assert.ok([...craft.map(a=>a.pilot),...s.ops.pool].some(p=>p.duty?.commendations))
assert.deepEqual(copy(w),w)
console.log('Fleet relief, handover, emergency retry, convoy arrival, replay and six-system careers passed')
