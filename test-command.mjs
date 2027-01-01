import assert from 'node:assert/strict'
import {fresh,advance,command,restore,complement} from './sim.js'
import {proposal,briefing,submit} from './advisor.js'
import {traffic} from './traffic.js'

const copy=w=>restore(JSON.stringify(w))
const send=(w,value,extra={})=>submit(w,'cv',JSON.stringify({type:'captain',value,...extra}))
const w=fresh(),s=w.ships[0],craft=complement(w,s.id)
const old=copy(w)
delete old.ships[0].command
for(const a of complement(old,'cv'))delete a.pilot.career
assert.deepEqual(copy(old),w)
assert.equal(Object.keys(JSON.parse(briefing(w,'cv')).staff).length,8)
for(const text of ['{}','null','{','{"type":"jump","value":2}','{"type":"captain","value":"prepare","jump":true}'])assert.equal(proposal(text),null)
assert(!send(w,'repair',{tail:'cv/88'}))
assert(!send(w,'escort'))
assert(send(w,'report')&&send(w,'delay'))
assert(send(w,'meet'))
advance(w,200)
assert(!s.command.meet)
assert(s.command.log.some(e=>e.text.includes('Rendezvous complete')))
assert(send(w,'power',{enabled:true}))
assert(send(w,'patrol'))
advance(w,46)
assert(send(w,'repair',{tail:'cv/1'}))
assert(send(w,'prepare'))
advance(w,2)
assert(s.command.staff.executive.pending)
const replay=copy(w)
advance(w,180);advance(replay,180)
assert.deepEqual(w,replay)
assert(!s.command.prepare&&!s.command.repair&&!s.ops.incident)
assert(s.ops.storage.some(a=>a?.id==='cv/1'&&a.condition===100))
const u=fresh(),carrier=u.ships[0]
for(const a of complement(u,'cv'))a.pilot.duty={missions:1,bonds:{},restUntil:9000,commendations:0}
assert(send(u,'campaign'))
// The first order follows ten seconds of introduction.
advance(u,11)
assert.equal(carrier.command.log.filter(e=>e.text.includes('needs rest')).length,2)
assert(command(u,'cv',{type:'recover'}))
advance(u,20)
assert(complement(u,'cv').some(a=>a.pilot.career.setbacks))
assert.deepEqual(copy(u),u)
const watch=fresh()
for(const a of complement(watch,'cv'))a.pilot.duty={missions:1,bonds:{},restUntil:9000,commendations:0}
assert(send(watch,'patrol'))
advance(watch,1)
assert(watch.ships[0].command.log.filter(e=>e.text.includes('needs rest')).length===2)
const f=fresh(),v=f.ships[0]
assert(command(f,'cv',{type:'fleet',value:true}))
v.fleet.ports[0]={identified:true,deliveries:1,surveyed:false}
advance(f,11)
assert.equal(v.command.distress.status,'waiting')
const relay=copy(f)
advance(relay,31)
assert.equal(relay.ships[0].routes[0].assignment,'survey')
advance(relay,80)
const ships=traffic(relay.ships[0])
assert(Math.abs(ships[5].x-ships[2].x)<1e-6)
assert(Math.abs(ships[5].z-ships[2].z)<1e-6)
assert.deepEqual(copy(relay),relay)
assert(send(f,'escort'))
advance(f,1)
assert.equal(v.routes[0].assignment,'supply')
assert.equal(traffic(v)[1].name,'Mistral')
assert(!send(f,'relay'))
console.log('Captain orders, migration, priority service, fatigue relief, diversion, replay and proposal validation passed')
