import assert from 'node:assert/strict'
import {warband,raiders,detectedRaiders,warbands,kilrathi,arrives,stays,cycle} from './warband.js'
import {traffic,jumpTime} from './traffic.js'
import {systems} from './systems.js'
import {fresh} from './sim.js'

const at=(system,seconds)=>({model:1,system,sectorTick:Math.round(seconds*60)})
const seen=new Set()
for(const system of systems.keys())for(let n=0;n<4;n++){
 const start=arrives+n*cycle
 assert.equal(raiders(at(system,start-1)).length,0)
 assert.equal(raiders(at(system,start+stays+1)).length,0)
 let last
 for(let t=0;t<stays;t+=.25){
  const s=at(system,start+t),ships=warband(s)
  assert.equal(ships.length,5)
  assert.ok(ships.every(a=>[a.x,a.y,a.z,a.h,a.pitch,a.bank,a.vx,a.vy,a.vz].every(Number.isFinite)))
  assert.ok(ships.slice(1).every(a=>!!a.gone===!!ships[0].gone))
  assert.equal(new Set(ships.map(a=>a.name)).size,5)
  if(ships[0].gone){last=null;continue}
  seen.add(ships[0].type)
  // Separate hulls, high above the carrier and the shipping lanes.
  for(const [i,a] of ships.entries())for(const b of ships.slice(i+1)){
   const gap=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
   assert.ok(gap>(i?14:a.length*.28+12),a.name+' '+b.name+' '+gap)
  }
  for(const a of traffic(s))assert.ok(ships[0].y-a.y>400)
  if(last&&!ships[0].jump&&!last[0].jump)for(const [i,a] of ships.entries()){
   // Reported velocity matches the motion.
   assert.ok(Math.hypot((a.x-last[i].x)*4-a.vx,(a.y-last[i].y)*4-a.vy,(a.z-last[i].z)*4-a.vz)<.5)
  }
  last=ships
 }
 assert.ok(warband(at(system,start+1)).every(a=>a.gone))
 assert.ok(!warband(at(system,start+jumpTime+.1))[0].gone)
}
assert.deepEqual([...seen].sort(),Object.keys(kilrathi).filter(k=>kilrathi[k].capital).sort())
assert.equal(new Set(warbands.flat()).size,8)
// Sensors pick them up only as they pass the carrier.
const s=fresh().ships[0]
assert.equal(detectedRaiders({...s,sectorTick:(arrives+5)*60}).length,0)
assert.equal(detectedRaiders({...s,sectorTick:(arrives+stays/2)*60}).length,5)
console.log('Kilrathi warbands: schedule, jumps, spacing and detection passed')
