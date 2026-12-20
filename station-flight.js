import {traffic} from './traffic.js'
import {launchPower,railRelease} from './deck.js'
import {screenGroup} from './campaign.js'

// Coordinates in the rotating lower ring. Local +Z is out through the aperture.
export const stationDeck={floor:-108,ceiling:12.5,threshold:151,touchdown:92,stop:61,bays:10}
// Same local convention as the station. Gettysburg's openings face her bow,
// so the landing frame is rotated half a turn from the hull.
export const cruiserDeck={floor:-6.84,center:65.5,scale:240/347.64,lane:14,stop:0,threshold:11,touchdown:5}
export const localCruiser=s=>screenGroup(s).find(a=>a.code==='GB'&&!a.detached&&!a.jump)
export function trackCruiser(v,ship){
 const {scale,floor,center}=cruiserDeck
 v.yaw=Math.PI-ship.h*rad
 v.x=ship.x-center*scale*Math.sin(v.yaw)
 v.z=ship.z-center*scale*Math.cos(v.yaw)
 v.y=ship.y+floor*scale
}
export const stationYaw=t=>t*.02
const step=2*Math.PI/stationDeck.bays,rad=Math.PI/180
const ease=u=>u<=0?0:u>=1?1:u*u*(3-2*u)
export const padTurn=(t,release)=>Math.PI*ease((t-release+6)/3.6)
export const stationRelease=55,boardingLead=18,crewStagger=2
// As on Concordia, the lead asks Caernarvon for clearance once the station
// is close, and the comms officer answers when the request is over.
export const stationCall={range:1200,reply:7}
// Both pilots must be seated and both rolling ladders clear before pad rotation.
// Older saves with a short stop keep their original seated departure.
export function stationCycle(t,release,i){
 const exit=t-17-i*crewStagger,board=t-(release-boardingLead)-i*crewStagger
 if(release<48||exit<0||board>=8.5)return null
 return board<0?{returning:true,r:exit,t:0}:{returning:false,r:0,t:board}
}
const arc=(a,b,v,w,t,d)=>a+(b-a)*ease(t/d)+t*(1-t/d)*(v*(1-t/d)-w*t/d)
export function stationPoint(v,time,x,y,z){
 const angle=v.yaw??(stationYaw(time)+v.sector*step),c=Math.cos(angle),s=Math.sin(angle)
 return {x:v.x+x*c+z*s,y:v.y+y,z:v.z+z*c-x*s}
}
export function planVisit(s,flight,tick,cruiser){
 const base=cruiser??traffic(s)[0],lead=flight[0],x=lead.x-base.x,z=lead.z-base.z
 const duration=Math.max(10,Math.ceil(Math.hypot(x,z)/112))
 const gate=tick+60*duration
 // Pick the aperture that will face the incoming flight at intercept.
 const sector=Math.round((Math.atan2(x,z)-stationYaw(gate/60))/step)
 const origin=flight.map(({x,y,z,vx,vy,vz,h})=>({x,y,z,vx,vy,vz,h}))
 const v={x:base.x,y:base.y+stationDeck.floor,z:base.z,sector,origin,gate,duration,release:stationRelease}
 if(cruiser)trackCruiser(v,cruiser)
 else if(s.system)v.stationName=base.name
 return v
}
export const visitTime=(v,tick)=>(tick-v.gate)/60
export const bayNumber=v=>((v.sector+2)%10+10)%10+1
export function visitStatus(v,t){
 if(t<0)return 'Inbound'
 if(t<17)return 'Landing'
 if(v.release>=48){
  if(t<27)return 'Disembarking'
  if(t<v.release-boardingLead)return 'On deck · '+Math.ceil(v.release-boardingLead-t)+'s'
  if(t<v.release-6)return 'Boarding'
 }
 if(t<v.release-6)return 'Parked · '+Math.ceil(v.release-6-t)+'s'
 if(t<v.release-2)return 'Turning out'
 if(t<v.release)return 'Ready to launch'
 return 'Launching'
}

// Match both position and velocity at the rotating approach fix, then
// decelerate through the lip to wheel contact and finally the parking mark.
export function flyVisit(a,s,v,time,dt,ground,restPitch){
 const i=a.i%2,side=i?1:-1,t=visitTime(v,s.sectorTick),run=t-v.release-i*4
 const cruiser=v.yaw!=null
 const old={x:a.x,y:a.y,z:a.z},p=v.origin[i],x=side*(cruiser?cruiserDeck.lane:5)
 const {threshold,touchdown,stop}=cruiser?cruiserDeck:stationDeck
 const fix=cruiser?300:500,speed=cruiser?48:52
 let point,alt=ground,yaw=0
 if(t<0){
  const end=stationPoint(v,v.gate/60,x,6,fix)
  const next=stationPoint(v,v.gate/60+dt,x,6,fix-speed*dt)
  point={}
  for(const k of ['x','y','z'])point[k]=arc(p[k],end[k],p['v'+k],(next[k]-end[k])/dt,t+v.duration,v.duration)
  // Keep the wingman above the leader through the joining turn.
  point.y+=i*30*Math.sin(Math.PI*t/v.duration)**2
 }else{
  let z=stop
  if(cruiser){
   // Brake over the exposed apron. Only eleven units remain inside the lip.
   if(t<9)z=arc(fix,threshold,-speed,-4,t,9)
   else if(t<12)z=arc(threshold,touchdown,-4,-1.6,t-9,3)
   else if(t<17)z=arc(touchdown,stop,-1.6,0,t-12,5)
   else if(run>0)z=run<4?arc(stop,threshold,0,8,run,4):run<7?threshold+8*(run-4)+15*(run-4)**2:170+98*(run-7)
  }else if(t<9)z=arc(500,threshold,-52,-25,t,9)
  else if(t<12)z=arc(threshold,touchdown,-25,-12,t-9,3)
  else if(t<17)z=arc(touchdown,stop,-12,0,t-12,5)
  else if(run>0)z=run<4?arc(stop,threshold,0,57,run,4):run<7?threshold+57*(run-4)+8*(run-4)**2:394+105*(run-7)
  alt+=(6-ground)*(1-ease((t-6)/6)+ease(run/3.5))
  if(run>5)alt+=325*ease((run-5)/7)
  yaw=side*padTurn(t,v.release)/rad
  point=stationPoint(v,time,x,alt,z)
 }
 Object.assign(a,point)
 for(const k of ['x','y','z'])a['v'+k]=(a[k]-old[k])/dt
 a.dx=a.vx-s.vx;a.dy=a.vy;a.dz=a.vz-s.vz
 const course=Math.atan2(a.vx,-a.vz)/rad
 const target=-(v.yaw??(stationYaw(time)+v.sector*step))/rad+yaw
 const diff=(u,w)=>((u-w+180)%360+360)%360-180
 const heading=t<0?course+diff(target,course)*ease((t+3)/3):target
 const turn=Math.max(-65,Math.min(65,diff(heading,a.h)/dt))
 a.h=(a.h+turn*dt+360)%360;a.turn=turn;a.swing=0
 a.bank+=((t<-2?Math.max(-50,Math.min(50,-turn*.65)):0)-a.bank)*dt*4
 const pitch=t<0||run>4?Math.atan2(a.vy,Math.hypot(a.vx,a.vz))/rad:
  restPitch*(1-ease((alt-ground)/.35))+5*Math.sin(Math.PI*ease(run/3.5))
 a.pitch+=(pitch-a.pitch)*dt*5
 a.visit={height:alt,cycle:stationCycle(t,v.release,i),gear:ease((t-7)/3)*(1-ease((run-.2)/1.2)),
  power:t<17?.63*(1-ease((t-11)/6)):launchPower(railRelease+run),boost:ease(run/.25)}
 if(v.stationName)a.visit.stationName=v.stationName
}
