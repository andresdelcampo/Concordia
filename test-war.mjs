import assert from 'node:assert/strict'
import {fresh,advance,command,restore,step} from './sim.js'
import {systems} from './systems.js'
import {spawnRaid,warband} from './warband.js'
import {theater,stardate,composition,opTitle,opOrder,opBrief,recordOf,recordAt,tide,road,verdict,achieved,settleFlight,runWar,watchWar,jumped,urgent,cast,raidPool,warCard,fronts,offensiveEvery,offensiveLasts,strikePoint,aces,castaway,adrift,lifeSupport,cloaked} from './war.js'
import {missionBeat,objective as line} from './mission-beats.js'

const copy=w=>restore(JSON.stringify(w)),quiet=()=>{}
const campaign=()=>{const w=fresh();command(w,'cv',{type:'fleet',value:true});return w}
assert.equal(theater.length,systems.length)
{
 const w=fresh(),s=w.ships[0]
 assert.equal(stardate(s),'2665.112')
 assert.deepEqual(copy(w),w)
 // Every opening operation exists in the WC2 mission data and reads well.
 for(const [system,f] of s.war.fronts.entries())for(const op of f.ops){
  const ship={...s,system}
  assert(opTitle(op)&&opOrder(ship,op)&&opBrief(ship,op))
  if(op.task==='survey')continue
  assert(recordAt(op.record))
  assert(strikePoint(ship,op).every(Number.isFinite))
  if(op.task==='strike')assert(recordOf(op)[2].some(id=>id>=13))
  if(op.task==='defend')assert(systems[system].station&&recordOf(op)[2].every(id=>id<=8))
 }
 assert.equal(opTitle(s.war.fronts[0].ops[0]),'Fralthra strike')
 assert.equal(opTitle(s.war.fronts[5].ops[0]),'Transport intercept')
 assert.equal(composition([21,5,5,5]),'1 Fralthra and 3 Sartha')
 // Patrols saved before the war began join it where it started.
 const old=JSON.parse(JSON.stringify(w));delete old.ships[0].war
 assert.deepEqual(restore(JSON.stringify(old)).ships[0].war,s.war)
 for(const spoil of [v=>{v.fronts.length=4},v=>v.fronts[0].hold=101,v=>v.fronts[0].ops[0].record=999,v=>v.pilots.nobody={met:1,downs:0},v=>v.visit=null,v=>v.due=-1]){
  const bad=JSON.parse(JSON.stringify(w));spoil(bad.ships[0].war)
  assert.throws(()=>restore(JSON.stringify(bad)),/Invalid war/)
 }
}
// Scouts that get home bring a heavier raid. With none left, scouts come again.
{
 const s=campaign().ships[0],pool=[[4,1,[5,5,5]],[8,3,[8,8]],[6,2,[21,5]]]
 s.war.fronts[0].alert=2;assert.deepEqual(raidPool(s,pool),pool.slice(1))
 s.war.fronts[0].alert=0;assert.deepEqual(raidPool(s,pool),pool.slice(0,1))
 s.war.fronts[0].alert=1;assert.equal(raidPool(s,pool),pool)
 for(const escaped of [true,false]){
  s.raid=spawnRaid(s,0);s.raid.contact=true;s.sectorTick=200*60
  const before=s.war.fronts[0].hold
  if(!escaped){for(const a of s.raid.ships)a.destroyed=a.gone=true;s.raid.kills=3}
  const events=[];watchWar(s,s.sectorTick,(...e)=>events.push(e))
  assert.deepEqual(events,[['raidOver','cv',escaped?3:0]])
  assert(escaped?s.war.fronts[0].hold<before:s.war.fronts[0].hold>before)
  assert(warCard(s,{type:'raidOver',relay:events[0][2]})[1])
 }
}
// An ace survives the first time and comes back for more, one at a time.
{
 const s=campaign().ships[0]
 s.system=3
 const wing=()=>({system:3,kills:0,ships:[{type:'sartha'},{type:'sartha'}]})
 for(const life of [1,2]){
  s.skirmish=cast(s,wing())
  assert.equal(s.skirmish.ships[0].ace.name,aces.rakti.name)
  assert(!cast(s,wing()).ships[0].ace)
  s.skirmish.ships[0].destroyed=true
  const events=[];watchWar(s,1000*life,(...e)=>events.push(e[0]))
  assert.deepEqual(events,['aceSighted','aceDown'])
  s.skirmish=null
  assert.equal(!!s.war.pilots.rakti.dead,life===2)
  s.sectorTick=s.war.pilots.rakti.back-1
  assert(!cast(s,wing()).ships[0].ace)
  s.sectorTick+=2
 }
 assert(!cast(s,wing()).ships[0].ace)
}
// A strike counts by its target, and a second failure loses ground.
{
 const s=campaign().ships[0],f=s.war.fronts[0]
 const r={system:0,task:'strike',assignment:'strike',title:'Fralthra strike',prizes:1,sunk:0}
 assert.equal(verdict(r),'Target escaped')
 assert.equal(verdict({...r,sunk:1}),'Complete')
 assert(achieved({...r,sunk:1,reason:'Combat damage'})&&!achieved({...r,reason:'Combat damage'}))
 assert.equal(verdict({task:'defend',kills:2,foes:5}),'Driven off')
 const lost={...r,reason:'Target escaped'},hold=f.hold
 assert.equal(settleFlight(s,lost,10,quiet),false)
 assert.equal(settleFlight(s,{...lost,reason:'Recalled'},10,quiet),false)
 assert.equal(f.ops[0].tries,1)
 assert.equal(settleFlight(s,lost,20,quiet),true)
 assert(f.hold<hold&&!f.ops.length)
}
// The Kilrathi attack elsewhere. Ground nobody comes to hold is lost.
{
 const w=campaign(),s=w.ships[0],events=[],emit=(...e)=>events.push(e)
 runWar(s,offensiveEvery,emit)
 const [[type,,target]]=events,f=s.war.fronts[target]
 assert.equal(type,'offensive')
 assert(target!==0&&f.threat&&f.ops[0].threat)
 assert.equal(urgent(s),target)
 assert(fronts(s,offensiveEvery)[target].next.endsWith('min left'))
 w.tick=offensiveEvery;copy(w)
 const hold=f.hold
 s.war.due=1e9
 runWar(s,offensiveEvery+offensiveLasts,emit)
 assert(events.some(e=>e[0]==='frontLost'&&e[2]===target))
 assert(f.hold<hold&&!f.threat&&!f.ops.some(o=>o.threat))
 const day=stardate(s);s.system=4;jumped(s)
 assert(stardate(s)>day)
}
// Fly the opening strike for real: save in the middle of it and replay it.
{
 const w=campaign(),s=w.ships[0]
 s.fleet.ports[0].identified=true;s.war.visit.served=true;s.fleet.ports[0].deliveries=1
 const events=[]
 let replay,at=0
 for(let i=0;i<60*420&&!events.includes('opWon')&&!events.includes('opLost');i++){
  step(w,e=>events.push(e.type))
  if(!replay&&s.skirmish?.strike&&s.skirmish.effects.length){replay=copy(w);at=w.tick}
 }
 assert(events.includes('torpedoAway')&&events.includes('opWon'),'the Fralthra got away')
 assert(s.skirmish==null&&s.war.visit.fought&&s.fleet.next!=null)
 advance(replay,(w.tick-at)/60)
 assert.deepEqual(replay,w)
}
// The road to K'tithrak Mang: find it, sail there, bring the starbase down.
{
 const w=campaign(),s=w.ships[0],v=s.war
 assert.equal(road(s),null)
 assert(!command(w,'cv',{type:'jump',mode:'now',value:6}),'K’tithrak Mang is not on the charts yet')
 command(w,'cv',{type:'fleet',value:true})
 for(const f of v.fronts.slice(0,6))f.hold=70
 assert.equal(road(s),0)
 assert.equal(opTitle(v.fronts[0].ops[0]),'Ralatha pursuit')
 copy(w)
 settleFlight(s,{system:0,assignment:'survey',op:true,reason:'Complete',title:'Ralatha pursuit'},0,quiet)
 assert(v.found&&road(s)===6)
 // An old save knows nothing of the seventh system.
 const old=JSON.parse(JSON.stringify(w)),o=old.ships[0]
 old.surveys.pop();o.fleet.ports.pop();o.war.fronts.pop()
 for(const k of ['found','won','withdrawn','base'])delete o.war[k]
 const grown=restore(JSON.stringify(old)).ships[0]
 assert.equal(grown.war.fronts.length,systems.length)
 assert(!grown.war.found&&grown.war.base.armor>0)
 // Last wave: one torpedo finishes what the earlier ones began.
 s.system=6;v.visit={served:true,fought:false};v.fronts[6].ops.shift();v.base.armor=450
 const events=[]
 let replay,at=0
 for(let i=0;i<60*420&&!v.won&&!events.includes('opLost');i++){
  step(w,e=>events.push(e.type))
  if(!replay&&s.skirmish?.strike){replay=copy(w);at=w.tick;assert(s.skirmish.ships.some(a=>a.ace?.id==='thrakhath'))}
 }
 assert(v.won&&events.includes('aceSighted'))
 assert(!warband(s).some(a=>a.base))
 assert.equal(s.fleet.next<6,true)
 advance(replay,(w.tick-at)/60);assert.deepEqual(replay,w)
 assert.equal(road(s),null)
}
console.log('War fronts, offensives, aces, strikes, saves and replay passed')

// A beacon waits in the first system Concordia jumps to. A Broadsword comes up
// from the hold for the tractor beam, and goes back once the pilot is aboard.
{
 const w=campaign(),s=w.ships[0],craft=w.ships.slice(1)
 const next=()=>{s.fleet.ports[1].identified=false;s.system=1;jumped(s);s.fleet.due=w.tick}
 next()
 const op=adrift(s)
 assert.equal(op.until,w.tick+lifeSupport)
 assert(recordOf(op)[2].every(id=>id<8))
 assert(opOrder(s,op)&&opBrief(s,op)&&opTitle(op)==='Search and rescue')
 const spoiled=JSON.parse(JSON.stringify(w));delete spoiled.ships[0].war.fronts[1].ops[0].until
 assert.throws(()=>restore(JSON.stringify(spoiled)))
 const seen=[],hold=s.war.fronts[1].hold;let reel=0,saved
 for(let i=0;i<400&&!s.war.rescued;i++){
  advance(w,1,1,e=>seen.push(e.type))
  const r=s.routes?.find(r=>r.task==='rescue')
  if(r){
   assert(craft[r.team*2].type===4||craft[r.team*2+1].type===4)
   assert(line(s,craft)||r.reason)
   if(castaway(s))reel=Math.max(reel,castaway(s).reel)
   if(r.scan>100&&!saved){saved=copy(w);assert.deepEqual(saved.ships[0].routes,s.routes)}
  }
 }
 assert(saved&&reel>.7&&seen.includes('beacon')&&seen.includes('opWon'))
 assert.equal(s.war.rescued,1)
 assert(s.war.fronts[1].hold>hold)
 // Saving a pilot is not the mission this system was waiting for.
 assert.equal(s.war.visit.fought,false)
 assert.equal(castaway(s),null)
 advance(w,30)
 assert(craft.every(a=>!a.stowed))
 const before=w.tick;advance(saved,(before-saved.tick)/60)
 assert.equal(saved.ships[0].war.rescued,1)
 // No time left: the local cruiser takes it. Too late: the beacon is silent.
 const late=campaign(),q=late.ships[0];q.system=1;jumped(q);q.fleet.due=0;q.war.opened=true
 adrift(q).until=late.tick+3600;advance(late,2)
 assert.equal(adrift(q),null);assert(!q.routes?.some(r=>r.task==='rescue'))
 assert.equal(verdict({task:'rescue',cold:true}),'Too late')
 // Every later jump leaves old beacons behind.
 const old=campaign(),o=old.ships[0];o.system=1;jumped(o);o.system=2;jumped(o)
 assert(!o.war.fronts[1].ops.some(x=>x.task==='rescue'))
}

// Below 30% the Empire comes for the carrier; at 40% the line holds again.
{
 const w=campaign(),s=w.ships[0],cards=[],emit=(type,id,relay)=>{const c=warCard(s,{type,relay});if(c)cards.push(c[0])}
 const level=n=>{for(const f of s.war.fronts.slice(0,6))f.hold=n}
 level(29);runWar(s,w.tick,emit);runWar(s,w.tick,emit)
 assert(s.war.dire&&s.war.fronts[0].alert>=2)
 jumped(s);assert(s.war.fronts.every(f=>f.alert===2))
 assert.deepEqual(copy(w),w)
 level(35);runWar(s,w.tick,emit);assert(s.war.dire)
 level(40);runWar(s,w.tick,emit);assert(!s.war.dire)
 assert.deepEqual(cards,['Enigma is falling','The line holds'])
}
// Nobody counts stealth fighters before they fire.
{
 const g={ships:[{type:'strakha'},{type:'strakha'}],effects:[],kills:0}
 assert(cloaked(g));g.effects.push({});assert(!cloaked(g));assert(!cloaked(null))
}

// The same battle does not come round twice in a row, and systems without a
// station get fighter sweeps. A trail lost at Nav 3 is taken up at Nav 3.
{
 const w=campaign(),s=w.ships[0],seen={};let sweeps=0
 for(let i=0;i<40;i++){
  s.war.due=w.tick;for(const f of s.war.fronts){f.threat=null;f.ops=[]}
  runWar(s,w.tick,(type,id,target)=>{
   if(type!=='offensive')return
   const op=s.war.fronts[target].ops[0],ship={...s,system:target}
   assert.notEqual(op.record,seen[target]);seen[target]=op.record
   assert(opOrder(ship,op)&&opBrief(ship,op)&&strikePoint(ship,op).every(Number.isFinite))
   assert.equal(!!op.sweep,op.task==='defend'&&!systems[target].station)
   if(op.sweep){sweeps++;assert.equal(opTitle(op),'Fighter sweep')}
  })
  copy(w)
 }
 assert(sweeps)
 s.war.fronts[0].ops=[{task:'survey',road:true,tries:0}]
 settleFlight(s,{system:0,assignment:'survey',reason:'Combat damage',leg:2},w.tick,quiet)
 assert.equal(s.war.fronts[0].ops[0].reached,2)
}
