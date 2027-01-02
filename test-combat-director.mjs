import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {fresh,step,command,restore,complement} from './sim.js'
import {direct} from './director.js'
import {local} from './flight.js'

const lens=new PerspectiveCamera(45,16/9,.28,50000)
const models=Array.from({length:6},()=>new Group())
// Compare shield and armor on the tick a defensive volley reaches its target.
function pendingTurretHit(group,craft){
 const round=group.effects.find(e=>e.turret&&e.life===1)
 if(!round)return
 const target=round.enemy?craft[Number(round.target.slice(5))].battle:group.ships[round.target]
 const before=target.shield+target.armor
 return ()=>before-target.shield-target.armor>=round.damage-.2 // allow shield recharge
}
function render(w){
 const s=w.ships[0],craft=complement(w,s.id)
 craft.forEach((a,i)=>models[i].position.copy(a))
 const cut=direct(s,craft,models,()=>w.tick/60,lens,(...p)=>new Vector3().copy(local(s,...p)))
 assert([...lens.position,...lens.quaternion,lens.fov].every(Number.isFinite))
 return cut
}

for(const [type,caption] of [['watch','Carrier defense'],['navPatrol','Nav 1 intercept'],['fleet','Convoy defense'],[null,'Carrier defense']]){
 const w=fresh(),s=w.ships[0]
 if(type)assert(command(w,'cv',{type,value:type==='fleet'||undefined}))
 const mission=type==='fleet'||type==='navPatrol'
 let shots=0,flash=false,resumed=false,framed=0
 const alive=new Map()
 for(let i=0;i<60*200;i++){
  step(w)
  const group=mission?s.skirmish:s.raid
  if(!group?.effects.length&&!shots)continue
  const cut=render(w)
  // While only one hurt ship is left, other views come in between.
  if(group?.aside>s.sectorTick&&!cut.escort?.startsWith(caption))continue
  // Back to the ship, or on to the raid that has reached her meanwhile.
  if(shots&&(!cut.combat||mission&&(!group||group.done)&&!cut.escort.startsWith(caption))){resumed=true;break}
  assert(cut.combat&&cut.escort.startsWith(caption),cut.escort)
  if(!shots++){
   const snapshot=JSON.stringify(w)
   const pos=lens.position.clone(),q=lens.quaternion.clone()
   assert.deepEqual(render(w),cut)
   assert.equal(JSON.stringify(w),snapshot)
   assert.deepEqual(render(restore(snapshot)),cut)
   assert(lens.position.equals(pos)&&lens.quaternion.equals(q))
  }
  lens.updateProjectionMatrix()
  lens.updateMatrixWorld()
  for(const a of group.ships)if(!a.gone){
   const p=new Vector3().copy(a).project(lens)
   if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1)alive.set(a.name.split(' / ')[0],(alive.get(a.name.split(' / ')[0])??0)+1)
  }
  if(cut.destruction){
   // Never cut to the end of a ship that has not been on screen.
   const name=cut.escort.split('  ·  ')[1].replace(' destroyed','')
   assert(group.ships.some(a=>a.destroyed&&a.name.startsWith(name)&&s.sectorTick-a.lostAt<(a.capital?500:180)))
   assert(alive.get(name)>=60,cut.escort)
   flash=true
  }
  const subjects=group.ships.filter(a=>!a.gone).map(a=>new Vector3().copy(a))
  for(const a of group.ships)if(a.destroyed&&s.sectorTick-a.lostAt<500)subjects.push(new Vector3().copy(a).addScaledVector(new Vector3(a.vx,a.vy,a.vz),.3*(s.sectorTick-a.lostAt)/60))
  for(const e of group.effects)if(e.blast&&!group.ships.some(a=>a.name===e.name))subjects.push(new Vector3().fromArray(e.to))
  if(subjects.some(p=>{
   p.project(lens)
   return Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1
  }))framed++
 }
 assert(shots>60&&flash&&resumed,caption)
 assert(framed/shots>.95,caption+' framed '+framed+'/'+shots)
 console.log(caption,type??'point defense',shots,'ticks with live fire, aftermath and return')
}
for(const type of ['patrol','navPatrol','fleet']){
 const w=fresh(),s=w.ships[0],wing=complement(w,s.id)
 assert(command(w,'cv',{type,value:type==='fleet'||undefined}))
 for(let i=0;i<60*200;i++){
  step(w)
  if(type==='fleet'?s.routes?.some(r=>r.task==='supply'&&r.leg===1):type==='navPatrol'?s.routes[0].phase==='enroute':w.tick>=32*60)break
 }
 s.spawnIndex=1
 assert(command(w,'cv',{type:'spawnKilrathi'}))
 const g=type==='patrol'?s.raid:s.skirmish
 const pilot=wing[g.pilot??s.routes.find(r=>r.fighting).team*2]
 assert.equal(g.ships[0].type,'fralthra')
 assert.equal(g.ships.length,6)
 assert.equal(render(w).attacker,'fralthra')
 assert.equal(render(restore(JSON.stringify(w))).attacker,'fralthra')
 assert(!command(w,'cv',{type:'spawnKilrathi'}))
 assert.equal(s.spawnIndex,2)
 if(type==='fleet')assert(g.escort&&g.ships.some(a=>a.victim===1))
 else assert(g.ships.some(a=>Math.hypot(a.x-pilot.x,a.z-pilot.z)<1000))
 for(let i=0;i<600&&!g.exchange;i++)step(w)
 assert(g.exchange,type)
 console.log('Shortcut capital group and live engagement passed',type)
}
{
 const w=fresh(),s=w.ships[0],craft=complement(w,s.id)
 const frames=craft.map(a=>a.frame.id)
 s.spawnIndex=1
 assert(command(w,'cv',{type:'spawnKilrathi'}))
 const group=s.raid,cruiser=group.ships[0]
 step(w)
 assert.equal(s.strike.bombers.length,2)
 assert.equal(s.strike.members.filter(i=>craft[i].type!==4).length,2)
 const fired=new Set(),views=new Set()
 let replay,pursuitSave,attack=false,cover=false,evaded=false
 for(let i=0;i<60*105;i++){
  const hit=pendingTurretHit(group,craft)
  step(w)
  const cut=render(w)
  if(hit?.())views.add('damage')
  if(cut.turret){
   assert.match(cut.escort,/Broadsword (port|starboard|rear) turret/)
   assert.equal(craft[cut.focus].type,4)
   views.add('gunner')
  }
  if(group.duel?.escort!=null){
   const {enemy,bomber,escort}=group.duel
   assert.equal(group.ships[enemy].pursuit,bomber)
   assert.equal(craft[bomber].type,4)
   assert.notEqual(craft[escort].type,4)
   if(!pursuitSave){
    pursuitSave=restore(JSON.stringify(w))
    assert.deepEqual(render(pursuitSave),cut)
   }else step(pursuitSave)
  }else if(pursuitSave)step(pursuitSave)
  for(const round of group.effects)if(round.born===w.tick){
   if(round.enemy&&round.mounts&&craft.some(a=>a.type===4&&round.target==='pilot'+a.i))attack=true
   if(round.turret){
    assert(group.ships[round.target].pursuit!=null)
    if(group.turretShot.tick===w.tick)assert.equal(round.target,group.turretShot.enemy)
    assert.deepEqual(round.mounts.map(([gun])=>gun),['neutron','neutron'])
    assert(!round.torpedo&&!round.enemy)
    views.add('twin guns')
   }
   if(round.cover){
    assert(group.ships[round.target].pursuit!=null)
    cover=true
   }
  }
  evaded||=group.ships.some(a=>a.evadeUntil>w.tick&&!a.gone)
  if(cut.strike)views.add(cut.escort.split('  ·')[0].split(' lock')[0])
  for(const round of group.effects)if(round.bomber!=null){
   assert(round.torpedo&&craft[round.bomber].type===4)
   assert(craft[round.bomber].run.breaking)
   fired.add(round.born)
   if(!replay){
    replay=restore(JSON.stringify(w))
    assert.deepEqual(render(replay),cut)
   }
  }
  if(replay)step(replay)
  if(cruiser.destroyed){
   assert(cut.destruction&&cut.escort.includes('Fralthra'))
   break
  }
 }
 assert(cruiser.destroyed&&fired.size>=2)
 assert(attack&&cover&&evaded)
 assert(views.has('gunner')&&views.has('twin guns')&&views.has('damage'))
 assert.deepEqual(pursuitSave,w)
 assert([...views].some(v=>v.includes('intercepting Broadsword')))
 assert([...views].some(v=>v.includes('covering Broadsword')))
 assert(views.has('Kilrathi point defense')&&views.has('Broadsword torpedo destroyed'))
 assert(views.has('Torpedo')&&views.has('Torpedo away')&&views.has('Broadsword breakaway'))
 step(w)
 assert.deepEqual(replay,w)
 for(let i=0;i<60*105&&craft.some(a=>a.stowed||a.mode!=='bay');i++)step(w)
 assert.deepEqual(craft.map(a=>a.frame.id),frames)
 assert(!s.strike)
 restore(JSON.stringify(w))
 console.log('Broadsword scramble, torpedo camera, cruiser kill, replay and deck restoration passed')
}
// Fire on a bomber that is lining up costs it the lock.
{
 let broken=false
 for(const index of [7,1,3,5,9,11,13]){
  if(broken)break
  const w=fresh(),s=w.ships[0],craft=complement(w,s.id)
  s.spawnIndex=index
  assert(command(w,'cv',{type:'spawnKilrathi'}))
  for(let i=0;i<60*70&&!broken;i++){
   const locks=craft.map(a=>a.run?.lock??0),shields=craft.map(a=>a.battle?.shield)
   step(w)
   broken=craft.some(a=>locks[a.i]>5&&a.run?.lock===1&&a.battle.shield<shields[a.i])
  }
 }
 assert(broken)
}
// Whether a given torpedo gets through depends on the battery's aim, so the
// hits and the stops are counted over both raids.
const outcomes={hit:0,stopped:0},seen=new Set()
for(const airborne of [false,true]){
 const w=fresh(),s=w.ships[0],craft=complement(w,s.id)
 if(airborne){
  assert(command(w,'cv',{type:'patrol'}))
  for(let i=0;i<1800;i++)step(w)
 }
 s.spawnIndex=8
 assert(command(w,'cv',{type:'spawnKilrathi'}))
 const raid=s.raid,events=[],views=new Set()
 assert.deepEqual(raid.ships.map(a=>a.type),['grikath','grikath','jalkehi','jalkehi'])
 const defendedAgainst=new Set()
 let replay,seenHit=false,diverted=false
 for(let i=0;i<60*100&&s.raid===raid;i++){
  const before=s.reactor.shields
  const hit=pendingTurretHit(raid,craft)
  step(w,e=>events.push(e.type))
  if(hit?.())views.add('damage')
  const cut=render(w)
  if(cut.turret){
   assert.match(cut.escort,/Grikath rear turret/)
   assert.equal(raid.ships[raid.turretShot.enemy].type,'grikath')
   views.add('gunner')
  }
  for(const round of raid.effects)if(round.turret){
   assert(round.enemy&&round.target.startsWith('pilot')&&!round.torpedo)
   assert.deepEqual(round.mounts.map(([gun])=>gun),['neutron','neutron'])
   views.add('twin guns')
  }
  if(cut.attacker==='grikath')views.add(cut.escort)
  const shots=raid.effects.filter(e=>e.screenFire!=null)
  for(const e of shots){
   assert(raid.ships[e.screenFire].screenSide)
   assert(e.target.startsWith('pilot'))
   defendedAgainst.add(e.target)
  }
  // A torpedo or a wreck stays on screen after the divert begins.
  if(!diverted&&!cut.torpedo&&!cut.destruction&&craft.some(a=>raid.counterfire?.[a.i]?.until>w.tick&&a.intercept)){
   diverted=true
   assert.deepEqual(render(restore(JSON.stringify(w))),cut)
  }
  if(!replay&&raid.effects.some(e=>e.grikath!=null)){
   assert.equal(s.reactor.shields,100)
   replay=restore(JSON.stringify(w))
   assert.deepEqual(render(replay),cut)
  }
  if(replay)step(replay)
  if(s.reactor.shields<before){
   assert(raid.effects.some(e=>e.impact))
   assert(cut.escort.includes('Torpedo impact'))
   seenHit=true
  }
 }
 assert(diverted)
 if(airborne)assert(views.has('gunner')&&views.has('twin guns')&&views.has('damage'))
 assert(defendedAgainst.size>=2)
 // The attack is over once each bomber is shot down or has nothing left to fire.
 assert(raid.ships.filter(a=>a.type==='grikath').every(a=>a.destroyed||!a.run.torps))
 assert.equal(raid.kills,raid.ships.filter(a=>a.destroyed).length)
 assert(views.has('Carrier defense  ·  Concordia point defense'))
 assert(events.includes('interceptBombers')===!airborne)
 assert(views.has('Carrier defense  ·  Incoming torpedo'))
 assert([...views].some(v=>v.includes('intercepting Grikath')))
 const launches=events.filter(e=>e==='incomingTorpedo').length
 assert(airborne?launches<=2:launches>2)
 const stops=events.filter(e=>e==='torpedoStopped').length
 const impacts=events.filter(e=>e==='torpedoImpact').length
 assert.equal(views.has('Carrier defense  ·  Torpedo destroyed'),stops>0)
 assert.equal(seenHit,impacts>0)
 assert.equal(impacts+stops,launches)
 for(const v of views)seen.add(v)
 outcomes.hit+=impacts;outcomes.stopped+=stops
 step(w)
 assert.deepEqual(replay,w)
 assert.equal(s.interceptors,undefined)
 assert(craft.every(a=>a.mission===(airborne?'patrol':'recover')))
 console.log('Grikath runs, torpedo impact, interception and replay passed',airborne?'airborne':'scramble',launches)
}
assert(outcomes.hit>0&&outcomes.stopped>0)
assert([...seen].some(v=>v.includes('covering Grikath')))
assert([...seen].some(v=>v.includes('turning on Kilrathi Jalkehi')))

// A hurt ship that will not die loses the picture after a few seconds, also
// when it is the last one left, and its end still brings the picture back.
for(const index of [2,18,30]){
 const w=fresh(),s=w.ships[0]
 assert(command(w,'cv',{type:'watch'}))
 for(let i=0;i<1500+index*37;i++)step(w)
 s.spawnIndex=index
 assert(command(w,'cv',{type:'spawnKilrathi'}))
 const raid=s.raid
 let who=null,since=0,longest=0,left=0
 for(let i=0;i<60*100&&s.raid===raid;i++){
  step(w)
  const f=raid.focus,b=f&&raid.ships[f.enemy],on=b&&f.hurt!=null&&b.doom==null&&!b.destroyed?f.enemy:null
  if(on!==who){if(who!=null&&raid.ships[who].rested===s.sectorTick)left++;who=on;since=i}
  if(on!=null)longest=Math.max(longest,i-since)
 }
 assert(longest<=400,`raid ${index} stays ${longest} ticks on one hurt ship`)
 assert(left>0)
}
console.log('The Director leaves a hurt ship that will not die')
