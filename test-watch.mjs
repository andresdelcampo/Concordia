import assert from 'node:assert/strict'
import {fresh,advance,command,complement,restore,step} from './sim.js'
import {direct} from './director.js'
import {launchEnd,railRelease} from './deck.js'
import {stand,tugTurn} from './flight.js'
import {PerspectiveCamera,Group,Vector3} from 'three'

const w=fresh(),s=w.ships[0],craft=complement(w,s.id)
const issue=(type,value)=>command(w,s.id,{type,value})
assert.equal(new Set(s.ops.officers.map(o=>o.id)).size,6)
assert(!issue('emergency'))
assert(issue('heading',15)&&issue('speed',20))
advance(w,30)
assert(s.ops.orders.every(o=>o.status==='complete'&&o.owner==='cv/helm'))
assert(issue('navigate',0))
step(w)
assert.match(s.ops.officers[1].task,/Nav 1/)
assert(issue('heading',0))
assert(issue('watch'))
advance(w,21.7+launchEnd)
assert(issue('emergency'))
assert(!issue('emergency'))
const damaged=craft[s.ops.incident.slot],escort=craft[damaged.i^1]
assert(!issue('patrol'))
assert.equal(s.ops.storage.filter(Boolean).length,6)
assert.equal(restore(JSON.stringify(w)).ships[0].ops.storage.length,8)
let replay,repairCopy,rejoined=false,flown=0
const log=[]
for(let i=0;i<60*130;i++){
 step(w,event=>log.push(event))
 if(replay)step(replay)
 if(repairCopy)step(repairCopy)
 if(damaged.mode==='patrol'){
  // The pair may be split by a fight when the damage is called in. The
  // wingman rejoins within fifteen seconds and then stays alongside.
  const gap=Math.hypot(damaged.x-escort.x,damaged.y-escort.y,damaged.z-escort.z)
  rejoined||=gap<65
  assert(rejoined?gap<65:++flown<900)
 }
 if(damaged.mode==='return'){
  assert.equal(s.ops.storage.filter(a=>a?.travel===480).length,1)
  assert.equal(s.ops.storage.find(a=>a?.travel).type,damaged.type)
  assert.equal(escort.mode,'return')
  assert(craft.filter(a=>a.mode==='patrol').length>=2)
  replay??=restore(JSON.stringify(w))
 }
 if(damaged.fault==='repair'){
  assert(!damaged.pilot.available)
  assert.equal(damaged.mode,'bay')
  assert.equal(damaged.turnaround,540)
  assert.equal(s.ops.officers[4].task,'Regulator repair')
  repairCopy??=restore(JSON.stringify(w))
 }
}
assert(s.ops.storage.every(a=>!a||!a.travel))
assert.deepEqual(replay,w)
assert.deepEqual(repairCopy,w)
assert.equal(log.find(e=>e.type==='landing').id,damaged.id)
assert.equal(log.find(e=>e.type==='landing'&&e.id!==damaged.id).id,escort.id)
const chain=['mayday','priority','reception','escort','landing','secured','diagnosis','repair','tested','ready','restored']
let last=0
for(const type of chain){
 const event=log.find(e=>e.type===type&&e.id===damaged.id)
 assert(event?.tick>last,type)
 last=event.tick
}
assert(!damaged.fault&&s.ops.incident===null&&s.watch.rotations>=2)
// A low-powered deck needs a longer interval between launches.
for(const power of [[6,1,3],[2,6,2]]){
 const run=fresh(),carrier=run.ships[0],flights=complement(run,'cv')
 carrier.power=power
 command(run,'cv',{type:'watch'})
 advance(run,32)
 assert(command(run,'cv',{type:'emergency'}))
 command(run,'cv',{type:'heading',value:180})
 // Allow for the longer launch of both the relief and the next rotation,
 // and the ALS countdown before each landing.
 for(let i=0;i<60*(105+2*(launchEnd-5));i++){
  step(run)
  assert(flights.filter(a=>a.mode==='patrol').length>=2)
 }
 assert.equal(carrier.ops.incident,null)
}
// Verify longitudinal travel in the rotating deck frame on all six paths.
const transfer=fresh(),hull=transfer.ships[0],planes=complement(transfer,'cv')
const tracks=new Set(),radians=Math.PI/180
const lean={launch:[0,0],land:[0,0]}
function deckPosition(a){
 const c=Math.cos(hull.h*radians),b=Math.sin(hull.h*radians)
 return [(a.x-hull.x)*c+(a.z-hull.z)*b,(a.z-hull.z)*c-(a.x-hull.x)*b]
}
command(transfer,'cv',{type:'patrol'})
for(let i=0;i<60*110;i++){
 if(i===60*37.5){
  command(transfer,'cv',{type:'recover'})
  command(transfer,'cv',{type:'heading',value:125})
 }
 const before=planes.map(deckPosition)
 step(transfer)
 for(const a of planes){
  if(a.mode!=='launch'&&a.mode!=='land')continue
  const [x,z]=deckPosition(a),[u,v]=before[a.i]
  if(z<49||v<49)continue
  const dist=Math.hypot(x-u,z-v),heading=(a.h-hull.h)*radians
  assert(z+[3.11,4.4,2.01][a.type]<81.82,'Storage clearance')
  if(a.mode==='launch'&&a.u<railRelease){
   assert.equal(a.y,stand(a.stand,a.type)[1])
   assert.equal(a.bank,0)
  }
  if(dist<1e-6)continue
  const forward=(x-u)*Math.sin(heading)-(z-v)*Math.cos(heading)
  lean[a.mode]=[Math.max(lean[a.mode][0],Math.abs(a.pitch)),Math.max(lean[a.mode][1],Math.abs(a.bank))]
  // A landing leaves the rail in a slow slide and turns about as it settles.
  if(a.mode==='land'&&a.u>4.1)assert(dist*60<17,'Slow set-down '+a.id+' '+a.u)
  else if(a.mode==='launch'&&a.stand%3===1&&a.u<=tugTurn(a.stand)+1/60)assert(forward/dist<-.999,'Tractor pushback')
  else assert(forward/dist>.999,'Nose-first deck motion '+a.id+' '+a.mode+' '+a.u)
  tracks.add(a.id+a.mode)
 }
}
assert.equal(tracks.size,12)
assert.equal(lean.launch[1],0)
const [pitch,bank]=lean.land
assert(pitch>6&&pitch<16&&bank>15&&bank<32,'Deck attitude '+[pitch,bank])
const old=fresh()
old.version=4
delete old.ships[0].ops
assert.deepEqual(restore(JSON.stringify(old)),fresh())

const sim=fresh()
command(sim,'cv',{type:'watch'})
const control=restore(JSON.stringify(sim)),events=[]
const cv=sim.ships[0],wing=complement(sim,'cv'),models=wing.map(()=>new Group())
const camera=new PerspectiveCamera(50,16/9)
const disembarking=new Set()
for(let t=0;t<600;t++){
 advance(sim,1,1,e=>events.push(e))
 wing.forEach((f,i)=>models[i].position.copy(f))
 const cut=direct(cv,wing,models,()=>sim.tick/60,camera,(...p)=>new Vector3(...p))
 // Both pilots should be visible on the steps, even with the wingman landing.
 for(const a of wing.slice(0,2)){
  if(disembarking.has(a.i))continue
  const elapsed=12-a.turnaround/60
  // A pair lands side by side, so the camera may still be on the other pilot.
  if(elapsed>=3&&elapsed<4&&!cut.combat){
   assert([a.i,a.i^1].includes(cut.focus))
   assert.equal(cut.deck,true)
   if(!disembarking.size)assert(['land','bay'].includes(wing[a.i^1].mode))
  }
  // Cut away from the deck once the last pilot of the pair is down.
  const mate=wing[a.i^1],behind=mate.turnaround>a.turnaround&&12-mate.turnaround/60<7
  if(elapsed>=7&&elapsed<8&&!behind){
   assert(!cut.deck)
   disembarking.add(a.i)
  }
  if(elapsed>=5.8&&elapsed<6.8&&behind)disembarking.add(a.i)
 }
}
assert.equal(disembarking.size,2)
advance(control,600)
assert.deepEqual(sim,control)
assert.equal(events.filter(e=>e.type==='mayday').length,1)
assert.equal(events.filter(e=>e.type==='restored').length,1)
assert(cv.watch.rotations>=8) // each recovery now waits out the ALS countdown
const next=restore(JSON.stringify(sim)),follow=[],resumed=[]
advance(sim,900,1,event=>follow.push(event))
advance(next,900,1,event=>resumed.push(event))
assert.deepEqual(follow,resumed)
assert.deepEqual(next,sim)
const firstReturn=events.find(e=>e.type==='restored')
const repeat=follow.find(e=>e.type==='mayday')
assert(repeat.tick-firstReturn.tick>=480*60)
assert(repeat.tick-firstReturn.tick<=781*60)
assert(follow.some(e=>e.type==='restored'))
console.log('Departments, emergency priority, escort, relief, repair lock, replay, migration and Director independence passed')
