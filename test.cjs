const assert=require('node:assert/strict')

async function test(){
const {fresh,addCarrier,advance,command,complement,restore,step}=await import('./sim.js')
function order(w,type,value,id='cv',system){
 assert.equal(command(w,id,{type,value,system}),true)
}
for(const power of [[4,3,3],[6,3,1],[1,3,6],[3,1,6]]){
 const w=fresh(),craft=complement(w,'cv')
 w.ships[0].power=power
 order(w,'patrol')
 advance(w,52);assert(craft.every(a=>a.mode==='patrol'))
 order(w,'recover');order(w,'heading',130);order(w,'speed',48)
 advance(w,75);assert(craft.every(a=>a.mode==='bay'&&a.sorties===1))
 const survey=fresh()
 survey.ships[0].power=power
 for(let i=0;i<3;i++){
  order(survey,'navigate',i);advance(survey,1100)
  assert.equal(survey.scans[i],1);assert.equal(survey.ships[0].target,null)
 }
 console.log(power,'launch, recovery, navigation and survey passed')
}
// Concordia is the only carrier: the carrier switch is gone.
assert.equal(command(fresh(),'cv',{type:'model',value:0}),false)

const multi=fresh(),other=addCarrier(multi,'second')
const flight=complement(multi,'second'),lead=flight[0]
order(multi,'heading',90,other.id)
order(multi,'patrol',null,lead.id)
order(multi,'patrol',null,flight[1].id)
multi.ships.reverse()
const {railStop,railRelease,launchEnd,preflight}=await import('./deck.js')
advance(multi,preflight/60+1+launchEnd)
assert(other.x>0)
assert(complement(multi,'cv').every(a=>a.mode==='bay'))
assert.equal(lead.mode,'patrol')
assert(Math.hypot(lead.vx,lead.vy,lead.vz)>0)
order(multi,'recover',null,lead.id)
advance(multi,45)
assert.equal(lead.mode,'bay')
assert.equal(flight[1].mode,'patrol')
order(multi,'patrol',null,lead.id)
advance(multi,preflight/60+1+launchEnd)
assert.equal(lead.mode,'patrol')
assert.equal(lead.sorties,1)
assert.equal(lead,complement(multi,other.id)[0])

const w=fresh()
order(w,'navigate',1)
order(w,'power',1,'cv',0)
assert.deepEqual(w.ships[0].power,[5,2,3])
const before=JSON.stringify(w)
for(const [id,type,value] of [['missing','patrol'],['cv/1','speed',2],['cv','navigate',3],
 ['cv','heading',NaN],['cv','power',2],['cv','model',1],['cv','speed',49]]){
 assert.equal(command(w,id,{type,value,system:0}),false)
}
advance(w,20,0)
assert.equal(JSON.stringify(w),before)
order(w,'speed',20)
assert.equal(w.ships[0].target,null)
order(w,'patrol')
advance(w,preflight/60+.125)
assert.equal(complement(w,'cv')[0].mode,'launch')
const copy=restore(JSON.stringify(w)),events=[],replay=[]
advance(w,5,8,e=>events.push(e))
for(let i=0;i<400;i++)advance(copy,.1,1,e=>replay.push(e))
assert.deepEqual(copy,w)
assert.deepEqual(events,replay)
assert.equal(events.filter(e=>e.type==='departed').length,5)

const legacy={t:10,x:42,z:0,vx:0,vz:-14,h:0,order:0,rate:0,speed:24,
 power:[4,3,3],heat:23,wing:true,delay:0,scans:[.1,0,0],target:1,model:1,
 craft:Array.from({length:6},(_,i)=>({mode:i?'bay':'patrol',i,u:1,x:80,y:3,z:-50}))}
const loaded=restore(JSON.stringify(legacy))
assert.equal(loaded.tick,600)
assert.equal(loaded.ships[0].target,1)
assert.equal(loaded.ships[1].x,80)
assert.equal(loaded.scans[0],.1)
advance(loaded,52)
assert(complement(loaded,'cv').every(a=>a.mode==='patrol'))
assert.equal(restore(JSON.stringify({...legacy,model:0})).ships[0].model,1)
assert.throws(()=>restore(JSON.stringify({...legacy,model:5})))
// A patrol saved aboard a retired hull resumes on Concordia's deck.
const retired=fresh(),aboard=retired.ships[0]
order(retired,'patrol');advance(retired,preflight/60+3)
order(retired,'recover');advance(retired,20)
aboard.model=2
for(const a of complement(retired,'cv'))if(a.mode==='return')a.mode='descend'
const moved=restore(JSON.stringify(retired))
assert.equal(moved.ships[0].model,1)
assert(complement(moved,'cv').every(a=>['bay','patrol','return'].includes(a.mode)))
advance(moved,120)
assert(complement(moved,'cv').every(a=>a.mode==='bay'))
assert.throws(()=>restore(JSON.stringify({...loaded,ships:loaded.ships.slice(1)})))
console.log('Independent orders, repeat sorties, command validation, fixed ticks and save migration passed')
// Track a complete cycle in a turning carrier's frame. A queued fighter
// must remain separated even when the deck stays occupied for several seconds.
{
 const w=fresh(),craft=complement(w,'cv')
 order(w,'patrol')
 let queued=0,banked=false,checkedSave=false
 for(let tick=0;tick<115*60;tick++){
  if(tick===42*60){order(w,"recover");order(w,"heading",125)}
  const before=craft.map(({h,pitch,x,y,z})=>({h,pitch,x,y,z}))
  step(w)
  const waiting=craft.filter(a=>a.mode==='return'&&a.u>10)
  queued=Math.max(queued,waiting.length)
  for(const a of waiting)for(const b of waiting){
   if(a!==b)assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>25)
  }
  for(const a of craft){
   const b=before[a.i]
   assert(Math.abs((a.h-b.h+540)%360-180)<1.61)
   assert(Math.abs(a.pitch-b.pitch)<1)
   assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<5)
   if(Math.abs(a.bank)>8)banked=true
   if(!checkedSave&&a.mode==='land'&&a.u>3){
    const copy=restore(JSON.stringify(w))
    const reference=structuredClone(w)
    advance(copy,6);advance(reference,6)
    assert.deepEqual(copy,reference)
    checkedSave=true
   }
  }
 }
 assert(queued>=2&&banked&&checkedSave&&craft.every(a=>a.sorties===1))
}
console.log('Smooth turns, separated holding stations and mid-landing replay passed')

// Measure speed relative to Concordia, including both rows and both rails.
const run=fresh(),carrier=run.ships[0],planes=complement(run,'cv')
const {stand,launchMark}=await import('./flight.js')
const held=planes.map(()=>0)
order(run,'patrol')
const speeds=planes.map(()=>0),crossed=new Set()
for(let tick=0;tick<50*60;tick++){
 const previous=planes.map(a=>a.z-carrier.z)
 step(run)
 for(const a of planes){
  if(a.mode!=='launch'||a.u<railStop-1e-9)continue
  const z=a.z-carrier.z,speed=(previous[a.i]-z)*60
  if(a.u<=railRelease+1e-9){
   const [,y0]=stand(a.stand,a.type)
   assert(Math.abs(z-launchMark(a.stand))<1e-6&&Math.abs(a.y-y0)<1e-6)
   assert(Math.abs(Math.abs(a.x)-22.5)<1e-6)
   held[a.i]++
   continue
  }
  assert(speed>speeds[a.i])
  if(!speeds[a.i]){
   const acceleration=2*speed/60/(a.u-railRelease)**2
   assert(acceleration>65&&acceleration<80)
  }
  speeds[a.i]=speed
  if(previous[a.i]>=49&&z<49){
   // The front row has only 4.32 units to accelerate before the shield.
   const minimum=launchMark(a.stand)<60?20:38
   assert(speed>minimum&&Math.abs(Math.abs(a.x)-22.5)<.001)
   crossed.add(a.i)
  }
 }
}
assert.equal(crossed.size,6)
assert(held.every(ticks=>ticks>=Math.floor((railRelease-railStop)*60)))
console.log('All six fighters accelerate from alignment through the shield')

// A landing only ever slows down, from the turn onto final to the stop on the
// rail, and free flight never pivots on the spot. Checked in a straight
// line and under a hard turn.
for(const heading of [0,125]){
 const w=fresh(),s=w.ships[0],craft=complement(w,'cv')
 order(w,"patrol");advance(w,42)
 order(w,'recover');order(w,'heading',heading)
 const speed=craft.map(()=>null),rolled=new Set()
 const stop=4.37
 for(let tick=0;tick<95*60;tick++){
  const before=craft.map(a=>a.h)
  step(w)
  for(const a of craft){
   const x=a.x-s.x,z=a.z-s.z,turn=s.rate*Math.PI/180
   const v=Math.hypot(a.vx-s.vx+z*turn,a.vy,a.vz-s.vz-x*turn)
   if(a.mode==='return'){
    const rate=Math.abs((a.h-before[a.i]+540)%360-180)*60
    const pace=Math.hypot(a.vx-s.vx,a.vz-s.vz)
    if(a.u>2)assert(rate<65&&pace/rate>.8,'Pivot '+a.id+' '+rate+' at '+pace)
   }
   if(!a.final&&!(a.mode==='land'&&a.u<stop-.02)){speed[a.i]=null;continue}
   if(speed[a.i]!==null)assert(v<speed[a.i]+.35,'Accelerating '+[a.id,a.mode,a.u,speed[a.i],v])
   speed[a.i]=v
   if(a.mode==='land')rolled.add(a.i)
  }
 }
 assert.equal(rolled.size,6)
}
console.log('Every landing decelerates from the final turn to the stop, without pivots')

const patrol=fresh(),cv=patrol.ships[0],wing=complement(patrol,'cv')
assert.equal(cv.model,1)
const roster=wing.map(a=>a.pilot.id)
assert.equal(new Set(roster).size,6)
cv.ops.automatic=false // isolate the original uninterrupted rotation contract
patrol.ships.reverse()
order(patrol,'watch')
order(patrol,'heading',140)
let resumed,overlap=false
const changes=[]
// Allow ten complete rotations including the longer rail run and cockpit entry.
for(let tick=0;tick<680*60;tick++){
 step(patrol,e=>{if(e.type==='onStation')changes.push(e.id)})
 if(resumed)step(resumed)
 const airborne=wing.filter(a=>a.mode==='patrol')
 if(changes.length)assert(airborne.length>=2)
 if(airborne.length===4)overlap=true
 const busy=wing.filter(a=>a.mode==='land'||a.mode==='launch'&&a.u<launchEnd-.6)
 assert(busy.length<=2)
 // Only a pair shares the deck, launching or landing side by side.
 if(busy.length===2){
  assert(busy.every(a=>a.mode===busy[0].mode))
  assert.equal(busy[0].i^1,busy[1].i)
  if(busy[0].mode==='launch')assert(Math.abs(busy[0].u-busy[1].u)<=1)
 }
 for(const a of wing){
  assert.equal(a.pilot.id,roster[a.i])
  assert.equal(a.pilot.sorties,a.sorties)
  assert.equal(a.pilot.available,a.mode==='bay'&&!a.turnaround)
 }
 if(!resumed&&cv.watch.active===0&&cv.watch.relief===1&&wing[3].mode==='launch'){
  resumed=restore(JSON.stringify(patrol))
 }
}
assert.deepEqual(changes,Array.from({length:11},(_,i)=>'cv/'+(1+2*(i%3))))
assert.equal(cv.watch.rotations,10)
assert(wing.every(a=>a.sorties>=2)&&overlap)
assert.deepEqual(patrol,resumed)
order(patrol,'recover')
advance(patrol,60)
assert.equal(cv.watch,null)
assert(wing.every(a=>a.mode==='bay'&&a.pilot.available))

const early=fresh(),crew=complement(early,'cv')
order(early,'watch');advance(early,preflight/60+.5)
assert.equal(crew[0].mode,'launch')
order(early,'recallPair',0)
assert.equal(crew[1].mission,'recover')
// The ALS countdown follows the clearance after a short pause.
advance(early,40)
assert.equal(crew[0].sorties,1)
assert.equal(crew[1].sorties,0)
assert.equal(early.ships[0].watch.active,1)
order(early,'recover')
advance(early,60)
crew[0].pilot.available=false
order(early,'patrol',null,crew[0].id)
advance(early,10)
assert.equal(crew[0].mode,'bay')
order(early,'recover')
order(early,'watch');advance(early,29.5)
assert.equal(early.ships[0].watch.active,1)
assert.equal(crew[0].mode,'bay')
order(early,'recover')
while(crew[2].mode!=='bay'&&early.tick<180*60)step(early)
assert.equal(crew[2].turnaround,720)
order(early,'patrol',null,crew[2].id)
advance(early,11)
assert.equal(crew[2].mode,'bay')
advance(early,preflight/60+2+launchEnd)
assert.equal(crew[2].mode,'patrol')
const old=JSON.parse(JSON.stringify(early))
old.version=2
for(const a of old.ships){delete a.pilot;delete a.watch;delete a.turnaround}
assert.deepEqual(complement(restore(JSON.stringify(old)),'cv').map(a=>a.pilot.id),roster)
crew[0].pilot.id=crew[1].pilot.id
assert.throws(()=>restore(JSON.stringify(early)))
console.log('Ten minutes of watch rotations, coverage, pilot identity, launch recall, turnaround and relief replay passed')

const deck=fresh(),pilot=complement(deck,'cv')[0],eventsOnDeck=[]
order(deck,'patrol',null,pilot.id)
advance(deck,3,1,e=>eventsOnDeck.push(e.type))
assert.deepEqual(eventsOnDeck,['walkout','boarding'])
const boarding=restore(JSON.stringify(deck))
order(deck,'recover',null,pilot.id)
advance(deck,5)
assert.equal(pilot.deck.prep,0)
assert.equal(pilot.sorties,0)
assert.equal(pilot.pilot.available,true)
advance(boarding,preflight/60-3+.1,1,e=>eventsOnDeck.push(e.type))
assert.deepEqual(eventsOnDeck,['walkout','boarding','canopy','startup','clear','departed'])
order(boarding,'recover')
advance(boarding,launchEnd+50,1,e=>{if(e.id===pilot.id)eventsOnDeck.push(e.type)})
assert.deepEqual(eventsOnDeck.slice(-6),['inbound','landing','engaged','secured','inspection','ready'])
const previous=fresh()
previous.version=3
for(const a of previous.ships)delete a.deck
assert.deepEqual(restore(JSON.stringify(previous)),fresh())
// A pair lands side by side, so a wave-off comes from a whole wing recovering.
const blocked=fresh(),flightEvents=[]
order(blocked,'patrol')
advance(blocked,60)
order(blocked,'recover')
advance(blocked,90,1,e=>flightEvents.push(e))
const wave=flightEvents.find(e=>e.type==='waveOff')
assert(wave)
assert(flightEvents.some(e=>e.id===wave.id&&e.type==='landing'&&e.tick>=wave.tick+240))
const {separation}=await import('./formation.js')
const conflict=[-1,1].map((sign,i)=>({i,mode:'patrol',x:sign*25,y:0,z:0,vx:-sign*40,vy:0,vz:0}))
const offsets=separation(conflict)
assert(offsets[0][1]>0&&offsets[1][1]===-offsets[0][1])
console.log('Boarding cancellation and replay, service, migration, wave-off and separation passed')
}
test().catch(error=>{console.error(error);process.exitCode=1})
