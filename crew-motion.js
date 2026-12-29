import {MathUtils,Vector3} from 'three'
import {railWait,signalDuration,armDown,pointStart,pointEnd} from './deck.js'

const {lerp,clamp,smoothstep:ease}=MathUtils
const up=new Vector3(0,1,0)
export const builds=[1,.94,1.04,.92,1.02,.98]

// Face the rail from the inboard edge and point toward the bow on either side.
export function shooterStation(side,z,type){
 // Look past the swept wings of the larger airframes to see ignition.
 const aft=type===4?1.55:type===1?.9:0
 return {x:17.68*side,z:z-3.95+aft,yaw:-side*Math.PI/2,hand:-side}
}
export function shooterPose(station,t,time,id){
 const {hand}=station
 const pose=deckPose(()=>station,0,2,time,id)
 const ready=-signalDuration-railWait
 const weight=ease(t,ready-.49,ready)*(1-ease(t,.53,1.14))
 const drop=ease(t,-signalDuration,armDown)
 const duck=drop*weight,go=ease(t,pointStart,pointEnd)
 // Sweep the forearm past shoulder height, then hold beside the knee.
 // The final point travels out from below, with the elbow straightening last.
 const angle=drop*Math.PI-go*Math.PI/2
 const sweep=Math.sin(drop*Math.PI),reach=Math.sin(go*Math.PI/2)
 const arm=new Vector3(hand*(.085-.042*drop+.078*sweep+.156*reach),
  .166-.329*drop+.163*(1-Math.cos(go*Math.PI/2)),
  -.052-.05*sweep+.036*go)
 pose.launch={arm,weight,go,hand,angle,duck}
 pose.hip.y-=.052+.069*duck
 pose.hip.z=station.z-.039-.049*duck
 pose.lean+=.088*duck
 const foot=pose.foot
 pose.foot=d=>{
  const boot=foot(d)
  const front=d===hand
  boot.point.z=station.z+(front?-.179:.094)
  boot.point.x=station.x+hand*(front?-.046:.032)
  boot.yaw=station.yaw-d*(front?1.19:.32)
  return boot
 }
 return pose
}

// Leave a station facing the way out: turn over the last few steps beside
// the fighter instead of backing the whole way along the path.
export function departing(path,turn=.2){
 const at=path(1).yaw,out=path(0).yaw+Math.PI
 const away=out-Math.round((out-at)/(2*Math.PI))*2*Math.PI
 return p=>({...path(p),yaw:lerp(away,at,ease(p,1-turn,1))})
}

// Walk straight legs between deck points, easing round each corner, and end
// facing `end`. Walking back runs the same legs facing the way out.
export function route(points,end,turn=.17){
 const legs=[]
 let total=0
 for(let k=1;k<points.length;k++){
  const [ax,az]=points[k-1],[bx,bz]=points[k],l=Math.hypot(bx-ax,bz-az)
  if(l<1e-6)continue
  legs.push({ax,az,dx:(bx-ax)/l,dz:(bz-az)/l,at:total,l,yaw:Math.atan2(ax-bx,az-bz)})
  total+=l
 }
 const toward=(from,to,k)=>from+(to-from-Math.round((to-from)/(2*Math.PI))*2*Math.PI)*k
 const walk=back=>p=>{
  const d=clamp(p,0,1)*total
  let j=legs.findIndex(g=>d<=g.at+g.l)
  if(j<0)j=legs.length-1
  const g=legs[j],s=d-g.at,r=.12
  let yaw=g.yaw
  if(j>0&&s<r)yaw=toward(legs[j-1].yaw,g.yaw,.5+.5*s/r)
  else if(j<legs.length-1&&g.l-s<r)yaw=toward(g.yaw,legs[j+1].yaw,.5-.5*(g.l-s)/r)
  if(back)yaw+=Math.PI
  return {x:g.ax+g.dx*s,z:g.az+g.dz*s,yaw:toward(yaw,end,ease(p,1-turn,1))}
 }
 const path=walk(false)
 path.back=walk(true)
 path.length=total
 return path
}

// Each path is evaluated in deck space. The support boot stays at its last
// landing point until the opposite boot has taken the weight.
export function deckPose(path,progress,steps,time,id,load=0){
 const s=progress*(steps-1)+.5,beat=Math.floor(s),u=s-beat
 const phase=id*2.39
 const moving=ease(s,.5,1.5)*(1-ease(s,steps-1.5,steps-.5))
 const {x,z,yaw}=path(progress)
 const build=builds[id]
 const leg=[1,.968,1.035,.95,1.02,.98][id]
 const shift=.009*Math.sin(time*.93+phase)*(1-moving)
 const sway=shift-.009*Math.sin(Math.PI*s)*moving
 const hip=new Vector3(sway,.029+.222*leg-.013*moving*Math.cos(Math.PI*u)**2,0)
 hip.applyAxisAngle(up,yaw).add(new Vector3(x,0,z))
 const plant=(k,d)=>{
  const at=clamp(k/(steps-1),0,1),p=path(at)
  const rest=1-ease(at*steps,0,1)*ease((1-at)*steps,0,1)
  const point=new Vector3(d*(.028+.021*rest)*build,0,d*.022*rest*Math.sin(phase+1))
  point.applyAxisAngle(up,p.yaw).add(new Vector3(p.x,0,p.z))
  return {point,yaw:p.yaw-d*(.065+.095*rest)}
 }
 const foot=d=>{
  const swing=(beat%2===0?1:-1)===d
  const k=swing?beat+1:beat
  const b=plant(k,d)
  if(!swing){
   // Roll from the heel over a flat boot and up onto the ball of the foot.
   const pitch=moving*(.24*(1-ease(u,0,.22))-.38*ease(u,.52,1))
   return {...b,lift:0,pitch,heel:pitch}
  }
  const a=plant(k-2,d)
  const swingTime=beat===0?2*u-1:beat===steps-1?2*u:u
  const t=ease(swingTime,0,1),lift=Math.sin(Math.PI*swingTime)
  const point=a.point.lerp(b.point,t)
  point.y=.032*lift*(1+.28*Math.cos(Math.PI*swingTime))
  return {point,yaw:lerp(a.yaw,b.yaw,t),lift,pitch:moving*lerp(-.38,.24,ease(swingTime,.1,.85)),heel:moving*lerp(-.38,0,ease(swingTime,0,.3))}
 }
 // Shorten the stance at either end without stretching a planted leg.
 for(const d of [-1,1]){
  const delta=new Vector3(d*.028*build,0,0).applyAxisAngle(up,yaw).add(hip).sub(foot(d).point)
  hip.y=Math.min(hip.y,.029+hip.y-delta.y+Math.sqrt(Math.max(0,(.225*leg)**2-delta.x**2-delta.z**2)))
 }
 const gait=Math.cos(Math.PI*s)*moving
 const lean=.005+.011*moving+.017*load+.002*Math.sin(time*1.28+phase)
 return {hip,yaw,foot,leg,gait,sway,lean,moving}
}

export function ridingPose(handle,time,id,load){
 const pose=deckPose(()=>({x:handle.x-.147,z:handle.z,yaw:-Math.PI/2}),0,2,time,id,load)
 const foot=pose.foot
 pose.hip.y+=.047-.014*Math.abs(load)
 pose.foot=d=>{
  const boot=foot(d)
  boot.point.y=.047
  return boot
 }
 return pose
}
