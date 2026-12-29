import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {fresh,step,command,restore,complement} from './sim.js'
import {direct} from './director.js'
import {local} from './flight.js'

const lens=new PerspectiveCamera(45,16/9,.28,50000)
const models=Array.from({length:6},()=>new Group())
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
 for(let i=0;i<60*200;i++){
  step(w)
  const group=mission?s.skirmish:s.raid
  if(!group?.effects.length&&!shots)continue
  const cut=render(w)
  if(shots&&!cut.combat){resumed=true;break}
  assert(cut.combat&&cut.escort.startsWith(caption),cut.escort)
  if(!shots++){
   const snapshot=JSON.stringify(w)
   const pos=lens.position.clone(),q=lens.quaternion.clone()
   assert.deepEqual(render(w),cut)
   assert.equal(JSON.stringify(w),snapshot)
   assert.deepEqual(render(restore(snapshot)),cut)
   assert(lens.position.equals(pos)&&lens.quaternion.equals(q))
  }
  if(group?.effects.some(e=>e.blast)){
   assert(cut.destruction&&cut.escort.includes('destroyed'))
   flash=true
  }
  lens.updateProjectionMatrix()
  lens.updateMatrixWorld()
  const subjects=group.ships.filter(a=>!a.gone).map(a=>new Vector3().copy(a))
  for(const e of group.effects)if(e.blast)subjects.push(new Vector3().fromArray(e.to))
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
  if(type==='fleet'?s.routes.some(r=>r.task==='supply'&&r.leg===1):type==='navPatrol'?s.routes[0].phase==='enroute':w.tick>=32*60)break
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
 else assert(g.ships.some(a=>Math.hypot(a.x-pilot.x,a.z-pilot.z)<600))
 for(let i=0;i<600&&!g.exchange;i++)step(w)
 assert(g.exchange,type)
 console.log('Shortcut capital group and live engagement passed',type)
}
