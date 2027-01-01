import {fit,condemn,clearLane} from './combat.js'
import {dice} from './dogfight.js'
import {hulls,within} from './avoid.js'
import {aimed,muzzle,release,standDown,cannonName,charge,least,recharge,repair} from './ptc.js'

// Firing the Phase-Transit Cannon: bow onto the target, charge, shoot.
const rad=Math.PI/180,hz=60,wrap=h=>(h%360+360)%360
const range=(a,b)=>Math.hypot(a.x-b.x,(a.y??0)-(b.y??0),a.z-b.z)
const boltSpeed=900,patience=75*hz,unreliable=.12

export function runCannon(s,craft,emit){
 const p=s.ptc,t=s.sectorTick
 if(p?.phase!=='charge')return
 const aim=aimed(s)
 if(s.jump||!aim||t-p.since>patience){standDown(s,t);emit('ptcStandDown',s.id);return}
 const {group,b}=aim,from=muzzle(s)
 // Lead the target by the time that the bolt takes to get there.
 const k=Math.hypot(b.x-from[0],b.y-from[1],b.z-from[2])/boltSpeed
 const to=[b.x+(b.vx??0)*k,b.y+(b.vy??0)*k,b.z+(b.vz??0)*k]
 // Orders given to the helm meanwhile are carried out afterwards.
 if(s.target!=null){p.back.target=s.target;s.target=null}
 else if(s.order!==p.set){p.back.order=s.order;p.back.target=null}
 const course=wrap(Math.atan2(to[0]-s.x,s.z-to[2])/rad)
 s.order=p.set=+course.toFixed(3)
 const off=Math.abs((course-s.h+540)%360-180)
 // The bow comes round first: a charged bore is not something to swing about.
 if(off<25&&p.charge<charge){
  p.charge++
  s.reactor.weapons=Math.max(0,s.reactor.weapons-least/charge)
  s.heat=Math.min(97,s.heat+.022)
  if(p.charge===1){
   group.effects.push({born:t,to:from,hum:true,life:2,duration:2})
   emit('ptcCharging',s.id,cannonName(b))
  }
 }
 if(p.charge<charge||off>1.2)return
 // Nobody of ours may be in the line of fire.
 const a={x:from[0],y:from[1],z:from[2]},d=range(a,b)
 if(!clearLane(a,{x:to[0],y:to[1],z:to[2]},craft))return
 for(const o of hulls(s))if(o.ship!==s&&o.ship!==b&&!o.ship.hostile){
  const u=((o.ship.x-a.x)*(to[0]-a.x)+((o.ship.y??0)-a.y)*(to[1]-a.y)+(o.ship.z-a.z)*(to[2]-a.z))/(d*d)
  if(u>0&&u<1&&[-.2,-.1,0,.1,.2].some(w=>within(o.ship,from.map((v,i)=>v+(u+w*200/d)*(to[i]-v)))))return
 }
 p.shots++
 s.reactor.weapons=0
 if(dice(t,p.shots)<unreliable){
  s.heat=Math.max(98,s.heat)
  group.effects.push({born:t,to:from,spark:true,size:26,life:20,duration:20})
  release(s,t+repair,true)
  emit('ptcFault',s.id)
  return
 }
 const duration=Math.max(20,Math.round(d/boltSpeed*hz))
 group.effects.push({born:t,from,to,ptc:true,target:p.target.n,life:duration,duration})
 s.heat=Math.max(88,s.heat)
 release(s,t+recharge)
 emit('ptcFired',s.id,cannonName(b))
}
// The bolt arrives.
export function strikeHome(group,e,t){
 const b=group.ships[e.target]
 if(!b||!fit(b)||Math.hypot(b.x-e.to[0],b.y-e.to[1],b.z-e.to[2])>b.length*.6+20)return
 // A starbase is too big to die of one bolt.
 b.armor=b.base?Math.max(0,b.armor-900):0
 b.shield=0
 if(!b.armor)condemn(b,t,'carrier')
 b.pierced=e.from
 group.effects.push({born:t,to:e.to,impact:true,life:84,duration:84,from:e.from,launch:e.born,on:e.target,ptcHit:true})
}
