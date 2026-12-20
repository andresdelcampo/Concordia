import assert from 'node:assert/strict'
import {fresh,advance,command,restore,overheated} from './sim.js'
import {detectedTraffic} from './campaign.js'
import {traffic} from './traffic.js'

const copy=w=>restore(JSON.stringify(w))
const delegate=w=>assert(command(w,'cv',{type:'captain',value:'power',enabled:true}))
const priority=(w,value)=>assert(command(w,'cv',{type:'priority',value}))
const jump=(w,value)=>assert(command(w,'cv',{type:'jump',mode:'now',value}))
const w=fresh(),s=w.ships[0]
s.power=[6,3,1]
advance(w,75)
assert(overheated(s))
delegate(w)
advance(w,2)
assert.equal(s.reactor.priority,'Cooling')
advance(w,35)
assert(!overheated(s))
assert.deepEqual(s.power,[4,3,3])
priority(w,'Shields')
assert(!s.command.autoPower)
assert(!command(w,'cv',{type:'priority',value:'invalid'}))
const target=traffic(s)[1]
s.x=target.x+1800;s.z=target.z
assert(!detectedTraffic(s).some(a=>a.name===target.name))
s.power=[3,1,6]
assert(detectedTraffic(s).some(a=>a.name===target.name))

for(const mode of ['Shields','Weapons','Jump','Balanced','Cooling']){
 const world=fresh(),r=world.ships[0].reactor
 r.shields=r.weapons=r.jump=0
 priority(world,mode)
 advance(world,1)
 for(const [name,base] of [['Shields',1.95],['Weapons',4.8],['Jump',4]]){
  const expected=base*(mode===name?2:mode==='Balanced'?1:.5)
  assert(Math.abs(r[name.toLowerCase()]-expected)<1e-6)
 }
}
for(const auto of [false,true]){
 const world=fresh(),ship=world.ships[0],events=[]
 ship.power=[6,1,3]
 if(auto)delegate(world)
 else priority(world,'Cooling')
 jump(world,1)
 advance(world,4)
 jump(world,2)
 assert.equal(ship.jump.phase,'charge')
 assert(command(world,'cv',{type:'cancelJump'}))
 jump(world,2)
 const replay=copy(world)
 advance(world,19,1,e=>events.push(e.type))
 advance(replay,19)
 assert.deepEqual(world,replay)
 if(auto){
  assert.equal(events.filter(x=>x==='intercept').length,7)
  assert.equal(ship.reactor.priority,'Jump')
 }else assert(events.includes('breach'))
 advance(world,35)
 assert.equal(ship.system,2)
}
for(const deck of [1,3,6]){
 const world=fresh(),ship=world.ships[0]
 ship.power=[3,deck,7-deck]
 assert(command(world,'cv',{type:'refit',value:'cv/1'}))
 advance(world,18/deck-1)
 assert.equal(ship.ops.incident.stage,'Inspection')
 const replay=copy(world)
 advance(world,1);advance(replay,1)
 assert.deepEqual(world,replay)
 assert.match(ship.ops.incident.stage,/repair$/)
}
const old=fresh()
delete old.ships[0].reactor
assert.deepEqual(copy(old),fresh())
s.reactor.jump=101
assert.throws(()=>copy(w),/Invalid reactor/)
console.log('Reactor limits, reserves, detection, defence, Iqbal, repairs and replay passed')
