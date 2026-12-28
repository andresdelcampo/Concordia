import {jumpTime,jumpAt} from './traffic.js'
import {detection} from './reactor.js'

// Kilrathi raiders cross each system on a repeating schedule, sampled from the
// world clock like the civilian lanes. They jump in, pass high above the ship
// lanes and jump out again. There is no combat yet, so nobody opens fire.
//
// Lengths from the Wing Commander II playguide, at Concordia's scale: 855 m is
// 434 units. A fighter's length runs nose to tail, not across the wings.
const scale=434/855
export const kilrathi={
 sartha:{name:'Sartha',kind:'light fighter',length:8.3*scale},
 drakhri:{name:'Drakhri',kind:'medium fighter',length:11.7*scale},
 jalkehi:{name:'Jalkehi',kind:'heavy fighter',length:25.2*scale},
 grikath:{name:'Grikath',kind:'heavy fighter',length:17.7*scale},
 dorkathi:{name:'Dorkathi',kind:'transport',length:95*scale,capital:true},
 kamekh:{name:'Kamekh',kind:'corvette',length:135*scale,capital:true},
 ralatha:{name:'Ralatha',kind:'destroyer',length:394.2*scale,capital:true},
 fralthra:{name:'Fralthra',kind:'cruiser',length:612*scale,capital:true}
}
// The capital ship leads; its fighters hold pairs on either side.
export const warbands=[
 ['kamekh','sartha','sartha','drakhri','drakhri'],
 ['ralatha','sartha','sartha','jalkehi','jalkehi'],
 ['dorkathi','drakhri','drakhri','sartha','sartha'],
 ['fralthra','grikath','grikath','drakhri','drakhri']
]
// Seconds: first arrival, time in the system, and the whole cycle.
export const arrives=20,stays=340,cycle=400
const speed=24,altitude=430,passing=650

// Everything in the current warband, gone or not, or nothing between raids.
export function warband(s){
 if(s.model!==1)return []
 const i=s.system??0,t=(s.sectorTick??0)/60-arrives
 if(t<0)return []
 const n=Math.floor(t/cycle),age=t-n*cycle
 if(age>=stays)return []
 const types=warbands[(n+i)%warbands.length]
 // A straight run that passes to one side of the middle of the system.
 const h=(i*67+n*137+38)%360,a=h*Math.PI/180,fx=Math.sin(a),fz=-Math.cos(a)
 const along=speed*(age-stays/2),side=n%2?-passing:passing
 const lead=kilrathi[types[0]]
 const x0=fx*along-fz*side,z0=fz*along+fx*side
 // The whole group rides the capital ship's jump.
 const base={x:x0,y:altitude,z:z0,h}
 if(age<2*jumpTime)jumpAt(base,age/jumpTime-1,lead.length,true)
 else if(age>=stays-2*jumpTime)jumpAt(base,(age-stays)/jumpTime+1,lead.length,false)
 const dx=base.x-x0,dz=base.z-z0
 return types.map((type,j)=>{
  const {name,kind,length,capital=false}=kilrathi[type]
  const ship={type,name:'Kilrathi '+name+(capital?'':' '+((j+1)%2+1)),kind,length,capital,hostile:true,tag:name[0]+(capital?'':(j+1)%2+1),h,bank:0,pitch:0}
  if(!j)return {...ship,...base,vx:fx*speed,vy:0,vz:fz*speed}
  // Fighters weave gently around their slots. Pairs one and two fly opposite sides.
  const flank=j<3?1:-1,wing=(j-1)%2
  const w=.23+.03*flank,p=age*w+j*.45+(flank>0?0:2),reach=9
  const right=flank*(lead.length*.42+20+wing*17)+reach*Math.sin(p)
  const ahead=lead.length*(flank>0?.3:-.12)-wing*15,rise=8*flank+wing*4+3*Math.sin(p*.7)
  const drift=reach*w*Math.cos(p),climb=2.1*w*Math.cos(p*.7)
  return {...ship,x:x0+dx+fx*ahead-fz*right,y:altitude+rise,z:z0+dz+fz*ahead+fx*right,
   vx:fx*speed-fz*drift,vy:climb,vz:fz*speed+fx*drift,
   h:(h+Math.atan2(drift,speed)*180/Math.PI+360)%360,
   pitch:Math.atan2(climb,speed)*180/Math.PI,bank:-13*Math.sin(p),
   gone:base.gone,flash:0}
 })
}
export const raiders=s=>warband(s).filter(a=>!a.gone)
// What Concordia's sensors can see of them.
export const detectedRaiders=s=>raiders(s).filter(a=>Math.hypot(a.x-s.x,a.z-s.z)<=detection(s))
