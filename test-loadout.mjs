import assert from 'node:assert/strict'
import {fresh,addCarrier,advance,command,complement,restore,step} from './sim.js'
import {loadouts} from './storage.js'
import {runway} from './deck.js'
import {names,pairOf} from './patrol.js'
import {types} from './campaign.js'

import {kps} from './campaign.js'
assert.equal(kps(48),100)
assert.equal(kps(112),233)
const copy=w=>restore(JSON.stringify(w))
const wing=w=>complement(w,'cv')
const order=(w,type,value)=>command(w,'cv',{type,value})
const ops=w=>w.ships.find(a=>a.id==='cv').ops
const tally=list=>[0,1,2,3,4,5].map(t=>list.filter(x=>x===t).length)
const expected={
 standard:{posts:[0,0,1,1,2,2],stands:[0,2,4,1,3,5],aboard:[4,3,3,0,1,1]},
 strike:{posts:[0,0,4,4,5,5],stands:[1,4,3,5,0,2],aboard:[4,1,1,0,3,3]},
 escort:{posts:[4,0,4,0,5,5],stands:[3,1,5,4,0,2],aboard:[4,1,1,0,3,3]}
}
// Conservative bounding boxes around each rendered pivot. Keep the larger
// bomber envelope so that a full-size replacement also has clearance.
const size=[[15.87,19.92,5.02],[23.4,22.76,5.59],[5.86,10.63,3.86],null,[36,36,8],[15.08,15.34,4.22]].map(v=>v?.map(n=>n*.27))

function inventory(w){
 const o=ops(w),plan=expected[o.loadout]
 const aboard=[...wing(w).map(a=>a.frame),...o.storage,o.move?.frame].filter(Boolean)
 assert.equal(aboard.length,12)
 const assigned=[...plan.aboard]
 for(const a of wing(w))if(a.stowed){
  assert.equal(a.type,4)
  assigned[o.hold.find(f=>f.id===a.stowed).type]--
  assigned[4]++
 }
 assert.deepEqual(tally(aboard.map(f=>f.type)),assigned)
 const all=[...aboard,...o.hold]
 assert.deepEqual(tally(all.map(f=>f.type)),[4,4,4,0,4,4])
 assert.equal(new Set(all.map(f=>f.id)).size,all.length)
 assert.equal(new Set(wing(w).map(a=>a.stand)).size,6)
 for(const a of wing(w))if(a.frame)assert(a.frame.type===a.type&&a.pilot.assignment===a.frame.id)
 // Every type on deck has a spare for engineering, except one already in use.
 if(!o.incident)for(const a of wing(w))assert(o.storage.some(f=>f?.type===a.type))
 return all
}
function configured(value){
 const w=fresh()
 assert(order(w,'loadout',value))
 return w
}

// Exact assignments, inventories and a runway for each member of every pair.
for(const [value,{posts,stands}] of Object.entries(expected)){
 const w=configured(value),craft=wing(w)
 assert.deepEqual(craft.map(a=>a.type),posts)
 assert.deepEqual(craft.map(a=>a.stand),stands)
 assert.deepEqual(loadouts[value],{types:posts,stands})
 for(const i of [0,2,4])assert.equal(runway(stands[i]),-runway(stands[i+1]))
 assert.equal(ops(w).orders.at(-1).owner,'cv/flight')
 inventory(w)
 assert.deepEqual(copy(w),w)
 for(const a of craft)console.log(value.padEnd(9),names[pairOf(a)].padEnd(6),a.i%2+1,
  types[a.type].padEnd(11),'type',a.type,'stand',a.stand,runway(a.stand)<0?'port':'starboard')
}

// Only a fully idle Concordia accepts the order. A rejection changes nothing.
function refused(w,value='strike',id='cv'){
 const before=JSON.stringify(w)
 assert.equal(command(w,id,{type:'loadout',value}),false)
 assert.equal(JSON.stringify(w),before)
}
for(const value of [null,'',0,'Strike','toString','__proto__',['strike']])refused(fresh(),value)
assert(!command(fresh(),'cv',{type:'loadout'}))
refused(fresh(),'strike','cv/1');refused(fresh(),'strike','missing')
{
 const w=fresh(),lead=wing(w)[0]
 order(w,'watch');refused(w);order(w,'recover')
 command(w,lead.id,{type:'patrol'});refused(w);advance(w,3)
 command(w,lead.id,{type:'recover'});assert(lead.deck.prep);refused(w)
 advance(w,5);assert(order(w,'loadout','escort'))
 command(w,lead.id,{type:'patrol'});advance(w,23);assert.equal(lead.mode,'patrol');refused(w)
 command(w,lead.id,{type:'recover'})
 const seen=new Set()
 while(lead.mode!=='bay'||lead.turnaround){step(w);if(!seen.has(lead.mode)){seen.add(lead.mode);if(lead.mode!=='bay'||lead.turnaround)refused(w)}}
 assert(seen.has('land')&&seen.has('return')&&seen.has('bay'))
 const tail=lead.frame.id
 assert(order(w,'refit',tail));refused(w)
 while(!ops(w).move)step(w)
 refused(w)
 while(ops(w).incident)step(w)
 assert(order(w,'loadout','strike'));inventory(w)
}

// Separation of fitted boxes in the carrier frame. Deck traffic passes above parked craft.
function box(a,s){
 const r=Math.PI/180,c=Math.cos(s.h*r),b=Math.sin(s.h*r),x=a.x-s.x,z=a.z-s.z,h=(a.h-s.h)*r
 const [wide,long,tall]=size[a.type],f=[Math.sin(h),-Math.cos(h)],g=[Math.cos(h),Math.sin(h)]
 return {p:[x*c+z*b,z*c-x*b],axes:[g,f],half:[wide/2,long/2],y:a.y,tall}
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]
function gap(a,b){
 const d=[b.p[0]-a.p[0],b.p[1]-a.p[1]]
 const reach=(o,n)=>o.half[0]*Math.abs(dot(o.axes[0],n))+o.half[1]*Math.abs(dot(o.axes[1],n))
 return Math.max(Math.abs(a.y-b.y)-(a.tall+b.tall)/2,...[...a.axes,...b.axes].map(n=>Math.abs(dot(d,n))-reach(a,n)-reach(b,n)))
}

// Launch, recall and service, replaying saves taken in every phase.
for(const value of Object.keys(expected)){
 const w=configured(value),s=w.ships[0],craft=wing(w),log=[],replays=new Map(),fuel=craft.map(()=>100)
 const before=craft.map(a=>a.frame.sorties)
 let clearance=Infinity
 order(w,'patrol')
 for(let i=0;i<60*124;i++){
  if(i===60*53.5){
   assert(craft.every(a=>a.mode==='patrol'))
   for(const r of [w,...replays.values()]){order(r,'recover');order(r,'heading',70)}
  }
  step(w,e=>log.push(e))
  for(const r of replays.values())step(r)
  for(const a of craft){
   const phase=a.mode==='bay'?a.turnaround?'service':a.deck.prep?'preflight':'ready':a.mode
   if(phase!=='ready'&&!replays.has(phase)&&(phase==='preflight'||a.mode==='bay'||a.u>1))replays.set(phase,copy(w))
   if(a.mode!=='bay')fuel[a.i]=Math.min(fuel[a.i],a.fuel)
   if(!['launch','land'].includes(a.mode))continue
   const one=box(a,s)
   if(one.p[1]<49)continue
   for(const b of craft)if(b.mode==='bay')clearance=Math.min(clearance,gap(one,box(b,s)))
   // The whole aircraft stays forward of the storage boundary.
   const reach=Math.abs(one.axes[0][1])*one.half[0]+Math.abs(one.axes[1][1])*one.half[1]
   assert(one.p[1]+reach<81.82)
  }
 }
 assert(clearance>0,'Deck clearance')
 assert.deepEqual([...replays.keys()].sort(),['land','launch','patrol','preflight','return','service'])
 for(const r of replays.values())assert.deepEqual(r,w)
 const when=(type,a)=>log.find(e=>e.type===type&&e.id===a.id).tick
 for(const i of [0,2,4])assert(Math.abs(when('departed',craft[i])-when('departed',craft[i+1]))<=60,'Paired launch')
 for(const a of craft){
  const chain=['departed','inbound','landing','engaged','secured','inspection','ready'].map(t=>when(t,a))
  assert(chain.every((t,i)=>!i||t>chain[i-1]))
  assert(fuel[a.i]<100&&a.fuel===100)
  assert.equal(a.frame.sorties,before[a.i]+1)
  assert.equal(a.frame.condition,100-[3,4,2,0,5,2][a.type])
  assert.equal(a.pilot.history.at(-1).airframe,a.frame.id)
  assert.equal(a.type,expected[value].posts[a.i])
 }
 for(const i of [0,2,4])assert.equal(runway(craft[i].stand),-runway(craft[i+1].stand))
 inventory(w)
 console.log(value,'launch, recall, service and six mid-phase saves passed. Closest deck clearance',clearance.toFixed(2))
}

// Engineering exchange for every post, saved on both hoist legs.
for(const value of Object.keys(expected))for(let i=0;i<6;i++){
 const w=configured(value),a=wing(w)[i],old=a.frame,replays=[]
 assert(order(w,'refit',old.id))
 const e=ops(w).incident
 assert.equal(e.component,['Coolant pump','Power bus','Turbine',null,'Turret drive','Thruster gimbal'][a.type])
 for(let k=0;k<60*45;k++){
  step(w);for(const r of replays)step(r)
  if(ops(w).move?.elapsed===300)replays.push(copy(w))
 }
 assert.equal(replays.length,2)
 for(const r of replays)assert.deepEqual(r,w)
 assert(!ops(w).incident&&a.frame!==old&&a.frame.type===old.type)
 assert.equal(old.history.at(-1).component,e.component)
 inventory(w)
}

// An emergency during a watch, then half an hour of automatic duty.
for(const value of Object.keys(expected)){
 const w=configured(value),craft=wing(w),log=[]
 order(w,'watch')
 advance(w,29.5)
 assert(order(w,'emergency'))
 const slot=ops(w).incident.slot,old=craft[slot].frame
 assert.equal(slot,0)
 let replay
 for(let k=0;k<60*130;k++){
  step(w,e=>log.push(e))
  if(replay)step(replay)
  else if(craft[slot].mode==='return')replay=copy(w)
 }
 assert.deepEqual(replay,w)
 const landings=log.filter(e=>e.type==='landing')
 assert.deepEqual(landings.slice(0,2).map(e=>e.id),['cv/1','cv/2'])
 assert(log.some(e=>e.type==='restored')&&craft[slot].frame!==old&&old.condition===100)
 for(let k=0;k<60*1800;k++){
  step(w)
  assert(craft.filter(a=>a.mode==='patrol').length>=2)
  if(k%997===0){inventory(w);copy(w)}
 }
 assert(craft.every(a=>a.sorties>=3))
 order(w,'recover')
 for(let k=0;k<60*240&&(ops(w).incident||craft.some(a=>a.mode!=='bay'||a.turnaround));k++)step(w)
 advance(w,10)
 // A strike that has just left the deck comes home first.
 for(let k=0;k<60*240&&(w.ships[0].strike||craft.some(a=>a.mode!=='bay'||a.turnaround||a.stowed));k++)step(w)
 assert(order(w,'loadout',value==='standard'?'strike':'standard'));inventory(w)
}

// Records survive every change of loadout, in memory and through saves.
{
 let w=fresh(),known=new Map()
 const worn=['cv/3','cv/5','cv/1']
 wing(w).forEach(a=>{a.frame.sorties=a.i+1;if(worn.includes(a.frame.id)){a.frame.condition=85;a.frame.history.push({tick:0,component:'Power bus',result:'Passed'})}})
 const crew=wing(w).map(a=>a.pilot.id)
 for(const value of ['strike','escort','standard','escort','strike','strike','standard']){
  assert(order(w,'loadout',value))
  const all=inventory(w)
  assert.equal(all.length,20)
  for(const f of all){
   const record=JSON.stringify([f.type,f.sorties,f.condition,f.history])
   if(known.has(f.id))assert.equal(record,known.get(f.id));else known.set(f.id,record)
  }
  assert.equal(known.size,20)
  assert.deepEqual(wing(w).map(a=>a.pilot.id),crew)
  assert.deepEqual(ops(w).storage.map(f=>!f),[0,0,1,0,0,1,0,0].map(Boolean))
  const saved=copy(w);assert.deepEqual(saved,w)
  advance(w,2);advance(saved,2);assert.deepEqual(saved,w)
  w=saved
 }
 assert.equal(JSON.parse(known.get('cv/3'))[3].length,1)
 // Repeating the current order leaves assignments alone.
 const same=JSON.stringify(w.ships.slice(1));assert(order(w,'loadout','standard'))
 assert.equal(JSON.stringify(w.ships.slice(1)),same)
}

// Version 6 saves from before loadouts, and older ones, resume as standard.
{
 const w=fresh();order(w,'watch');advance(w,50)
 const old=JSON.parse(JSON.stringify(w))
 for(const i of [1,3])old.ships[0].ops.storage[i]={...ops(old).hold.find(f=>f.id==='cv/reserve/'+(i+1)),location:'rack/'+i,status:'Ready'}
 delete old.ships[0].ops.loadout;delete old.ships[0].ops.hold
 const resumed=copy(old)
 assert.deepEqual(resumed,w)
 advance(resumed,60);advance(w,60);assert.deepEqual(resumed,w)
 const four=fresh();four.version=4;delete four.ships[0].ops
 assert.deepEqual(copy(four),fresh())
}
// Older paired racks may already have a Sabre on the lift. Preserve its
// reserved bays and exchange only the other Sabre and a spare Ferret.
{
 const w=fresh(),o=ops(w)
 assert(order(w,'refit',wing(w)[2].frame.id))
 while(!o.move?.inbound)step(w)
 const old=structuredClone(w),legacy=ops(old)
 for(const i of [1,3]){
  const j=legacy.hold.findIndex(f=>f.id==='cv/reserve/'+(i+1))
  const spare=legacy.storage[i]
  legacy.storage[i]={...legacy.hold[j],location:'rack/'+i,status:'Ready'}
  legacy.hold[j]={...spare,location:'hold',status:'Stored'}
 }
 const resumed=copy(old)
 assert.deepEqual(ops(resumed).move,o.move)
 assert.deepEqual(ops(resumed).incident,o.incident)
 advance(resumed,30)
 assert(!ops(resumed).incident)
 inventory(resumed)
}
// Damaged saves are refused.
for(const damage of [
 o=>{o.loadout='patrol'},o=>{o.loadout='standard'},o=>{o.loadout='constructor'},o=>{o.hold=[]},o=>{o.hold={}},
 o=>{o.hold.pop()},o=>{o.hold[0].id=o.storage.find(Boolean).id},o=>{o.hold[0].type=3},o=>{o.hold[0].location='rack/0'},
 o=>{o.storage.find(Boolean).type=1},o=>{delete o.hold}
]){
 const w=configured('strike')
 damage(ops(w))
 assert.throws(()=>copy(w))
}
{
 const w=configured('escort'),[a,b]=wing(w)
 ;[a.stand,b.stand]=[b.stand,a.stand]
 assert.throws(()=>copy(w))
}
// Carriers keep separate loadouts and airframes.
{
 const w=fresh();addCarrier(w,'second')
 assert(order(w,'loadout','strike'))
 assert(complement(w,'second').every(a=>[0,1,2].includes(a.type)))
 assert(command(w,'second',{type:'loadout',value:'escort'}))
 assert.deepEqual(copy(w),w)
}
console.log('Rejections, refits, emergencies, watches, record retention, migration and damaged saves passed')
