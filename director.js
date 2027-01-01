import {Vector3,MathUtils} from 'three'
import {screenGroup} from './campaign.js'
import {signal} from './command-watch.js'
import {traffic} from './traffic.js'
import {combatShot} from './combat-camera.js'
import {raiders} from './warband.js'
import {rescueShot} from './rescue-view.js'
import {stationPoint,visitTime,bayNumber,boardingLead,crewStagger,cruiserDeck} from './station-flight.js'
import {shooterStation} from './crew-motion.js'
import {stations} from './bridge-stations.js'
import {stand,settled,railSide,railAlignment,departure} from './flight.js'
import {pair,watchTicks,names} from './patrol.js'
import {outbound} from './missions.js'
import {service,canopyTick,boardingTick,seatedTick,railStop,launchEnd} from './deck.js'
import {position} from './storage.js'
import {seats,sink} from './seats.js'

// Seconds since the launch began, carried past the bow while the fighter still
// has catapult speed. Aircraft turned back from the approach never fly this fast.
const launchClock=a=>a.mode==='launch'?a.u:
 a.mode==='patrol'&&a.u<.65&&Math.hypot(a.dx,a.dz)>138?launchEnd+a.u:0
// Lens distance from the rail for each airframe, about .75 beyond the wingtip.
const wingtip=[2.9,3.9,1.75,0,3.5,2.8]
const runStart=launchEnd-1,passing=launchEnd-.29
const lens={y:9.1,z:-178,yaw:.035,rise:.012,fov:42}

// The lens sits low beside the rail near the lip of the runway, just outside
// the wingtip. It stares back up the deck as the fighter comes on, then whips
// round after the engines. With a wingman close behind on the other rail,
// the shot cuts across for a second pass instead.
function flyPast(craft){
 const run=[]
 for(const a of craft){
  const clock=launchClock(a),next=launchClock(craft[a.i^1])
  const followed=next>2&&next<clock
  if(clock>=runStart&&!(followed&&clock>passing+.2))run.push({lead:a,clock,followed})
 }
 return run.sort((a,b)=>b.clock-a.clock)[0]
}

const lensOf=a=>({side:railSide(a.stand),x:railSide(a.stand)*(22.5-wingtip[a.type])})
// The fixed Flight deck camera uses the same spot and never turns. It waits by
// the rail of the next fighter to pass, then stays there while the deck is quiet.
export function deckLens(craft,previous){
 const next=craft.filter(a=>a.mode==='launch'&&a.u<=passing+.2).sort((a,b)=>b.u-a.u)[0]??
  (craft.some(a=>a.mode==='launch')?null:craft.find(a=>a.mode==='land')??craft.find(a=>a.final))
 const {side,x}=next?lensOf(next):previous??lensOf(craft[0])
 return {side,x,eye:[x,lens.y,lens.z],fov:lens.fov,
  target:[x+side*Math.sin(lens.yaw)*50,lens.y+lens.rise*50,lens.z+Math.cos(lens.yaw)*50]}
}

// About one untowed launch in six and one recovery in three is seen from a cockpit, the
// lead's or the wingman's. The pick is fixed by the pair and its sortie count,
// so a shot never flips mid-way; sorties only rise once a landing is over.
export function cockpitPick(a,landing){
 // Keep both centre stands' tractor-assisted departures in exterior view.
 if(!landing&&a.stand%3===1)return false
 const h=Math.imul((a.i>>1)*131+a.sorties*977+(landing?7919:0)+17,2654435761)>>>0
 return h%(landing?3:6)===0&&(h>>>9&1)===(a.i&1)
}
// From the moment the pilot is seated until just past the bow, and from the
// ALS taking the fighter onto final until it parks.
const inCockpit=a=>a.mode==='bay'?!a.turnaround&&a.deck.prep>=seatedTick&&cockpitPick(a,false):
 a.mode==='launch'||launchClock(a)>0?cockpitPick(a,false):(a.final||a.mode==='land')&&cockpitPick(a,true)

// The ship a flight is working with on its current leg.
function missionTarget(s,r){
 if(!r?.task||r.nav!=null)return null
 const ships=traffic(s)
 if(r.task==='identify')return {ship:ships[3],name:ships[3].name}
 const [,a,b]=ships
 return {ship:a,mate:r.leg>0?b:null,name:a.name+' convoy'}
}
// Follow the flight out and stay with it once it meets its ship: wide shots
// that hold fighters and convoy together, then views over a pilot's shoulder.
function missionShot(s,r,wing,time,camera,shot){
 const adrift=r.task==='rescue'&&!r.reason&&rescueShot(s,r,wing,time,shot)
 if(adrift)return adrift
 const i=r.team*2,lead=wing[i],mate=wing[i+1],flight=names[r.team]+' flight'
 const target=missionTarget(s,r),beat=(time()-r.start/60)%24
 const ship=target&&new Vector3(target.ship.x,target.ship.y,target.ship.z)
 if(target?.mate)ship.lerp(new Vector3(target.mate.x,target.mate.y,target.mate.z),.5)
 const range=ship?Math.hypot(lead.position.x-ship.x,lead.position.z-ship.z):Infinity
 if(range<1100){
  const cycle=(time()-r.start/60)%21,h=target.ship.h*Math.PI/180
  const caption={focus:i,escort:target.name+'  ·  '+flight}
  if(cycle<7){
   // Broadside: frame the convoy and both fighters together, drifting along the course.
   const points=[ship,lead.position,mate.position]
   if(target.mate)points.push(new Vector3(target.mate.x,target.mate.y,target.mate.z))
   const center=points.reduce((c,p)=>c.add(p),new Vector3()).multiplyScalar(1/points.length)
   const radius=Math.max(target.size??75,...points.map(p=>p.distanceTo(center)))+40
   const swing=h+Math.PI/2-.5+cycle*.06
   const view=new Vector3(Math.sin(swing),.32,-Math.cos(swing)).normalize()
   shot(center.clone().addScaledVector(view,radius/Math.tan(20*Math.PI/180)),center,40)
   return caption
  }
  // Over a pilot's shoulder, the ship they are guarding beyond.
  const pilot=cycle<14?lead:mate,beyond=cycle<14||!target.mate?ship:new Vector3(target.mate.x,target.mate.y,target.mate.z)
  const back=pilot.position.clone().sub(beyond).setY(0).normalize()
  const side=new Vector3(-back.z,0,back.x).multiplyScalar(cycle<14?7:-7)
  const eye=pilot.position.clone().addScaledVector(back,26).add(side).add(new Vector3(0,4.5,0))
  shot(eye,pilot.position.clone().lerp(beyond,.4),50)
  return {...caption,focus:cycle<14?i:i+1}
 }
 if(beat<8||beat>=17){
  const subject=beat<8?lead:mate
  const eye=beat<8?new Vector3(-8+beat*.55,3.8,8):new Vector3(9,2.4,beat-22)
  shot(eye.applyQuaternion(subject.quaternion).add(subject.position),subject.position,38)
  return {focus:beat<8?i:i+1}
 }
 if(ship){
  // On the way: behind the pair, looking down the course at the ship ahead.
  const look=ship.clone().sub(lead.position).normalize()
  const eye=lead.position.clone().lerp(mate.position,.5).addScaledVector(look,-70).add(new Vector3(0,22,0))
  shot(eye,ship,40)
  return {focus:i,escort:flight+'  ·  '+Math.round(range/100)/10+' km to '+target.name}
 }
 const center=lead.position.clone().lerp(mate.position,.5)
 const span=Math.max(52,lead.position.distanceTo(mate.position))
 const angle=time()*.095
 const eye=new Vector3(Math.sin(angle)*1.25,.48,Math.cos(angle)*1.25)
  .multiplyScalar(span).add(center)
 shot(eye,center,49)
 return {focus:i}
}

// A civilian ship entering or leaving the system.
function jumpingShip(s){
 return traffic(s).find(a=>a.flash>0)??screenGroup(s,true).find(a=>a.flash>0)
}

// Shots are functions of simulation time. Pauses and reloads keep the cut.
function stationShot(r,wing,time,shot){
 const v=r.visit,t=visitTime(v,time*60),run=t-v.release
 const i=r.team*2,lead=wing[i].position,mate=wing[i+1].position
 const center=lead.clone().lerp(mate,.5)
 const point=(...args)=>new Vector3().copy(stationPoint(v,time,...args))
 const lane=r.cruiser?cruiserDeck.lane:5
 const caption={focus:i,escort:r.cruiser?'TCS Gettysburg · Flight deck':(v.stationName??'Caernarvon Station')+' · Bay '+bayNumber(v)}
 if(t<0){
  const toward=point(0,5,151).sub(center).normalize()
  const span=Math.max(26,lead.distanceTo(mate)*1.25)
  shot(center.clone().addScaledVector(toward,-span).add(new Vector3(0,span*.22,0)),center,48)
 }else if(r.cruiser&&t<7){
  const distance=lead.distanceTo(point(-lane,6,0))
  shot(point(-lane-5,10,distance+19),lead,47)
 }else if(r.cruiser&&t<13){
  shot(point(-lane+3,1.8,-7),lead,51)
 }else if(r.cruiser&&t<17){
  shot(point(lane+5,2,-6),mate,47)
 }else if(t<8){
  shot(point(0,8,Math.hypot(center.x-v.x,center.z-v.z)+24),center,48)
 }else if(t<13)shot(point(-13,1.8,87),center,56)
 else if(t<17)shot(point(0,3.8,51),center,54)
 else if(v.release>=48&&(t<28||run>=-boardingLead&&run<-7)){
  // Follow the lead over the sill, then catch the wingman on the steps.
  const boarding=run>=-boardingLead,clock=boarding?run+boardingLead:t-17
  const j=clock<(boarding?3.5:5.7)?0:1,u=clock-j*crewStagger
  const type=wing[i+j].userData.type,x=j?lane:-lane
  const [along,up]=seats[type],tilt=(settled[type]?.pitch??0)*Math.PI/180
  const z=(r.cruiser?cruiserDeck.stop:61)+along*Math.cos(tilt)+up*Math.sin(tilt)
  const h=(j?mate:lead).y-v.y+up*Math.cos(tilt)-along*Math.sin(tilt)
  caption.focus=i+j
  if(boarding?u>3.4&&u<6.4:u>1.8&&u<4.2){
   shot(point(x-1.08,h+.57,z-.64),point(x-.12,h+.14,z),37)
  }else{
   const rise=boarding?MathUtils.smoothstep(u,1.4,3.5):1-MathUtils.smoothstep(u,4.35,6.45)
   shot(point(x-2.44,h+.48,z-1.68),point(x-.79+.39*rise,.34+h*rise*.85,z),40)
  }
 }else if(r.cruiser){
  const second=run>=2.8,x=second?lane:-lane,target=second?mate:lead
  caption.focus=i+Number(second)
  if(run<-7)shot(point(-lane-5,2.4,-7),lead,46)
  else if(run<7.5)shot(point(x+4,2.7,8),target,51)
  else shot(point(lane+14,16,mate.distanceTo(point(lane,6,0))+38),mate,40)
 }else if(run<-boardingLead)shot(point(-9,1.35,55),point(-5.65,.66,59.6),37)
 else if(run<-2)shot(point(8,3.2,76),center,55)
 else if(run<5.4){
  const j=run>=2?1:0,d=j?1:-1,u=run-j*4
  caption.focus=i+j
  if(u<1.13){
   const eye=point(d*.14,.16,64.66)
   const aim=point(d*.8,.235,64.79).sub(eye).normalize()
   aim.lerp((j?mate:lead).clone().sub(eye).normalize(),MathUtils.smoothstep(u,.12,.55))
   shot(eye,aim.add(eye),49)
  }
  else shot(point(d*13,2.1,84),j?mate:lead,42)
 }else if(run<8.5)shot(point(0,4,126),mate,47)
 else shot(point(-45,40,Math.hypot(mate.x-v.x,mate.z-v.z)+68),mate,36)
 return caption
}

export function direct(s,craft,wing,time,camera,at){
 const past=flyPast(craft)
 const active=past?.lead??craft.find(a=>a.mode==='launch'||a.mode==='land')
 const prep=craft.find(a=>a.deck.prep>0)
 // Descent reverses boarding after a two-second delay. Cut two rungs
 // (half a second) before the pilot reaches the deck.
 const exitEnd=2+(canopyTick-boardingTick)/60-.5
 // A pair lands side by side: follow the lead down the ladder, then cut to
 // the wingman, who is a couple of rungs behind.
 const down=craft.filter(a=>!a.fault&&a.turnaround>service-exitEnd*60).sort((p,q)=>p.turnaround-q.turnaround)
 const unloading=down.find((a,k)=>k===down.length-1||(service-a.turnaround)/60<4)
 const returning=craft.find(a=>a.mode==='return')
 // The wingman reaches final just as the lead parks. Hold the ladder shot
 // until the lower rungs before picking up the wingman's final roll.
 const a=active?.mode==='land'&&unloading?unloading:active??prep??unloading??returning
 const shot=(eye,target,fov)=>{
  camera.position.copy(eye);camera.lookAt(target)
  camera.fov=Math.min(80,fov*Math.max(1,1.52/camera.aspect))
 }
 const action=combatShot(s,craft,camera.aspect,shot)
 if(action)return action
 const visit=s.routes?.find(r=>r.visit)
 if(visit)return stationShot(visit,wing,time(),shot)
 const helmetShot=(f,t)=>{
  const [x,y,z]=stand(f.stand,f.type),[nose,sill]=seats[f.type]
  const tilt=(settled[f.type]?.pitch??0)*Math.PI/180
  const height=y+sill*Math.cos(tilt)-nose*Math.sin(tilt)-sink(f.type)
  const center=z+nose*Math.cos(tilt)+sill*Math.sin(tilt)
  const push=MathUtils.smoothstep(t,-.1,1.3)
  shot(at(x-.79+.09*push,height+.54,center-.59),
   at(x,height+.19+.025*push,center-.033),24)
  return {focus:f.i,deck:true}
 }
 const disembark=(f,t)=>{
  if(t>=1.85&&t<3.26)return helmetShot(f,3.2-t)
  const [x,y,z]=stand(f.stand,f.type),[nose,sill]=seats[f.type]
  const rise=MathUtils.smoothstep(t,3.2,4.15),down=MathUtils.smoothstep(t,4.15,6.45)
  shot(at(x-2.12-.38*down,y+sill+.82-.94*down,z+nose-1.08),
   at(x-.19-.49*rise,MathUtils.lerp(y+sill+.14+.12*rise,6.45,down),z+nose),32)
  return {focus:f.i,deck:true}
 }
 const bridge=(station,t)=>{
  const view=(x,y,z)=>at(.31*x,26+.31*(y-1.7),29+.31*z)
  const push=MathUtils.smoothstep(t,0,6)
  if(station===0)shot(view(-.42+.38*push,2.38,-1.23-push*.42),view(0,1.68,-4.7),59)
  else{
   const side=station===2||station===4?-1:1,back=station>=4
   const x=back?3.85:2.85,z=back?-.75:-2.6
   shot(view(side*(x-(back?1.32:1.68)+.22*push),1.61-.12*push,z+(back?1.46:1.37)),
    view(side*(x-.16),1.2,z+.32),38)
  }
  return {bridge:true}
 }
 const e=s.ops.incident,m=s.ops.move
 const seat=!e&&!m&&craft.find(f=>f.frame&&!f.away&&inCockpit(f))
 if(seat)return {pilot:seat.i,focus:seat.i,deck:true}
 const line=signal(s,time()*60)
 const route=outbound(s),sortie=route&&route.phase!=='launch'
 if(!e&&!active&&!unloading){
  const jumper=jumpingShip(s)
  if(jumper){
   // Frame the hull and its jump star together, as Concordia's own jump does.
   const h=jumper.h*Math.PI/180,g=jumper.jump?.gate??jumper,c=jumper.gone?1:.5
   const center=new Vector3(jumper.x+(g.x-jumper.x)*c,jumper.y,jumper.z+(g.z-jumper.z)*c),d=Math.max(.7,jumper.jump.size*2.35)
   shot(center.clone().add(new Vector3(Math.cos(h)*520-Math.sin(h)*260,150,Math.sin(h)*520+Math.cos(h)*260).multiplyScalar(d)),center,40)
   const action=jumper.jump.arriving?'Jumping in':jumper.gone?'Jumped out':'Jumping out'
   return {escort:jumper.name+'  ·  '+action}
  }
  if(sortie)return missionShot(s,route,wing,time,camera,shot)
  if(line?.channel==='Civilian'||s.command?.meet&&time()%15<6||line?.text.startsWith('Rendezvous complete')){
   const ship=traffic(s)[1],center=new Vector3(ship.x,ship.y,ship.z)
   const bearing=center.clone().sub(at(0,0,0)).normalize()
   const side=new Vector3().crossVectors(camera.up,bearing).normalize()
   shot(center.clone().addScaledVector(bearing,195).addScaledVector(side,72+20*Math.sin(time()*.23)),center,43)
   return {escort:ship.name}
  }
  if(line&&line.channel!=='Flight'&&(!prep||prep.deck.prep<135)){
   const i=s.ops.officers.findIndex(o=>o.role===line.role)
   const [x,z,yaw]=stations[i]??stations[2]
   const side=Math.sign(x),push=(time()-line.air/60)*.035
   const view=(x,y,z)=>at(.31*x,26+.31*(y-1.7),29+.31*z)
   // The aft chairs swing toward the lens. Allow room for the speaker
   // to lean forward without dipping into the location caption.
   const aft=Math.abs(yaw)>.8
   shot(view(x-side*((aft?1.30:1.12)-push),1.5,z-.22),view(x-side*(aft?0:.1),aft?1.08:1.11,z+(aft?.52:.47)),aft?38:40)
   return {bridge:true}
  }
 }
 if(m){
  const [x,y,z]=position(m,stand(m.stand)),t=m.elapsed/60
  const side=x>0?-1:1
  if(!m.inbound&&t>10){
   shot(at(x+side*3,11.9,68+t*.32),at(x,y,z),34)
   return {}
  }
  if(m.inbound&&t<5){
   const push=MathUtils.smoothstep(t,0,5)
   shot(at(x+side*(4.4-2*push),11.8+push,70-push*4),at(x,y,z),36)
  }else if(t<4||t>10){
   shot(at(x+side*7.7,9.3+t*.12,z-7.4),at(x,y-.21,z),42)
  }else{
   const sweep=MathUtils.smoothstep(t,4,10)
   shot(at((m.inbound?-1:1)*(9-12*sweep),13.1,51.8),at(x*.76,9.9,z),52)
  }
  return {}
 }
 if(e&&!craft[e.slot].away){
  const f=craft[e.slot],target=wing[f.i].position,age=time()-e.start/60
  const [x,y,z]=stand(f.stand),aft=[2.7,2.1,1.46,0,2.36,2.12][f.type]
  if(f.mode==='patrol'&&age<17){
   if(age<4){
    const eye=new Vector3(3.2-age*.39,1.1,6.6).applyQuaternion(wing[f.i].quaternion)
    shot(eye.add(target),target,35)
   }else if(age<8)return bridge(2,age-4)
   else if(age<12)return bridge(3,age-8)
   else{
    shot(at(x+4.4-(age-12)*.28,7.1,z+aft+2.35),at(x+1.66,6.55,z+aft),40)
   }
   return {focus:age<4?f.i:-1}
  }
  if(f.mode==='patrol'||f.mode==='return'){
   const mate=wing[f.i^1].position,center=target.clone().lerp(mate,.5)
   const d=Math.max(38,target.distanceTo(mate)*1.02)
   const out=center.clone().sub(at(0,0,0)).normalize()
   const tangent=new Vector3().crossVectors(camera.up,out).normalize()
   shot(center.clone().addScaledVector(out,d).addScaledVector(tangent,d*.32)
    .addScaledVector(camera.up,d*.19),center,40)
   return {focus:f.i}
  }
  if(f.mode==='land'){
   if(f.u>4.2)return {follow:f.i}
   // Ease back along the rail to avoid a fast pan as the fighter crosses the bow.
   const glide=MathUtils.smoothstep(f.u,0,4.2)
   shot(at(railSide(f.stand)*(32+glide*6),16+glide*2,Math.min(34,target.clone().sub(at(0,0,0)).applyAxisAngle(camera.up,s.h*Math.PI/180).z+34)),target,17+10*glide)
   return {focus:f.i}
  }
  const elapsed=time()-e.since/60
  // Inspection freezes the service timer. A refit ordered in the bay starts
  // directly in inspection, with no returning pilot.
  if(f.fault==='offline'||(f.fault==='inspection'&&e.start!==e.since&&f.u<exitEnd))
   return disembark(f,f.u)
  if(!f.fault&&elapsed<4)return bridge(5,elapsed)
  if(f.fault==='repair'){
   shot(at(x+4.4-elapsed*.18,7.24,z+aft+2.6),at(x+1.4,6.53,z+aft),43)
   return {deck:true,focus:f.i}
  }
  if(f.fault==='inspection'&&!active)return bridge(4,elapsed)
 }
 if(a){
  const [x,y,z]=stand(a.stand),side=railSide(a.stand)
  const target=wing[a.i].position
  if(a.mode==='launch'&&x===0&&a.u<railStop){
   const [tx,,tz]=departure(a.stand,a.u,a.type)
   shot(at(tx-side*5.7,13.4,tz-5.8),at(tx,6.6,tz-.9),52)
   return {focus:a.i,deck:true}
  }
  if(a.mode==='launch'&&a.u>=railStop&&a.u<runStart){
   const t=a.u-railAlignment
   if(t<1.13){
    const p=shooterStation(side,z,a.type)
    // Pan from the pointing hand to the accelerating fighter.
    const eye=at(p.x-side*.57,6.29,p.z+.22)
    const aim=at(p.x,6.43,p.z+.081).sub(eye).normalize()
    aim.lerp(target.clone().sub(eye).normalize(),MathUtils.smoothstep(t,.12,.55))
    shot(eye,aim.add(eye),49)
   }else{
    // Stay on the rail centreline while the fighter pulls away.
    const lift=MathUtils.smoothstep(t,0,1.1)
    shot(at(side*22.5,8.35+2.59*lift,z+4.8-t*5),at(side*22.5,7+3*lift,z-5-t*36),39)
   }
   return {focus:a.i,deck:true}
  }
  if(a===active){
   if(past){
    const eye=[lensOf(a).x,lens.y,lens.z]
    const swing=past.followed?0:MathUtils.smoothstep(past.clock,passing-.02,passing+.3)
    const f=target.clone().sub(at(0,0,0)).applyAxisAngle(camera.up,s.h*Math.PI/180)
    // Angles run from dead astern, through the runway, to the bow.
    const bearing=Math.atan2((f.x-eye[0])*side,f.z-eye[2])
    const ahead=bearing<-Math.PI/2?bearing+2*Math.PI:bearing
    const yaw=lens.yaw+(Math.max(lens.yaw,ahead)-lens.yaw)*swing
    const rise=lens.rise+((f.y-eye[1])/Math.hypot(f.x-eye[0],f.z-eye[2])-lens.rise)*swing
    shot(at(...eye),at(eye[0]+side*Math.sin(yaw)*50,eye[1]+rise*50,eye[2]+Math.cos(yaw)*50),lens.fov)
   }else if(a.mode==='land'&&a.u<4.2){
    shot(at(34*side,19,12),target,17+12*MathUtils.smoothstep(a.u,2,4.2))
   }else return {follow:a.i}
  }else if(a===prep){
   const t=a.deck.prep/60,nose=seats[a.type][0]
   if(t>=4.55&&t<5.92)return helmetShot(a,t-4.65)
   if(t>=5.92&&t<7.35){
    // Keep the handler and the seated pilot together as the steps roll clear.
    const pull=MathUtils.smoothstep(t,5.92,7.45)
    shot(at(x-2.52-pull,7.23,z+nose-3.54-pull),
     at(x-.75-1.6*pull,6.68,z+nose-.36),42)
   }else if(t<4.65&&a.sorties%2===1){
    // Alternate shifts start across the marshaller's shoulder.
    shot(at(x+1.98-.24*t,6.83+.06*t,z-4.24),at(x+.86,6.68,z-2.37),46)
   }else if(t<4.65){
    const progress=MathUtils.smoothstep(t,0,4)
    const wide=1-MathUtils.smoothstep(t,.65,2.7)
    shot(at(x-3.54+progress*1.52-wide,6.83+progress*1.05,z+nose-1.91+progress*.67-1.65*wide),
     at(x-1.83*(1-progress)-1.04*wide,6.53+progress*(y-6.27),z+nose-.84*wide),42)
   }else{
    const aft=[2.68,1.95,1.42,0,2.31,2.08][a.type]
    shot(at(x+1.86-(t-5.2)*.48,6.55,z+aft+1.78),at(x,y-.07,z+aft-.25),46)
   }
  }else if(a===unloading){
   return disembark(a,(service-a.turnaround)/60)
  }else{
   const pos=target.clone()
   shot(pos.clone().add(new Vector3(12*side,6,16).applyAxisAngle(camera.up,-s.h*Math.PI/180)),pos,35)
  }
  return {focus:a.i}
 }
 if(route)return missionShot(s,route,wing,time,camera,shot)
 const beat=time()%36
 if(beat>=28){
  const turn=Math.floor(time()/36),raider=raiders(s)[0]
  // Every other cutaway looks in on a Kilrathi warband while one is about.
  if(raider&&turn%2){
   const h=raider.h*Math.PI/180,L=raider.length,p=beat-28
   const center=new Vector3(raider.x,raider.y,raider.z)
   const view=new Vector3(Math.sin(h+.75-p*.05),.2,-Math.cos(h+.75-p*.05))
   shot(center.clone().addScaledVector(view,L*1.5+34),center,42)
   return {escort:raider.name+'  ·  '+raider.kind}
  }
  const group=screenGroup(s),escort=group[turn%group.length]
  const center=new Vector3(escort.x,escort.y,escort.z)
  const out=center.clone().sub(at(0,0,0)).normalize()
  const across=new Vector3().crossVectors(camera.up,out).normalize()
  const d=escort.kind==='cruiser'?300:220
  const eye=center.clone().addScaledVector(out,d).addScaledVector(across,d*(beat-32)*.11)
  eye.y+=d*.24
  shot(eye,center,40)
  return {escort:escort.name}
 }
 if(s.watch?.active!=null){
  const [lead,second]=pair(craft,s.watch.active).map(f=>wing[f.i].position)
  const center=lead.clone().lerp(second,.5),out=center.clone().sub(at(0,0,0)).normalize()
  const across=new Vector3().crossVectors(camera.up,out).normalize()
  const elapsed=time()-(s.watch.due-watchTicks)/60
  if(elapsed>=29&&elapsed<35){
   if(s.watch.rotations%3===2){
    shot(at(9-(elapsed-29)*1.1,11.7,54),at(0,8.9,80),60)
    return {}
   }
   return bridge(s.watch.rotations%2?0:3,elapsed-29)
  }
  if(elapsed>16&&elapsed<25){
   const i=s.watch.active*2+1,m=wing[i]
   const eye=new Vector3(8,2.1,-8+elapsed-16).applyQuaternion(m.quaternion).add(second)
   shot(eye,second,37)
   return {focus:i}
  }
  if(elapsed>=25&&elapsed<29){
   const eye=at(0,49,45)
   shot(eye,center,9)
   return {}
  }
  const distance=Math.max(47,lead.distanceTo(second)*1.29)
  const eye=center.clone().addScaledVector(out,distance*.94).addScaledVector(across,distance*(.31+Math.sin(time()*.19)*.23))
  eye.y+=distance*.12
  shot(eye,center,44)
  return {}
 }
 const flying=craft.find(f=>f.mode!=='bay'&&f.mode!=='away')
 if(flying)return {follow:flying.i}
 shot(at(230*Math.sin(.11*time()),100,-390),at(0,0,-38),51)
 return {}
}
