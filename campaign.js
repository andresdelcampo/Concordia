import {detection} from './reactor.js'
import {flashTicks} from './systems.js'
import {traffic,jumpAt} from './traffic.js'
export const kps=v=>Math.round(v*2.083)
// Type 3 is a retired slot, kept so saved wings keep their type numbers.
export const types=['Rapier','Sabre','Ferret',null,'Broadsword','Epee']
export const pilots=[
 ['Rhalgha nar Hhallas','Hobbes'],['Mariko Tanaka','Spirit'],['Dirk Wright','Stingray'],
 ['Zachary Colson','Jazz'],['Etienne Montclair','Doomsday'],['Ross Baldwin','Downtown'],
 ['Elizabeth Norwood','Shadow'],['Christopher Blair','Maverick']
]
export function identify(p){
 const [name,callsign]=pilots[Number(p.id.split('/').at(-1))-1]??['Relief pilot','Reserve']
 Object.assign(p,{name,callsign})
 return p
}
export const commandStaff={fleet:'Admiral Sir Geoffrey Tolwyn',flight:'Col. Jeannette “Angel” Devereaux',deck:'CPO Janet “Sparks” McCullough',communications:'Major Edmond'}

export const wingOrders=['Break and attack','Keep formation','Form on my wing','Attack my target','Help me out here','Return to base','Keep radio silence','Broadcast freely','Damage report']
export const escorts=[
 {name:'TCS Gettysburg',kind:'cruiser',code:'GB',dx:-880,dz:445,y:108},
 {name:'TCS William Tell',kind:'destroyer',code:'WT',dx:760,dz:220,y:-94},
 {name:'TCS Hector',kind:'destroyer',code:'HC',dx:240,dz:-990,y:96}
]
function stations(s){
 const angle=s.h*Math.PI/180,c=Math.cos(angle),b=Math.sin(angle)
 return escorts.map(a=>({x:s.x+a.dx*c-a.dz*b,z:s.z+a.dx*b+a.dz*c,h:s.h,vx:s.vx,vz:s.vz}))
}
// Keep formation slots stable across detachments and saved patrols.
export function screenGroup(s,includeGates=false){
 if(s.model!==1)return []
 return (s.escorts??stations(s)).map((a,i)=>{
  const ship={...a,...escorts[i]}
  if(a.transition!=null){
   const age=(s.sectorTick-a.transition)/flashTicks
   if(age<2)jumpAt(ship,age-1,i===0?240:150,!a.detached)
   else ship.gone=a.detached
  }
  return ship
 }).filter(a=>!a.gone||includeGates&&a.jump)
}
export function detectedTraffic(s){
 const escort=s.routes?.some(r=>!r.reason&&r.task==='supply'&&r.leg>0)
 return traffic(s).filter(a=>!a.gone&&(escort&&a.armor!=null||Math.hypot(a.x-s.x,a.z-s.z)<=detection(s)))
}
export function localTraffic(s,craft){
 return [...screenGroup(s),...craft.filter(a=>a.mode!=='bay'&&a.mode!=='away'),
  ...detectedTraffic(s)]
}
export function flyEscorts(s,dt){
 if(s.model!==1){delete s.escorts;return}
 const targets=stations(s)
 s.escorts??=targets.map(a=>({...a}))
 // William Tell stays on guard. Hector covers surveys, strikes and supply
 // runs, and Gettysburg reinforces the convoy until handover.
 const task=s.routes?.find(r=>r.assignment)?.assignment
 const supply=task==='supply'
 const assigned=[supply||s.routes?.some(r=>r.cruiser&&(!r.reason||r.visit)),true,supply||['survey','strike','defend','rescue'].includes(task)]
 // Match the translating and rotating station, damping position error independently.
 for(const [i,a] of s.escorts.entries()){
  const detach=!!s.fleet?.active&&!assigned[i]
  if(!s.jump&&detach!==!!a.detached&&
     (a.transition==null||s.sectorTick-a.transition>=2*flashTicks)){
   a.detached=detach
   a.transition=s.sectorTick
  }
  const t=targets[i],omega=s.rate*Math.PI/180,tau=i===0?3:2
  const vx=s.vx-omega*(t.z-s.z)+(t.x-a.x)/tau
  const vz=s.vz+omega*(t.x-s.x)+(t.z-a.z)/tau
  const gain=dt*2/tau
  a.vx+=(vx-a.vx)*gain;a.vz+=(vz-a.vz)*gain
  a.x+=a.vx*dt;a.z+=a.vz*dt
  const heading=Math.hypot(a.vx,a.vz)>1?Math.atan2(a.vx,-a.vz)*180/Math.PI:s.h
  const delta=(heading-a.h+540)%360-180
  a.h=(a.h+Math.max(-12,Math.min(12,delta))*dt+360)%360
 }
}
