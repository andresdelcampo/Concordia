import assert from 'node:assert/strict'
import {fresh,command,complement,restore,step} from './sim.js'
import {stationPoint,stationDeck,visitTime,boardingLead,crewStagger,stationCall,bayNumber} from './station-flight.js'
const calls=[]

for(const team of [0,1,2]){
 const w=fresh(),s=w.ships[0],flight=complement(w,s.id).slice(team*2,team*2+2)
 const send=(type,value)=>command(w,s.id,{type,value})
 s.system=1
 assert(!send('caernarvon'))
 s.system=0
 assert(send('caernarvon',team))
 assert(!send('navPatrol'))
 const events=[]
 let replay
 for(let i=0;i<60*240&&s.routes.length;i++){
  step(w,e=>{
   if(!e.type.startsWith('station'))return
   events.push(e)
   // The lead calls Caernarvon, not Concordia, once the station is close.
   if(e.type==='stationInbound'){
    const v=s.routes[0].visit
    assert.equal(e.id,flight[0].id)
    assert(Math.hypot(flight[0].x-v.x,flight[0].z-v.z)<=stationCall.range||visitTime(v,w.tick)>=-stationCall.reply)
    calls.push(Math.round(Math.hypot(flight[0].x-v.x,flight[0].z-v.z))+"@"+visitTime(v,w.tick).toFixed(1)+"s")
   }
  })
  if(replay)step(replay)
  const v=s.routes[0]?.visit
  if(!v)continue
  const t=visitTime(v,w.tick)
  const [a,b]=flight
  assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>9)
  if(t===12)assert(flight.every(f=>f.visit.gear===1))
  if(t>=17&&t<v.release-6){
   flight.forEach((f,j)=>{
    const p=stationPoint(v,w.tick/60,j?5:-5,0,stationDeck.stop)
    assert(Math.hypot(f.x-p.x,f.z-p.z)<1e-6)
    assert.equal(f.visit.power,0)
    assert.equal(f.sorties,0)
    const cycle=f.visit.cycle
    const before=t<17+j*crewStagger,board=t-v.release+boardingLead-j*crewStagger
    if(before||board>=8.5)assert.equal(cycle,null)
    else if(board<0){
     assert(cycle.returning)
     assert.equal(cycle.r,t-17-j*crewStagger)
    }else{
     assert(!cycle.returning)
     assert.equal(cycle.t,board)
    }
   })
  }
  if(t>=v.release-6)assert(flight.every(f=>!f.visit.cycle))
  if(t===23){
   if(team===1)assert(send('recallPair',team))
   replay=restore(JSON.stringify(w))
  }
 }
 assert.equal(s.routes.length,0)
 assert.equal(s.debrief.reason,team===1?'Recalled':'Complete')
 assert.deepEqual(events.map(e=>e.type),['stationOutbound','stationInbound','stationCleared','stationApproach','stationTouchdown','stationTouchdown',
  'stationParked','stationLaunch','stationGo','stationGo',...(team===1?[]:['stationClear'])])
 const go=events.filter(e=>e.type==='stationGo')
 const at=type=>events.find(e=>e.type===type).tick
 assert.equal(at('stationCleared')-at('stationInbound'),stationCall.reply*60)
 assert(at('stationCleared')<=at('stationApproach'))
 assert(events.find(e=>e.type==='stationCleared').relay>=1&&events.find(e=>e.type==='stationCleared').relay<=10)
 assert.equal(go[0].tick-at('stationLaunch'),240)
 assert.equal(go[0].tick-events.find(e=>e.type==='stationParked').tick,(team===1?31:38)*60)
 assert.equal(go[1].tick-go[0].tick,240)
 assert(flight.every(f=>f.mode==='bay'&&f.sorties===1&&!f.visit))
 assert.equal(JSON.stringify(w),JSON.stringify(replay))
}
console.log('Caernarvon calls at',calls.join(', '),'units ·')
console.log('Caernarvon landing, deck hold, staggered release, recall, recovery and replay passed')
