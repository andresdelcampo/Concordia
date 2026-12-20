import assert from 'node:assert/strict'
import {fresh,advance,command,restore,complement} from './sim.js'
const w=fresh(),s=w.ships[0],counts={}
command(w,'cv',{type:'fleet',value:true})
for(let minute=1;minute<=120;minute++){
 advance(w,60,1,e=>counts[e.type]=(counts[e.type]??0)+1)
 assert.deepEqual(restore(JSON.stringify(w)),w)
}
const pilots=[...complement(w,'cv').map(a=>a.pilot),...s.ops.pool]
console.log({ticks:w.tick,completed:s.fleet.completed,ports:s.fleet.ports.map(p=>p.deliveries),counts,missions:pilots.map(p=>p.duty?.missions)})
assert.equal(w.tick,432000)
assert(s.fleet.ports.every(p=>p.deliveries>=2))
assert(pilots.every(p=>p.duty?.missions))
assert(s.command.log.length<=96)
