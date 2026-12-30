import assert from 'node:assert/strict'
import {fresh,advance,command,complement,restore,step} from './sim.js'
import {stand} from './flight.js'
import {position,rackPose} from './storage.js'

const copy=w=>restore(JSON.stringify(w))
const wing=w=>complement(w,'cv')
const order=(w,type,value)=>command(w,'cv',{type,value})
function inventory(w){
 const {storage,move,pool}=w.ships.find(a=>a.id==='cv').ops
 const frames=[...storage,move?.frame,...wing(w).map(a=>a.frame)].filter(Boolean)
 assert.equal(frames.length,12)
 assert.equal(new Set(frames.map(f=>f.id)).size,12)
 assert.equal(new Set([...pool,...wing(w).map(a=>a.pilot)].map(p=>p.id)).size,8)
 assert.equal(new Set(wing(w).map(a=>a.stand)).size,6)
}
// Exercise all fitted cradles and both tiers, including a lower-tier Sabre.
const bays=new Set()
for(let i=0;i<6;i++){
 const w=fresh(),s=w.ships[0],a=wing(w)[i],old=a.frame,p=a.pilot
 w.ships.reverse()
 if(i===1){
  s.ops.storage.find(f=>f?.type===a.type).condition=87
 }
 if(i===3||i===5){
  // Exercise the same active type on the opposite tier.
  const racks=s.ops.storage,j=racks.findIndex(f=>f?.type===a.type),k=i===3?1:3
  const spare=racks[j]
  racks[j]=racks[k];racks[k]=spare
  racks[j].location='rack/'+j;spare.location='rack/'+k
 }
 assert(order(w,'refit',old.id))
 assert.equal(s.ops.orders.at(-1).owner,'cv/engineering')
 assert(!order(w,'refit',old.id)&&!order(w,'patrol'))
 const e=s.ops.incident,spare=s.ops.storage[e.source]
 bays.add(e.source)
 assert.equal(spare.condition,100)
 let before,replay,other
 for(let k=0;k<45*60;k++){
  step(w)
  if(replay)step(replay)
  if(other)step(other)
  const m=s.ops.move
  if(!m)continue
  inventory(w)
  assert(wing(w).every(f=>!['launch','land'].includes(f.mode)))
  assert(!a.frame&&!a.pilot.assignment)
  const pad=stand(m.stand),pos=position(m,pad)
  if(m.elapsed<=1){
   before=m.inbound?rackPose(m.rack,m.frame):pad
   if(m.inbound)other=copy(w)
   else replay=copy(w)
  }
  const [x,y,z,yaw]=pos,dx=x-before[0],dz=z-before[2]
  assert(Math.hypot(dx,y-before[1],dz)<.32)
  assert.equal(yaw,0,'Towed aircraft must stay bow-facing throughout both legs')
  if(z>81.8)assert(Math.abs(x-(1.5-m.rack%4)*9.31)<1e-6)
  for(const b of wing(w))if(b.frame){
   const [u,v,r]=stand(b.stand)
   if(Math.abs(y-v)<2)assert(Math.hypot(u-x,r-z)>[3.11,4.4,2.01][a.type]+[3.11,4.4,2.01][b.type])
  }
  before=pos
 }
 assert.deepEqual(replay,w);assert.deepEqual(other,w)
 assert.equal(a.frame,spare);assert.equal(a.pilot.assignment,spare.id)
 assert(s.ops.pool.includes(p)&&p.available)
 assert.equal(old.history.at(-1).result,'Passed')
 assert.equal(s.ops.storage[e.destination],old)
 assert(!s.ops.incident&&a.pilot.available)
 assert(order(w,'patrol'));advance(w,52);assert.equal(a.mode,'patrol')
 order(w,'recover');advance(w,100)
 assert.equal(spare.sorties,1);assert.equal(a.pilot.history.at(-1).airframe,spare.id)
 inventory(w)
}
assert.equal(bays.size,6)
// Assign a different model and fitted stand to a flight without changing its pair.
const rearranged=fresh(),[one,,two]=wing(rearranged)
for(const key of ['frame','stand','type','pilot']){
 const temp=one[key];one[key]=two[key];two[key]=temp
}
step(rearranged)
assert.deepEqual(copy(rearranged),rearranged)
assert.equal(one.type,1)
assert(order(rearranged,'watch'))
advance(rearranged,35)
assert.equal(one.mode,'patrol')
assert.equal(one.frame.id,'cv/3')

// Block an already-prepared relief flight while the hoist owns the deck.
const blocked=fresh(),carrier=blocked.ships[0]
assert(order(blocked,'refit','cv/3'))
advance(blocked,12)
assert(carrier.ops.move)
assert(order(blocked,'watch'))
advance(blocked,15)
assert(wing(blocked).every(a=>a.mode==='bay'))
assert.equal(wing(blocked)[0].deck.prep,582)
const invalid=copy(blocked)
invalid.ships[0].ops.move.rack=0
assert.throws(()=>copy(invalid))
advance(blocked,45)
assert.equal(carrier.watch.active,0)

const legacy=fresh()
order(legacy,'watch');advance(legacy,29.5);order(legacy,'emergency');advance(legacy,15)
legacy.version=5
const ops=legacy.ships[0].ops
delete ops.move;delete ops.pool
for(const key of ['component','destination','source'])delete ops.incident[key]
ops.storage=ops.storage.map(f=>f&&({id:f.id,type:f.type,travel:f.travel}))
for(const a of wing(legacy)){
 delete a.frame;delete a.type;delete a.stand
 const {id,sorties,available}=a.pilot
 a.pilot={id,sorties,available}
}
const resumed=copy(legacy)
assert.equal(resumed.version,6)
advance(resumed,170)
inventory(resumed)
assert(wing(resumed)[0].frame.id.includes('reserve'))
const damaged=copy(resumed)
damaged.ships[0].ops.storage.find(Boolean).id=wing(damaged)[1].frame.id
assert.throws(()=>copy(damaged))
const auto=fresh()
wing(auto)[2].frame.condition=74
order(auto,'watch');advance(auto,50)
assert(wing(auto)[2].frame.id.includes('reserve'))
// Continuous coverage and inventory circulation across an hour of automatic duty.
const watch=fresh(),flights=wing(watch),racks=new Set(),tails=new Set()
order(watch,'watch')
let established=false
function event(e){
 if(e.type==='onStation')established=true
 if(e.type==='departed')tails.add(e.airframe)
}
for(let i=0;i<3600*60;i++){
 step(watch,event)
 const move=watch.ships[0].ops.move
 if(move)racks.add(move.rack)
 if(established)assert(flights.filter(a=>a.mode==='patrol').length>=2)
 if(i%1301===0)copy(watch)
}
// Ten rotating watch aircraft plus a pair of Broadswords from the hold.
assert.equal(tails.size,12)
assert.equal([...tails].filter(id=>watch.ships[0].ops.hold.some(f=>f.id===id&&f.type===4)).length,2)
assert.deepEqual(racks,new Set([0,2,4,5,6,7]))
assert.deepEqual([1,3].map(i=>watch.ships[0].ops.storage[i].type),[4,5])
console.log('Airframe exchange, crew duty, lift paths, service, v5 emergency migration and replay passed')
