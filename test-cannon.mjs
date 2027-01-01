import assert from 'node:assert/strict'
import {fresh,step,command,restore} from './sim.js'
import {mark,hold,charged,muzzle} from './ptc.js'

// Pick a capital encounter and have the captain order the shot.
function battle(){
 const w=fresh(),s=w.ships[0]
 for(let i=0;i<60;i++)step(w)
 for(let n=0;n<40;n++){
  const c=JSON.parse(JSON.stringify(w)),q=c.ships[0]
  q.spawnIndex=n
  if(command(c,'cv',{type:'spawnKilrathi'})&&q.raid.ships.some(a=>a.type==='fralthra'))return c
 }
}
const order=w=>command(w,'cv',{type:'captain',value:'cannon'})
{
 const w=battle(),s=w.ships[0],seen=[]
 s.order=(s.h+40)%360;const course=s.order
 assert(order(w)&&s.ptc.phase==='charge')
 const target=s.raid.ships[s.ptc.target.n]
 let copy
 for(let i=0;i<60*70&&!target.destroyed;i++){
  step(w,e=>seen.push(e.type+(e.type==='kill'?':'+e.relay:'')))
  if(copy)step(copy)
  if(i===400)copy=restore(JSON.stringify(w))
 }
 assert(seen.includes('ptcCharging')&&seen.includes('ptcFired'),seen.join())
 assert(seen.some(e=>e.startsWith('kill:')&&/Fralthra/.test(e)),seen.join())
 assert(target.destroyed&&target.killer==='carrier')
 assert.equal(s.order,course)
 assert(s.ptc.phase==='idle'&&/cooling/i.test(hold(s)))
 assert.deepEqual(copy.ships[0].ptc,s.ptc)
 assert.deepEqual(copy.ships[0].raid.ships,s.raid.ships)
}
// Standing down gives the helm back; a flat reserve or an empty sky refuses.
{
 const w=battle(),s=w.ships[0],course=s.order
 order(w);for(let i=0;i<500;i++)step(w)
 assert(charged(s)>.1)
 assert(order(w)&&s.ptc.phase==='idle'&&s.order===course)
 s.ptc.ready=0;s.reactor.weapons=10
 assert(/reserve/.test(hold(s)))
 order(w);assert(s.ptc.phase==='idle')
 const calm=fresh();step(calm)
 assert(!mark(calm.ships[0])&&/No capital/.test(hold(calm.ships[0])))
}
// A nonsense save is dropped.
{
 const w=battle();w.ships[0].ptc={phase:'charge',charge:-4}
 assert(!restore(JSON.stringify(w)).ships[0].ptc)
}
const [x,,z]=muzzle({x:0,y:0,z:0,h:90});assert(x>200&&Math.abs(z)<1)
// Concordia and her escorts answer a cruiser with anti-matter guns. They wear
// its armour down through the phase shields but never finish it.
{
 const w=battle(),s=w.ships[0],b=s.raid.ships.find(a=>a.type==='fralthra')
 const whole=b.armor,from=new Set();let rounds=0
 for(const a of s.raid.ships)if(a!==b)a.gone=true
 for(let i=0;i<60*40;i++){
  step(w)
  for(const e of s.raid.effects)if(e.amg&&e.born===s.sectorTick){rounds++;from.add(e.by)}
  if(s.raid.effects.some(e=>e.bomber!=null))break
 }
 assert(rounds>=16&&b.armor<whole&&b.armor>whole*.34&&!b.destroyed,rounds+' rounds, armour '+b.armor)
 assert(s.raid.gunnery.enemy===s.raid.ships.indexOf(b))
}
console.log('Phase-Transit Cannon ok')
