import assert from 'node:assert/strict'
import {traffic,stationReach,berth} from './traffic.js'
import {systems} from './systems.js'

// Transports never fly through a star base: lanes, the approach to the berths,
// unloading and the pull-out all keep each hull outside the sweep of its arms.
const halfLength=[0,61,55,32,135,52]
for(const [system,{station}] of systems.entries()){
 if(!station)continue
 // A convoy starts on the lane at the moment it is assigned; with none, the
 // lanes run for a whole day.
 for(const jumpNav of [1,2])for(const convoy of [null,600,20000,51000]){
  const ship={model:1,system,fleet:{ports:systems.map(()=>({convoy,deliveries:0,jumpNav,identified:true}))}}
  let closest=Infinity,prev
  const from=convoy??0,to=convoy==null?60*86400:convoy+60*400
  for(let tick=from;tick<to;tick+=convoy==null?600:10){
   ship.sectorTick=tick
   const ships=traffic(ship)
   for(const [k,a] of ships.entries()){
    if(!k||a.gone)continue
    closest=Math.min(closest,Math.hypot(a.x-station.x,a.z-station.z)-halfLength[k])
   }
   // The detour around the station is continuous.
   const f=ships[1]
   if(prev&&convoy!=null&&!f.jump&&!prev.jump&&!f.gone&&!prev.gone)assert.ok(Math.hypot(f.x-prev.x,f.z-prev.z)<20,systems[system].name)
   prev={...f}
  }
  assert.ok(closest>stationReach,`${systems[system].name}: ${Math.round(closest)}`)
 }
}
assert.ok(berth-47>stationReach)
console.log('station clearance ok')
