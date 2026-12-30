import assert from 'node:assert/strict'
import {fresh,step,command,complement} from './sim.js'
import {hulls,depthIn,clearCourse} from './avoid.js'
import {warband} from './warband.js'

// Fighters go around, over or under capital ships, and capital ships keep
// their distance. Battles last long enough to watch, and most shots miss.
const fights=[]
let shots=0,strays=0
function fly(label,setup,seconds){
 const w=fresh(),s=w.ships[0],craft=complement(w,s.id),seen=new Map()
 setup(w,s)
 for(let i=0;i<60*seconds;i++){
  step(w)
  for(const g of [s.skirmish,s.raid]){
   if(!g)continue
   if(!seen.has(g))seen.set(g,{label,foes:g.ships.length,first:null,last:null,done:false})
   const f=seen.get(g)
   for(const e of g.effects){
    if(e.stray&&e.life===e.duration)strays++
    if(e.born!==w.tick||!e.mounts||e.defense||e.torpedo||e.shell)continue
    f.first??=w.tick;f.last=w.tick;shots++
   }
   f.done=g.kills===g.ships.length
  }
  const foes=warband(s).filter(a=>!a.gone&&!a.destroyed&&!a.jump)
  if(!foes.length)continue
  const field=hulls(s)
  for(const a of [...foes,...craft.filter(a=>a.mode==='patrol'&&a.u>1.6)])for(const o of field){
   if(o.ship===a||o.ship.name&&o.ship.name===a.name)continue
   assert(depthIn(o,a)>1,label+': '+(a.name??a.id)+' inside '+(o.ship.name??o.ship.id)+' at '+w.tick)
   if(a.capital&&o.ship.kind!=='station')
    assert(Math.hypot(a.x-o.ship.x,a.y-(o.ship.y??0),a.z-o.ship.z)>o.size[1]+20,label+': capital ships overlap')
  }
 }
 fights.push(...[...seen.values()].filter(f=>f.first!=null))
}
for(const system of [0,2,4])fly('nav '+system,(w,s)=>{s.system=system;command(w,'cv',{type:'navPatrol'})},130)
for(const system of [0,3])fly('convoy '+system,(w,s)=>{s.system=system;command(w,'cv',{type:'fleet',value:true})},190)
for(const index of [0,1,4,7,11])fly('raid '+index,(w,s)=>{
 command(w,'cv',{type:'patrol'})
 for(let i=0;i<1800;i++)step(w)
 s.spawnIndex=index
 command(w,'cv',{type:'spawnKilrathi'})
},75)
const won=fights.filter(f=>f.done).map(f=>(f.last-f.first)/60).sort((a,b)=>a-b)
assert(won.length>=6)
assert(won[won.length>>1]>20,'median fight '+won[won.length>>1])
assert(strays/shots>.4&&strays/shots<.9,'missed '+strays/shots)

// Head on at a cruiser, a fighter has to leave the collision course.
{
 const cruiser={type:'fralthra',x:0,y:0,z:0,h:0,vx:0,vy:0,vz:0}
 const [o]=hulls({system:0,sectorTick:0,model:0,raid:{system:0,ships:[{...cruiser,capital:true}]}}).filter(o=>o.ship.type)
 const a={x:0,y:5,z:380,vx:0,vy:0,vz:-110}
 const [x,y,z]=clearCourse(a,[0,0,-110],[o])
 assert(Math.abs(Math.hypot(x,y,z)-110)<.01&&y>40)
 assert.deepEqual(clearCourse({...a,x:600},[0,0,-110],[o]),[0,0,-110])
}
console.log('Hull clearance passed. Fights won in',won.map(v=>Math.round(v)).join(', '),'s,',Math.round(100*strays/shots)+'% of volleys missed')
