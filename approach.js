import {runway} from './deck.js'
// Carrier-local recovery geometry. `axis` is the direction of flight along Z:
// Concordia takes returns over the bow.
// Waiting fighters fly a banked parked orbit, stacked by row. Its inner edge
// runs parallel to the approach, so a cleared pilot simply rolls out onto it.
export const axis=1
const inner=44,lead=165,floor=46,step=36
// A damaged lead limps on patrol and saves its remaining thrust for the recovery.
export const limpSpeed=[57,92]
export const orbitRadius=140,approachSpeed=133,turnLimit=58
export const gate=a=>[runway(a.stand??a.i)*22.5,10,-222]
// Vector field in the carrier frame. Far away it points at the orbit, then it
// bends into the tangent. Returns a unit heading, the altitude of
// the stack and the curvature of the track.
export function parkedOrbit(a,[x,,z],pace=1){
 const side=a.i%2?1:-1
 const radius=a.fault?110:orbitRadius/pace
 const rx=x-side*(inner+radius),rz=z-(gate(a)[2]-axis*lead)
 const d=Math.max(1,Math.hypot(rx,rz)),q=-side*axis
 const beta=Math.atan((d-radius)/(radius*.4)),c=Math.cos(beta)/d,b=Math.sin(beta)/d
 return [-rz*q*c-rx*b,floor+step*Math.floor(a.i/2),rx*q*c-rz*b,
  q/radius*Math.max(0,1-Math.abs(d-radius)/(radius*.6))]
}

// Angle still to fly before the turn onto final, and how much wider or tighter
// the orbit has to be to get there just as the lane opens. Only the pilot who needs the smallest correction
// adjusts, so the rest of the stack keeps an even speed.
const turnIn=.5,finalTime=1.7
function correction(a,[x,,z],opens){
 const side=a.i%2?1:-1
 const rx=x-side*(inner+orbitRadius),rz=z-(gate(a)[2]-axis*lead)
 if(Math.hypot(rx,rz)>orbitRadius*1.5)return null
 const q=-side*axis,angle=Math.atan2(rz,rx)*q,goal=Math.atan2(0,-side)*q-turnIn
 const turn=2*Math.PI,togo=((goal-angle)%turn+turn)%turn
 const lap=approachSpeed/orbitRadius*Math.max(.1,opens-finalTime)
 const laps=Math.max(0,Math.round((lap-togo)/turn))
 return (togo+laps*turn)/lap
}
// A fighter under the ALS count always adjusts, to turn in on the "mark".
export const turnsIn=(a,p,seconds)=>{
 const pace=correction(a,p,seconds+finalTime)
 return pace!==null&&pace>=.7&&pace<=1.03
}
export function orbitPace(a,p,craft,opens,s,rad){
 const linked=a.deck.als!==undefined
 if(linked)opens=a.deck.als/60+finalTime
 if(!Number.isFinite(opens)||opens<1.5||a.deck.wave>opens*60)return 1
 const mine=correction(a,p,opens)
 if(mine===null)return 1
 const c=Math.cos(s.h*rad),b=Math.sin(s.h*rad)
 for(const f of craft){
  if(linked)break
  if(f===a||f.mode!=='return'||f.final||f.fault||f.deck.als!==undefined||f.deck.wave>opens*60)continue
  const x=f.x-s.x,z=f.z-s.z,other=correction(f,[x*c+z*b,f.y,z*c-x*b],opens)
  if(other!==null&&(Math.abs(other-1)<Math.abs(mine-1)||other===mine&&f.i<a.i))return 1
 }
 return Math.max(.7,Math.min(1.03,mine))
}

// Hermite curve from the present position and course to the gate.
function point({from,out,to,into},w){
 const w2=w*w,w3=w2*w
 return from.map((p,i)=>(2*w3-3*w2+1)*p+(w3-2*w2+w)*out[i]+(3*w2-2*w3)*to[i]+(w3-w2)*into[i])
}
function slope({from,out,to,into},w){
 const w2=w*w
 return from.map((p,i)=>6*(w2-w)*(p-to[i])+(3*w2-4*w+1)*out[i]+(3*w2-2*w)*into[i])
}
// A final is offered only if it can be flown without a hard turn or a steep
// descent. Speed falls at a constant rate from here to the gate.
export function planFinal(from,v,to,axis,exit,limping){
 const speed=Math.hypot(...v),ahead=(to[2]-from[2])*axis
 if(speed<(limping?30:exit)||ahead<70||v[2]*axis<speed*.2)return null
 const reach=Math.hypot(...to.map((q,i)=>q-from[i]))
 if(reach>520)return null
 const f={from,out:v.map(c=>c/speed*reach),to,into:[0,0,axis*reach]}
 const n=20
 let length=0,last=from,course
 for(let i=1;i<=n;i++){
  const p=point(f,i/n),part=Math.hypot(...p.map((c,j)=>c-last[j])),d=p.map((c,j)=>c-last[j])
  const next=Math.atan2(d[0],d[2]*axis)
  if(Math.abs(d[1])>part*.62)return null
  if(course!==undefined&&Math.abs(next-course)*180/Math.PI*speed>turnLimit*part)return null
  course=next;last=p;length+=part
 }
 const end=Math.min(exit,speed*.96)
 const seconds=2*length/(speed+end)
 return {...f,w:0,length,speed,end,brake:(speed*speed-end*end)/(2*length),seconds,left:seconds}
}
// Compare the planned descent with another pilot holding the present turn.
export function crosses(f,p,v,turn){
 const pace=Math.hypot(v[0],v[2]),course=Math.atan2(v[0],-v[2]),dt=.2
 let [x,y,z]=p
 for(let t=0;t<=f.seconds;t+=dt){
  const at=point(f,Math.min(1,(f.speed*t-f.brake*t*t/2)/f.length))
  if(Math.hypot(at[0]-x,at[1]-y,at[2]-z)<31)return true
  const h=course+turn*(t+dt/2)
  x+=pace*Math.sin(h)*dt;y+=v[1]*dt;z-=pace*Math.cos(h)*dt
 }
 return false
}
// Advance one tick. Returns the pose, or the time flown past the gate.
export function flyFinal(f,dt){
 f.speed=Math.max(f.end,f.speed-f.brake*dt);f.left=Math.max(0,f.left-dt)
 // Midpoint step along the curve keeps the ground speed equal to f.speed.
 const half=f.w+f.speed*dt/2/Math.hypot(...slope(f,f.w))
 f.w+=f.speed*dt/Math.hypot(...slope(f,Math.min(1,half)))
 const over=f.w>=1?(f.w-1)*Math.hypot(...f.into)/f.speed:null
 const w=Math.min(1,f.w),d=slope(f,w)
 return {over,at:point(f,w),yaw:Math.atan2(d[0],-d[2])*180/Math.PI,pitch:Math.atan2(d[1],Math.hypot(d[0],d[2]))*180/Math.PI}
}
