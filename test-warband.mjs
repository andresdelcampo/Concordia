import assert from 'node:assert/strict'
import {warband,raiders,detectedRaiders,warbands,kilrathi,arrives,stays,cycle,spawnRaid} from './warband.js'
import {fresh,advance,command,restore,step} from './sim.js'
import {systems} from './systems.js'
import {encounters} from './wc2-data.js'
import {jumpTime} from './traffic.js'

{
 const world=fresh(),carrier=world.ships[0]
 const spawn=()=>command(world,'cv',{type:'spawnKilrathi'})
 assert(spawn())
 assert.equal(detectedRaiders(carrier).length,3)
 assert(!spawn())
 // Concordia's guns alone need time to bring down three weaving Sartha.
 const first=carrier.raid
 let blasts=0
 for(let i=0;i<60*110&&carrier.raid===first;i++){
  step(world)
  if(first.effects.some(e=>e.blast&&e.born===world.tick)&&!blasts++)assert(world.tick>60*6)
 }
 assert(blasts)
 assert.notEqual(carrier.raid,first)
 const scheduled=carrier.raid
 assert(spawn())
 assert.deepEqual(carrier.raid.ships.map(a=>a.type),warbands[3])
 assert(carrier.raid.ships.every(a=>Math.hypot(a.x-carrier.x,a.z-carrier.z)<1200))
 const second=carrier.raid
 for(let i=0;i<60*130&&carrier.raid===second;i++)step(world)
 assert.equal(carrier.raid,scheduled)
}
{
 const w=fresh(),s=w.ships[0],remaining=new Set(warbands.map(a=>a.join()))
 while(remaining.size){
  assert(command(w,'cv',{type:'spawnKilrathi'}))
  const {mission,nav,ships}=s.raid
  const types=ships.filter(a=>!a.screenSide).map(a=>a.type)
  const cover=ships.filter(a=>a.screenSide)
  assert.equal(cover.length,types.includes('grikath')?2:0)
  assert(cover.every(a=>!a.canJump&&!a.capital))
  assert(remaining.delete(types.join()))
  assert(encounters.some(([m,n],i)=>m===mission&&n===nav&&warbands[i].join()===types.join()))
  delete s.raid
 }
 assert.equal(s.spawnIndex,0)
}
assert.equal(encounters.length,67)
assert.deepEqual(warbands[0],['sartha','sartha','sartha'])
assert.deepEqual(warbands[1],['drakhri','drakhri','drakhri'])
assert.equal(new Set(warbands.flat()).size,8)
const seen=new Set()
for(const system of systems.keys())for(let n=0;n<20;n++){
 const s={system,x:0,z:0,h:0,sectorTick:(arrives+n*cycle+1)*60}
 s.raid=spawnRaid(s,n)
 const ships=warband(s)
 if(ships.some(a=>a.type==='grikath')){
  const cover=ships.filter(a=>a.screenSide)
  assert.equal(cover.length,2)
  assert(cover.every(a=>!a.jump&&!a.canJump))
  assert(encounters.some(([m],i)=>m===s.raid.mission&&warbands[i].includes(cover[0].type)))
 }
 assert.equal(new Set(ships.map(a=>a.name)).size,ships.length)
 for(const [i,a] of ships.entries()){
  seen.add(a.type)
  assert.equal(!!a.jump,!!kilrathi[a.type].capital||a.type==='grikath')
  assert.equal(!!a.gone,!!a.jump)
  for(const b of ships.slice(i+1))if(!a.gone&&!b.gone)assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>14)
 }
 s.sectorTick=(arrives+n*cycle+jumpTime+.1)*60
 assert.equal(raiders(s).length,ships.length)
 s.sectorTick=(arrives+n*cycle+stays-1)*60
 assert(raiders(s).every(a=>!a.canJump))
}
assert.equal(seen.size,8)
const w=fresh(),s=w.ships[0]
command(w,'cv',{type:'patrol'})
advance(w,arrives-1)
assert.equal(raiders(s).length,0)
advance(w,2)
assert.equal(detectedRaiders(s).length,0)
let fired=false,enemy=false
for(let i=0;i<60*75;i++){
 step(w)
 if(s.raid.effects.length&&!fired){
  const copy=restore(JSON.stringify(w))
  advance(copy,2)
  const twin=structuredClone(w)
  advance(twin,2)
  assert.deepEqual(twin,copy)
  fired=true
 }
 enemy||=s.raid.effects.some(e=>e.enemy)
}
assert(fired&&enemy)
assert.equal(s.raid.kills,3)
assert.equal(raiders(s).length,0)
advance(w,stays)
assert(!s.raid||s.raid.n===1)
// Gwynedd slot 6, Nav 2. Rapiers require bomber support against phase shields.
let intercepted=0
for(const pair of [0,1]){
 const strike=fresh()
 strike.tick=3*cycle*60
 assert(command(strike,'cv',{type:'launchPair',value:pair}))
 const events=[]
 advance(strike,135,1,e=>events.push(e.type))
 const cruiser=strike.ships[0].raid.ships[0]
 assert.equal(cruiser.type,'fralthra')
 assert(events.includes('scramble'))
 const launched=events.filter(e=>e==='torpedoAway').length
 const blocked=events.filter(e=>e==='strikeIntercepted').length
 assert(launched>=2&&blocked<=launched)
 intercepted+=blocked
 // One more may still be in flight.
 const flying=strike.ships[0].raid.effects.filter(e=>e.bomber!=null&&e.torpedo).length
 // Anti-matter guns wear it down as well, but only a torpedo finishes it.
 const torpedoed=Math.max(0,850-450*(launched-blocked-flying))
 assert(cruiser.armor<=torpedoed)
 assert(cruiser.armor>0||launched-blocked-flying>0)
}
assert(intercepted>0)
const j=fresh()
assert(command(j,'cv',{type:'loadout',value:'strike'}))
assert(command(j,'cv',{type:'patrol'}))
advance(j,65)
assert(command(j,'cv',{type:'jump',mode:'now',value:1}))
advance(j,3)
for(const a of j.ships.slice(1))assert.equal(a.mode==='away',a.type!==4)
console.log('WC2 group sizes, jumps, detection, combat, replay and Broadsword transit passed')
// A patrol has to turn into a pass. Rounds leave the actual gun banks,
// and even a certain hit cannot damage the target before flight time.
{
 const nav=fresh(),cv=nav.ships[0],lead=nav.ships[1]
 command(nav,'cv',{type:'navPatrol'})
 while(!cv.skirmish&&nav.tick<3600)step(nav)
 const group=cv.skirmish,initial=lead.h
 let turns=0,shot,seen=new Set(),burst=false
 while(!group.done&&nav.tick<5400){
  step(nav)
  turns=Math.max(turns,Math.abs((lead.h-initial+540)%360-180))
  for(const e of group.effects){
   if(e.blast)burst=true
   if(!e.mounts||e.shell)continue
   for(const [gun] of e.mounts)seen.add(gun)
   if(!shot&&!e.enemy){
    shot=e
    assert(e.duration>=5)
    assert.equal(group.ships[e.target].shield,50)
    assert.equal(e.mounts.length,4)
   }
  }
  if(shot?.life>0)assert.equal(group.ships[shot.target].shield,50)
 }
 assert.deepEqual([...seen].sort(),['laser','neutron','particle'])
 assert(burst&&turns>90&&group.done&&nav.tick-group.start>480)
 console.log('Nav dogfight, gun mounts, travel time and destruction passed')
}
// Short shots must be audible even when a frame spans the whole volley.
// Sound callbacks do not alter saves, replay or the officers' report log.
{
 const {sample}=await import('./combat-audio.js')
 for(const name of ['laser','mass','neutron','particle','flak','torpedo','explosion','heavy']){
  const data=sample(name)
  assert(data.every(v=>Number.isFinite(v)&&Math.abs(v)<=1))
  assert(data.some(v=>Math.abs(v)>.2))
  assert(Math.abs(data.at(-1))<.01)
 }
 const w=fresh(),heard=[]
 command(w,'cv',{type:'navPatrol'})
 const silent=structuredClone(w)
 advance(w,9,8,null,(s,e)=>{
  if(s.skirmish?.effects.includes(e))heard.push(e)
 })
 advance(silent,72)
 assert.deepEqual(w,silent)
 assert(heard.some(e=>e.mounts)&&heard.some(e=>e.spark)&&heard.some(e=>e.blast))
 assert.equal(heard.filter(e=>e.blast).length,w.ships[0].routes[0].kills)
 assert.equal(heard.length,new Set(heard).size)
 console.log('Combat sounds, fast-forward cue delivery and silent replay passed')
}
// Replay the same incoming torpedo with the battery charged and depleted.
// Reordering effects cannot turn a successful burst into a shield hit.
{
 const w=fresh(),s=w.ships[0]
 s.spawnIndex=8
 assert(command(w,'cv',{type:'spawnKilrathi'}))
 for(let i=0;i<600&&!s.raid.effects.some(e=>e.grikath!=null);i++)step(w)
 const torp=s.raid.effects.find(e=>e.grikath!=null)
 assert(torp)
 const drained=restore(JSON.stringify(w))
 drained.ships[0].reactor.weapons=0
 const until=torp.born+torp.duration
 while(w.tick<until&&!s.raid.effects.some(e=>e.defense))step(w)
 const shot=s.raid.effects.find(e=>e.defense)
 assert(shot&&shot.life<torp.life&&shot.source===torp.grikath)
 assert(shot.mounts.every(([gun])=>gun==='flak'))
 const reversed=restore(JSON.stringify(w))
 reversed.ships[0].raid.effects.reverse()
 for(const world of [w,reversed,drained]){
  const events=[]
  while(world.tick<until){
   // Keep the batteries flat; the reactor would recharge them on the way in.
   if(world===drained)world.ships[0].reactor.weapons=0
   step(world,e=>events.push(e.type))
  }
  const cv=world.ships[0],stopped=world!==drained
  assert.equal(events.includes('torpedoStopped'),stopped)
  assert.equal(events.includes('torpedoImpact'),!stopped)
  assert.equal(cv.reactor.shields,stopped?100:72)
 }
 console.log('Turret travel time, replay, interception and depleted battery passed')
}
// A simultaneous volley against two hulls should draw one burst per hull.
// A second torpedo on the same bearing must wait for that ship to reload.
{
 const w=fresh(),s=w.ships[0]
 s.spawnIndex=1
 assert(command(w,'cv',{type:'spawnKilrathi'}))
 const r=s.raid
 r.ships=[r.ships[0],{...r.ships[0],x:r.ships[0].x+500,name:'Kilrathi Fralthra 2'}]
 for(const [bomber,target] of [[4,0],[5,1],[3,0]]){
  const {x,y,z}=r.ships[target]
  r.effects.push({born:0,bomber,target,torpedo:true,from:[x,y,z+520],to:[x,y,z],
   duration:82,life:82,mounts:[['torpedo',0]],damage:450})
 }
 for(let i=0;i<34;i++)step(w)
 const shots=r.effects.filter(e=>e.defense)
 assert.deepEqual(shots.map(e=>e.defender),[0,1])
 assert(shots.every(e=>e.enemy&&e.mounts.length===2))
 assert.equal(s.reactor.weapons,100)
 const replay=restore(JSON.stringify(w))
 advance(w,1.2)
 advance(replay,1.2)
 assert.deepEqual(w,replay)
 assert(r.ships[0].armor<=400)
 console.log('Independent Kilrathi batteries, simultaneous torpedoes and replay passed')
}
