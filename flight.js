import {load} from './reactor.js'
import {systemOf,systems} from './systems.js'
import {history} from './storage.js'
import {ready,pairOf} from './patrol.js'
import {routeFor} from './missions.js'
import {navVelocity} from './navigation.js'
import {flyVisit} from './station-flight.js'
import {runway,advanceDeck,preflight,service,occupied,holdOff,deckState,railStop,railRelease,launchEnd,laneClear,emergencyHold} from './deck.js'
import {station,response} from './formation.js'
import {clearCourse,keepOut} from './avoid.js'
import {atStick,flyManual} from './stick.js'
import {parkedOrbit,limpSpeed,orbitPace,turnsIn,planFinal,flyFinal,crosses,gate,axis,approachSpeed,turnLimit} from './approach.js'
export const rad=Math.PI/180, wrap=a=>(a%360+360)%360

// TCS Concordia's flight deck: two launch rails, recovering over the bow.
export const deck={rails:true,x:22.5,front:-216,aft:49,start:[22.5,10,49]}
export const relays=systems[0].nav
export function local(s,x,y,z){
 const c=Math.cos(s.h*rad),b=Math.sin(s.h*rad)
 return {x:s.x+x*c-z*b,y,z:s.z+x*b+z*c}
}
const clamp=(x,l,h)=>Math.max(l,Math.min(x,h))

const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
const glide=t=>{t=clamp(t,0,1);return t*t*t*(t*(t*6-15)+10)}
const sideOf=i=>i%2?1:-1

// The Ferret has no landing gear. As in Wing Commander II it lies on the tips of
// its lower fins with its nose on Concordia's deck. Height and pitch by type.
export const settled={2:{y:6.528,pitch:-12.2}}
// Tilt into that pose as the deck comes within reach of the fins.
const settle=(type,height)=>(settled[type]?.pitch??0)*(1-smooth(height/.35))

// Deck coordinates are shared by the rendered parking marks and flight paths.
export function stand(i,type){
 return [((i%3)-1)*14.21,settled[type]?.y??6.21+[.68,.754,.724][i%3],i<3?68.36:58.44]
}
export function dock(s,a){
 Object.assign(a,local(s,...stand(a.stand??a.i,a.type)),{vx:s.vx,vy:0,vz:s.vz,h:s.h,pitch:settled[a.type]?.pitch??0,bank:0,turn:0,dx:0,dy:0,dz:0})
}

// Concordia taxis with the gear down until the release signal.
// Return traffic slides off the rail instead, swinging through half a turn
// almost in place while it settles, as the fighters of Wing Commander II do.
export const railSide=runway
export {railRelease as railAlignment}
const quarter=Math.PI/2
// Hermite distance with specified entry and exit speeds.
function travel(length,seconds,t,enter,exit){
 const u=clamp(t/seconds,0,1)
 return length*smooth(u)+seconds*u*(1-u)*(enter*(1-u)-exit*u)
}
// The front centre stand backs into the gap between the two aft stands.
// Two opposite arcs put it parallel to its neighbour before passing abeam.
function pushback(t,type,z){
 // The Sabre needs to be square to the aisle earlier. The narrower Rapier
 // uses a wider arc to miss the nose of the parked Broadsword.
 const [r,l]=type===1?[1.3,6.92]:[4.2,3.1]
 const a=58*rad,dx=r*(1-Math.cos(a)),dz=r*Math.sin(a)
 const x=2*dx+l*Math.sin(a),end=z+2*dz+l*Math.cos(a),speed=r*a/.62
 if(t<.62){
  const u=t/.62,b=a*u
  return [r*(1-Math.cos(b)),z+r*Math.sin(b),b]
 }
 if(t<1.12){
  const run=travel(l,.5,t-.62,speed,speed)
  return [dx+run*Math.sin(a),z+dz+run*Math.cos(a),a]
 }
 const b=a*clamp((1.74-t)/.62,0,1)
 return [x-r*(1-Math.cos(b)),end-r*Math.sin(b),b,speed]
}
export const tugTurn=i=>i===4?3.58:3.17
export const launchMark=i=>stand(i)[2]-5.12
export function departure(i,t,type){
 const [x,y,z]=stand(i,type),d=railSide(i),rail=d*22.5
 const stop=launchMark(i)
 if(x===0){
  if(i===4&&t<1.74){
   const [across,aft,angle]=pushback(t,type,z)
   return [d*across,y,aft,-d*angle/rad]
  }
  const [offset,start,,entry]=i===4?pushback(1.74,type,z):[0,z,0,0]
  const begin=i===4?1.74:0,turn=i===4?2.08:.67,arc=.98,r=i===4?5:4,speed=r*quarter/arc
  const pivot=tugTurn(i),forward=pivot+1
  if(t<turn)return [d*offset,y,start+travel(76-r-start,turn-begin,t-begin,entry,speed),0]
  if(t<turn+arc){
   const b=quarter*(t-turn)/arc
   return [d*(offset+r*(1-Math.cos(b))),y,76-r+r*Math.sin(b),-d*b/rad]
  }
  if(t<pivot){
   const run=travel(22.5-offset-r,pivot-turn-arc,t-turn-arc,speed,0)
   return [d*(offset+r+run),y,76,-d*90]
  }
  if(t<forward)return [rail,y,76,-d*90*(forward-t)]
  // Roll up the rail to the launch mark at taxi pace, not a sprint.
  return [rail,y,76+(stop-76)*smooth((t-forward)/(railStop-forward)),0]
 }
 // The outer stands keep the same moves, spread over the longer taxi.
 const k=railStop/5.25,turn=1.55*k,bend=3.25*k,r=4.2,speed=r*quarter/turn
 if(t<turn)return [x,y,z,d*90*smooth(t/turn)]
 if(t<bend){
  const run=travel(Math.abs(rail-x)-r,bend-turn,t-turn,0,speed)
  return [x+d*run,y,z,d*90]
 }
 const angle=quarter*clamp((t-bend)/turn,0,1)
 const roll=travel(z-stop-r,railStop-bend-turn,t-bend-turn,speed,0)
 return [rail-d*r*(1-Math.sin(angle)),y,z-r*(1-Math.cos(angle))-roll,d*(90-angle/rad)]
}
// Every landing is one long deceleration from the gate. Deck phases keep their
// original clock, so only the approach stretches with the speed at the gate.
const flareEnd=4.37
// On Concordia the ALS takes each fighter from the parked orbit onto its
// final. Edmond clears it to land, then counts the link down, and the final
// starts on her "mark", which begins 4.0 s into the recorded countdown.
// Edmond answers once the pilot's request is over: the longest, Hobbes's,
// runs 6.7 s.
// She leaves a breath of 1.5 s after the clearance before the countdown.
// The request goes out within callRange of the carrier, a few seconds
// before the fighter reaches the landing pattern.
export const callRange=1200
export const alsCall=3.9,markLead=4.1,alsLead=alsCall+markLead,requestCall=7
export const als=a=>a.final||a.mode==='land'?'Engaged':a.deck?.als!==undefined?'Linked':'Standing by'
function rollout(a){
 const i=a.stand??a.i,to=stand(i)[2],from=gate(a)[2]
 const exit=rollRadius(i)*quarter/1.06
 const length=Math.abs(to+rollRadius(i)*.18-from)
 const enter=Math.max(exit+1,a.gateSpeed??approachSpeed*.8)
 const seconds=2*length/(enter+exit)
 return {seconds,at:t=>from+axis*(enter*t+(exit-enter)*t*t/(2*seconds))}
}
// Fastest crossing that still stops within the normal deck time.
const gateSpeed=120
// Seconds until every fighter ahead has left the lane.
// On Concordia a flight recovers as it launches, side by side: the wingman
// takes the other rail while the lead is still landing.
const linked=b=>b.mode==='return'&&b.deck?.als!==undefined
const beside=(a,b)=>b.i===(a.i^1)&&runway(b.stand)!==runway(a.stand)&&(b.final||b.mode==='land'||linked(b))
function laneOpens(a,craft,delay){
 const total=8,flare=flareEnd
 const roll=b=>{
  const {seconds}=rollout(b)
  return b.u<flare?seconds*(1-b.u/flare)+total-flare:total-b.u
 }
 // The deck delay after a landing only spaces fighters on the same rail.
 if(craft.some(b=>beside(a,b)))delay=0
 return craft.reduce((t,b)=>{
  if(b===a||beside(a,b))return t
  if(b.final)return Math.max(t,b.final.left+roll({...b,u:0,gateSpeed:b.final.end}))
  // A fighter under the ALS countdown flies its final as the count ends.
  if(linked(b))return Math.max(t,b.deck.als/60+3+roll({...b,u:0}))
  if(b.mode==='land')return Math.max(t,roll(b))
  return b.mode==='launch'?Math.max(t,laneClear-b.u):t
 },delay)
}
const rollRadius=i=>i<3?[1.76,.78,2.08][i]:2.08
const slideOff=4.37
function arrival(i,t,approach,type){
 const [x,y,z]=stand(i,type),d=railSide(i),rail=d*22.5
 const r=rollRadius(i),roll=r*.18,slide=3.1
 const yaw=-d*180*(1-smooth((t-slideOff+.25)/3.23))
 if(t<slideOff)return [rail,10,approach,yaw]
 const u=clamp((t-slideOff)/slide,0,1)
 // Carry the last of the rollout past the stand, then drift back onto it.
 // The clearance to the storage carriages aft is wider than the overrun.
 const drift=r*quarter/1.06*slide*u*(1-u)**2
 // From the far rail, stay high until the parked neighbour is astern.
 const sink=x?5.35:6.1
 return [rail+(x-rail)*glide(u),10+(y-10)*glide((t-sink)/(7.92-sink)),z+roll*(1-smooth(u))+drift,yaw]
}

// Repulsors push along the belly, so a hovering fighter leans into every change
// of speed and banks into its turns. Returns pitch and bank in degrees for a
// path of [x,y,z,yaw]. Near the deck it levels, to keep the wingtips clear.
function lean(path,t,ground){
 const h=.16,[a,b,c]=[path(t-h),path(t),path(t+h)]
 const [ax,az]=[0,2].map(k=>(a[k]-2*b[k]+c[k])/(h*h)),turn=(c[3]-a[3])/(2*h)
 const sin=Math.sin(b[3]*rad),cos=Math.cos(b[3]*rad),loose=smooth((b[1]-ground-.25)/2.1)
 const tilt=(push,extra,limit)=>limit*loose*Math.tanh((Math.atan(push/-40)/rad+extra)/limit)
 return [tilt(ax*sin-az*cos,0,12),tilt(ax*cos+az*sin,turn*-.27,30)]
}
const bump=(t,from,to)=>Math.sin(Math.PI*clamp((t-from)/(to-from),0,1))**2


export const driveLimit=s=>s.power[0]*8
export const overheated=s=>s.heat>85
export const deployed=craft=>craft.some(a=>a.mission==='patrol')

export function flyCarrier(s,craft,dt,emit){
 navigate(s,()=>emit('holding',s.id))
 const [drive]=s.power
 load(s,deployed(craft),dt,emit)
 const thrust=drive*(overheated(s) ? .65 : 1)
 const delta=wrap(s.order-s.h+180)-180
 // The helm holds a steadier course while a damaged fighter is coming in.
 const turn=craft.some(a=>a.fault==='surge'&&a.mode==='return')?Math.min(1.5,thrust):thrust
 s.rate+=(clamp(delta*.38,-turn,turn)-s.rate)*dt*.76
 s.h=wrap(s.h+s.rate*dt)
 const v=Math.min(s.speed,driveLimit(s))
 const dx=v*Math.sin(s.h*rad)-s.vx,dz=-v*Math.cos(s.h*rad)-s.vz
 const f=Math.min(.55,thrust*.51/Math.max(.001,Math.hypot(dx,dz)))*dt
 s.vx+=dx*f;s.vz+=dz*f;s.x+=s.vx*dt;s.z+=s.vz*dt
 s.delay=Math.max(0,s.delay-dt)
}

// Free flight steers relative to the moving carrier. The velocity response
// rounds corners while the attitude controller follows the shortest arc.
export function flyFighter(a,s,craft,time,dt,emit,avoid,hulls=[]){
 const deck=s.power[1],side=sideOf(a.i)
 const patrol=a.mission==='patrol'
 const {x,y,z}=a
 if(a.mode!=='bay'&&a.visit?.power!==0){
  // Turning on a target is flown throttled back, so a longer dogfight does
  // not cost the flight the rest of its patrol.
  a.fuel=Math.max(0,(a.fuel??100)-dt*(.08+Math.hypot(a.vx-s.vx,a.vy,a.vz-s.vz)*.002)*(a.intercept?.12:.86))
 }
 let heading=s.h,pitch=0,bank=0,free=false,deckYaw=null
 const place=p=>Object.assign(a,local(s,...p))
 // Launch and recovery fly set paths through Concordia. Out on patrol, every
 // big hull is an obstacle.
 const space=a.mode==='patrol'&&a.u>1.6?hulls:[]
 // Fighters always fly the way they point. The course swings at a limited
 // rate with its own momentum, so a reversal takes a banked arc, not a pivot.
 function fly([vx,vy,vz],lead=0){
  let limit=turnLimit
  free=true
  let pace=Math.hypot(a.dx??0,a.dz??0)
  // Slow aircraft turn slower still, which keeps every arc at least 57 m wide.
  limit=a.agile??Math.min(limit,Math.max(15,pace))
  const course=pace>1?Math.atan2(a.dx,-a.dz)/rad:a.h
  if(space.length){
   const [x,y,z]=clearCourse(a,[vx+s.vx,vy,vz+s.vz],space)
   vx=x-s.vx;vy=y;vz=z-s.vz
  }
  const climb=a.agile?1.2:.6
  const wish=Math.min(a.agile?158:137,Math.hypot(vx,vz))
  const error=wish>1?wrap(Math.atan2(vx,-vz)/rad-course+180)-180:0
  const swing=a.swing??0,snap=a.agile?260:130
  a.swing=swing+clamp(clamp(lead+error*(a.agile?4.6:2.4),-limit,limit)-swing,-snap*dt,snap*dt)
  pace+=clamp(Math.max(22,wish)-pace,-(a.agile?100:75)*dt,(a.agile?115:70)*dt)
  heading=wrap(course+a.swing*dt)
  a.dx=pace*Math.sin(heading*rad);a.dz=-pace*Math.cos(heading*rad)
  a.dy=(a.dy??0)+clamp((clamp(vy,-pace*climb,pace*climb)-(a.dy??0))*3,-90,90)*dt
  a.x+=(s.vx+a.dx)*dt;a.y+=a.dy*dt;a.z+=(s.vz+a.dz)*dt
  keepOut(a,space)
  pitch=clamp(Math.atan2(a.dy,pace)/rad,-climb*66,climb*66)
 }
 function steer(target,speed){
  const p=local(s,...target)
  const ex=p.x-a.x,ey=p.y-a.y,ez=p.z-a.z
  const distance=Math.hypot(ex,ey,ez)
  if(a.fault)speed=Math.min(speed,limpSpeed[+(a.mode==='return')])
  const k=Math.min(1.65*(response[a.i]/4.4),speed/Math.max(.001,distance))
  fly([ex*k+(avoid?.[0]??0),ey*k+(avoid?.[1]??0),ez*k+(avoid?.[2]??0)])
  return distance
 }
 // Position and velocity in the turning frame of the carrier.
 function deckFrame(a){
  // The carrier has already moved this tick, the fighter has not.
  const w=s.rate*rad,h=s.h*rad-w*dt,c=Math.cos(h),b=Math.sin(h)
  const px=a.x+s.vx*dt-s.x,pz=a.z+s.vz*dt-s.z,lx=px*c+pz*b,lz=pz*c-px*b
  return {p:[lx,a.y,lz],v:[a.dx*c+a.dz*b+lz*w,a.dy,a.dz*c-a.dx*b-lx*w],
   out:([vx,vy,vz])=>[(vx-lz*w)*c-(vz+lx*w)*b,vy,(vx-lz*w)*b+(vz+lx*w)*c]}
 }
 const change=m=>{a.mode=m;a.u=0}
 // Committed. Decelerate along the curve to the gate, then onto the deck.
 function final(){
  const f=a.final,{over,at,yaw,pitch:climb}=flyFinal(f,dt)
  place(at)
  a.dx=(a.x-x)/dt-s.vx;a.dy=(a.y-y)/dt;a.dz=(a.z-z)/dt-s.vz
  // The nose leaves the course over space for the moving rail by degrees.
  const drift=wrap(Math.atan2(a.dx,-a.dz)/rad-s.h-yaw+180)-180
  const course=wrap(s.h+yaw+drift*(1-smooth(f.w)))
  if(f.course!==undefined)a.swing=(wrap(course-f.course+180)-180)/dt
  f.course=course;heading=course;pitch=climb;free=true
  if(over!==null){
   a.gateSpeed=f.speed
   delete a.final
   change('land');s.delay=8/deck
   const {seconds,at:roll}=rollout(a)
   a.u=over*flareEnd/seconds
   at[2]=roll(over);place(at)
  }
 }
 const e=s.ops?.incident,lead=e&&craft[e.slot]
 // Reserve the lane except for relief that can establish coverage before
 // the emergency hold, including the wingman's stagger and join.
 const relief=lead?.mode==='patrol'&&a.mode==='bay'&&s.watch?.relief===pairOf(a)&&time-e.start/60<=emergencyHold-launchEnd-6
 const reserved=lead?.mode!=='away'&&lead?.fault==='surge'&&a!==lead&&!relief
 // Keep the corridor clear while the unloaded sling lowers or retracts too.
 const crane=lead?.fault==='repair'||e?.stage==='Power test'
 const busy=crane||reserved||occupied(a,craft)
 const before=a.u
 a.u+=dt
 advanceDeck(a,emit)
 const mate=craft[a.i^1]
 const pairedLaunch=mate.mode==='launch'&&runway(mate.stand)!==runway(a.stand)
 if(ready(a)&&patrol&&(!s.delay||pairedLaunch)&&!busy&&a.deck.prep===preflight){
  a.deck=deckState()
  a.pilot.available=false
  a.fuel=100
  change('launch');s.delay=7/deck
  emit('departed',a.id)
 }
 if(a.mode==='launch'){
  const [x0,y0,z0,yaw]=departure(a.stand,Math.min(a.u,railStop),a.type)
  deckYaw=yaw
  const ground=stand(a.stand,a.type)[1]
  const run=a.u-railRelease,height=y0+(10-y0)*smooth(run/1.1)
  pitch=settle(a.type,height-ground)
  const exit=234
  // Ease off the rail at about 75 units/s². The correction fades out
  // with zero slope so the bow position and exit speed stay fixed.
  const duration=launchEnd-railRelease,u=clamp(run/duration,0,1)
  const distance=travel(z0+245,duration,run,0,exit)+140*u*u*(1-u)**3
  place([x0,height,z0-distance])
  if(a.u>=launchEnd-1e-9){
   a.dx=exit*Math.sin(s.h*rad);a.dz=-exit*Math.cos(s.h*rad);a.dy=0
   change('patrol')
  }
 }else if(a.mode==='patrol'){
  // Slow the shared route clock, preserving phase at the instant of failure.
  const paired=lead?.mode==='patrol'&&pairOf(a)===pairOf(lead)
  const routeTime=paired?time-.5*Math.max(0,time-e.start/60):time
  const route=routeFor(s,a)
  if(route?.visit){
   flyVisit(a,s,route.visit,time,dt,stand(a.stand,a.type)[1]-6.156,settled[a.type]?.pitch??0)
   return
  }
  if(atStick(s,a))return flyManual(a,s,dt,space)
  if(a.intercept&&patrol){
   const k=Math.min(route?.task==='supply'?1:1.6,(route?98:130)/Math.max(1,Math.hypot(...a.intercept)))
   // A pilot in a dogfight works the throttle.
   fly(a.intercept.map((v,i)=>v*(a.agile?1:k)+(avoid?.[i]??0)),a.track??0)
  }else if(route&&!route.reason){
   const velocity=navVelocity(s,a,mate,route)
   fly(velocity.map((v,i)=>v+(avoid?.[i]??0)))
  }else if(a.formationStart!==undefined){
   // Join over the bow, then fly a staggered pair on a shared elliptical track.
   steer(station(a,routeTime),a.patrolSpeed)
  }else{
   const phase=routeTime*.19+2.094*pairOf(a)+side*.4
   steer([side*(280+115*Math.sin(phase)),52+48*Math.cos(phase),355*Math.cos(phase)-100],a.patrolSpeed)
  }
  if(!patrol){
   a.deck=deckState()
   change('return')
  }
 }else if(a.mode==='return'&&a.final)final()
 else if(a.mode==='return'){
  if(patrol){a.deck=deckState();change('patrol')}
  else{
   const {p,v,out}=deckFrame(a)
   // Escort stays high on the outboard quarter until the lead takes the lane.
   const escort=lead?.mode==='return'&&!lead.final&&a.i===(e.slot^1)
   const rangeHome=Math.hypot(a.x-s.x,a.z-s.z)
   // The pilot asks for clearance once the carrier is close, not as the
   // patrol ends far out; Edmond answers once the request is over.
   if(a.deck.called===undefined&&rangeHome<=callRange){a.deck.called=0;emit('inbound',a.id)}
   else if(a.deck.called!==undefined)a.deck.called+=dt
   if(rangeHome>850&&routeFor(s,a)&&!escort){
    const k=(a.fault?limpSpeed[1]:approachSpeed)/rangeHome
    fly([(s.x-a.x)*k,Math.min(230,110+(rangeHome-850)*.3)-a.y,(s.z-a.z)*k].map((v,i)=>v+(avoid?.[i]??0)))
   }else if(escort){
    const c=Math.cos(s.h*rad),b=Math.sin(s.h*rad)
    steer([(lead.x-s.x)*c+(lead.z-s.z)*b+side*32,lead.y+14,(lead.z-s.z)*c-(lead.x-s.x)*b+18],128)
   }else{
    // Allocate the aft cradle first when its matching flight is still out.
    const other=a.stand>=3&&s.ops.loadout!=='escort'&&
     craft.find(b=>b.type===a.type&&b.stand<3&&['return','patrol'].includes(b.mode)&&!b.final)
    const spot=other?{i:a.i,stand:other.stand}:a
    const f=a.deck.wave?null:planFinal(p,v,gate(spot),axis,gateSpeed,!!a.fault)
    // A final may start while the deck is finishing with the fighter ahead,
    // as long as the lane will be free when this one reaches the gate.
    const opens=crane||reserved?Infinity:laneOpens(a,craft,s.delay)
    // The ALS count runs in the orbit, so it starts that much earlier. An
    // emergency comes straight in.
    const count=!a.fault,linking=a.deck.als!==undefined
    const hold=f&&opens>f.seconds+(count&&!linking?alsLead:0)-.05
    if(!linking)holdOff(a,hold,emit)
    // Wait out anyone whose orbit would cross the descent.
    const clear=f&&!hold&&!craft.some(b=>{
     if(b===a||b.mode!=='return'||b.final)return false
     const {p,v}=deckFrame(b)
     return crosses(f,p,v,((b.swing??0)-s.rate)*rad)
    })
    if(linking&&--a.deck.als===Math.round(markLead*60))emit('engaged',a.id)
    // An emergency takes the lane, and a final that cannot start within
    // three seconds of the "mark" is called off: Edmond clears it again later.
    if(linking&&(crane||reserved||a.deck.als<-180))delete a.deck.als
    // The count may start before the final can be flown, as long as the
    // orbit reaches the turn onto final on the "mark" and the lane is open
    // by the time even a short final (1.2 s) brings the fighter in.
    if(count&&!linking&&!reserved&&!crane&&!a.deck.wave&&a.deck.called>=requestCall&&opens<alsLead+1.2&&turnsIn(a,p,alsLead)){
     a.deck.als=Math.round(alsLead*60)
     emit('landing',a.id)
    }
    if(clear&&(!count||a.deck.als<=0)){
     if(other)[a.stand,other.stand]=[other.stand,a.stand]
     delete a.deck.als
     a.final=f
     if(!count)emit('landing',a.id)
     final()
    }else{
     const speed=a.fault?limpSpeed[1]:approachSpeed
     const [ux,level,uz,curve]=parkedOrbit(a,p,orbitPace(a,p,craft,opens,s,rad))
     // Cross above the superstructure when the track leads over the ship.
     const over=p[2]>-260&&Math.abs(p[0])<110
     const lift=clamp(((over?Math.max(108,level):level)-a.y)*.9,-45,45)
     const want=out([ux*speed,lift,uz*speed])
     fly(want.map((c,i)=>c+(avoid?.[i]??0)),curve*speed/rad+s.rate)
    }
   }
  }
 }else if(a.mode==='land'){
  const end=flareEnd,{seconds,at}=rollout(a)
  const flare=end,left=seconds*(1-before/flare)
  if(left>0)a.u=dt<left?before+dt*flare/seconds:flare+dt-left
  const t=a.u
  const path=t=>arrival(a.stand,t,at(clamp(t/end,0,1)*seconds),a.type)
  const spot=path(t)
  place(spot);deckYaw=spot[3]
  const ground=stand(a.stand,a.type)[1]
  ;[pitch,bank]=lean(path,t,ground)
  // Raise the nose as the rollout ends, then again to settle on the main gear.
  if(t<end)pitch*=smooth((t-1.2)/2.4)
  pitch+=6*bump(t,6,8.1)*smooth((spot[1]-ground-.12)/.8)+settle(a.type,spot[1]-ground)
  a.entryYaw??=wrap(a.h-s.h)-180
  deckYaw+=a.entryYaw*(1-smooth(t/2))
  heading+=180
  if(t>=8){
   change('bay');for(const key of ['entry','entryPitch','entryYaw','entryBank','gateSpeed','swing'])delete a[key]
   a.sorties++;a.pilot.sorties++;a.frame.sorties++
   a.pilot.experience+=a.fault?4:2
   const record={tick:Math.round(time*60),airframe:a.frame.id,flight:a.i,emergency:!!a.fault}
   const route=routeFor(s,a)
   if(route?.station)record.assignment=route.title
   else if(route)record.navPatrol={system:route.system,visited:route.leg,result:route.reason}
   if(route?.assignment)record.assignment=route.title
   history(a.pilot,record)
   a.frame.condition=Math.max(0,a.frame.condition-[3,4,2,0,5,2][a.type])
   a.deck=deckState()
   a.turnaround=service
   a.pilot.available=!a.turnaround
   emit('secured',a.id)
  }
 }
 if(a.mode==='bay')return dock(s,a)
 a.vx=(a.x-x)/dt;a.vy=(a.y-y)/dt;a.vz=(a.z-z)/dt
 if(deckYaw!==null){
  a.h=wrap(s.h+deckYaw);a.turn=0
  a.bank=(a.bank??0)+clamp((bank-(a.bank??0))*7,-110,110)*dt
  a.pitch+=clamp((pitch-a.pitch)*7,-55,55)*dt
  return
 }
 if(a.mode==='patrol'&&a.u<1.6){
  if(a.u>=.5&&a.u-dt<.5&&mate.mission==='patrol')emit(a.i%2?'formed':'form',a.id)
  a.bank=side*48*Math.sin(Math.PI*a.u/1.6)
 }
 const error=wrap(heading-a.h+180)-180
 const rate=a.turn??0
 a.turn=rate+clamp(clamp((free?a.swing??0:0)+error*4,-95,95)-rate,-240*dt,240*dt)
 a.h=wrap(a.h+a.turn*dt)
 a.pitch+=clamp((pitch-a.pitch)*4,-55,55)*dt
 const roll=(a.bank??0)-(a.rolled??0)
 a.bank=roll+((free?clamp(-a.turn*.85,-68,68):bank)-roll)*dt*3
 // Barrel rolls go on top of the bank.
 if(a.spin)a.bank+=a.rolled=a.spin
 else delete a.rolled
}

function navigate(s,holding){
 if(s.target==null)return
 let [x,z]=systemOf(s).nav[s.target],d=Math.hypot(x-s.x,z-s.z)
 s.order=wrap(Math.atan2(x-s.x,s.z-z)/rad)
 s.speed=Math.abs(wrap(s.order-s.h+180)-180)>42?0:Math.min(40,Math.sqrt(Math.max(0,d-310)*s.power[0]*.52))
 if(d<330&&Math.hypot(s.vx,s.vz)<1){s.speed=0;s.target=null;holding()}
}
