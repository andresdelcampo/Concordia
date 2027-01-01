import {strikePoint} from './war.js'
import {systems,systemOf,flashTicks,jumpGateAhead,jumpVanish,jumpPhase} from './systems.js'

// Closed civilian lanes are sampled from the world clock. A ship continues
// along its route even while the player is visiting another system.
const ports=['Lark','Pelican','Mirage','Halo','Keel','Aurora','Relay']
const haulers=['Mistral','Aster','Kestrel','Seabird','Argo','Harrier','Wren']
const lanes=[[1.45,1250,1570,.009],[1.345,1250,1570,.009]]
const smooth=u=>u*u*(3-2*u)
const bearing=(vx,vz)=>(360+Math.atan2(vx,-vz)*180/Math.PI)%360
const turn=(a,b,u)=>(a+((b-a+540)%360-180)*u+360)%360
// Open systems transfer cargo alongside a relief cruiser at a fixed rendezvous.
const terminalAt=i=>systems[i].station??systems[i].rendezvous
// The terminal is a WC2 star base, 610 units across its hull, but its spinning
// docking arms sweep a circle 440 units in radius. Ships berth either side of
// it, across the departure track, clear of the arms, so both pull straight out
// past it, and every lane keeps its centreline this far from the hub.
export const stationReach=440,berth=520,laneClearance=600
// A closed lane is an ellipse around a nav point. Where it would cross a star
// base, scale it (as little as possible) until it passes clear.
const fits=new Map()
export function laneScale(i,center,rx,rz){
 const station=systems[i].station,key=i+':'+center+':'+rx+':'+rz
 if(!station)return 1
 if(!fits.has(key)){
  const [nx,nz]=systems[i].nav[center]
  const clear=k=>{
   for(let a=0;a<2*Math.PI;a+=Math.PI/360)
    if(Math.hypot(nx+k*rx*Math.sin(a)-station.x,nz+k*rz*Math.cos(a)-station.z)<laneClearance)return false
   return true
  }
  let best=1
  for(let step=0;step<=150&&!clear(best);step++)
   best=[1+step/100,1/(1+step/100)].find(clear)??best
  fits.set(key,best)
 }
 return fits.get(key)
}
function laneAt(i,[phase,rx,rz,rate],t,center=0){
 const [nx,nz]=systems[i].nav[center],k=laneScale(i,center,rx,rz),a=phase+t*rate+i*.8
 return {x:nx+k*rx*Math.sin(a),z:nz+k*rz*Math.cos(a),vx:k*rx*Math.cos(a)*rate,vz:-k*rz*Math.sin(a)*rate}
}
// The route from a lane to a berth on the circle of radius r around the
// terminal: straight in when that line stays outside the circle, otherwise
// along a tangent and then around the circle, the shorter way.
function approach(from,to,port,r){
 const dx=to.x-from.x,dz=to.z-from.z,straight=Math.hypot(dx,dz)
 const line={length:straight,at:s=>({x:from.x+dx*s/straight,z:from.z+dz*s/straight,tx:dx/straight,tz:dz/straight})}
 if(dx*(to.x-port.x)+dz*(to.z-port.z)<=0)return line
 const ax=from.x-port.x,az=from.z-port.z,da=Math.hypot(ax,az)
 if(da<=r)return line
 const fa=Math.atan2(az,ax),fb=Math.atan2(to.z-port.z,to.x-port.x),alpha=Math.acos(r/da)
 const wrap=a=>(a%(2*Math.PI)+2*Math.PI)%(2*Math.PI)
 const sweeps=[[1,wrap(fb-fa-alpha)],[-1,wrap(fa-alpha-fb)]]
 const [dir,sweep]=sweeps[0][1]<=sweeps[1][1]?sweeps[0]:sweeps[1]
 const ft=fa+dir*alpha,tangent=da*Math.sin(alpha),arc=sweep*r
 const tx0=port.x+r*Math.cos(ft),tz0=port.z+r*Math.sin(ft)
 return {length:tangent+arc,at:s=>{
  if(s<tangent){const u=s/tangent;return {x:from.x+(tx0-from.x)*u,z:from.z+(tz0-from.z)*u,tx:(tx0-from.x)/tangent,tz:(tz0-from.z)/tangent}}
  const a=ft+dir*Math.min(arc,s-tangent)/r
  return {x:port.x+r*Math.cos(a),z:port.z+r*Math.sin(a),tx:-dir*Math.sin(a),tz:dir*Math.cos(a)}
 }}
}
// Civilian routes in this campaign. Each pair lists the systems reached
// through Nav 2 and Nav 3 respectively. Nav 1 is the inbound traffic lane.
const exits=[[4,1],[5,0],[4,3],[2,5],[2,0],[3,1],[3,2]]
export function planJumpNav(s){
 const i=s.system,port=s.fleet.ports[i]
 // Alternate outbound freight runs locally. A retry keeps its assignment.
 return 1+(i+port.deliveries)%2
}
export function jumpRoute(i,nav=2){
 return 'Nav '+(nav+1)+' to '+systems[exits[i][nav-1]].name
}
function departure(i,nav=2){
 const port=terminalAt(i),[x,z]=systems[i].nav[nav]
 const dx=x-port.x,dz=z-port.z,d=Math.hypot(dx,dz)
 return {x,z,ex:dx/d,ez:dz/d,d}
}
function berthAt(i,j,{ex,ez}){
 const port=terminalAt(i),side=j?berth:-berth
 return {x:port.x-side*ez,z:port.z+side*ex}
}

// An escorted convoy, in seconds from the rendezvous: transit to the terminal
// berths, unload, pull away, jump out; the next convoy jumps in on the lane.
export const unloadTime=30,awayTime=75
// Convoys jump the way Concordia does: a 2 s surge into a blue-white star that
// opens ahead, which then collapses; an arrival mirrors it out of a star astern.
// Concordia (435 units long) surges 850 units toward a star 585 ahead and is
// gone at 810. A transport does the same, scaled to its own length.
export const reliefLength=240
export const jumpTime=flashTicks/60,convoyLengths=[122,110]
export function jumpAt(a,p,length,arriving){
 // Only one side of a solo jump exists in this system. Keep the star
 // on that side throughout the flare, including while the hull is hidden.
 const {t,travel}=jumpPhase(p),k=length/435,side=arriving?-1:1
 const h=a.h*Math.PI/180,fx=Math.sin(h),fz=-Math.cos(h)
 const gate={x:a.x+fx*side*jumpGateAhead*k,y:a.y,z:a.z+fz*side*jumpGateAhead*k}
 a.jump={p,size:k,gate,arriving}
 a.flash=Math.max(t,.001)
 a.gone=travel>=jumpVanish||(arriving?p<0:p>=0)
 if(a.gone)Object.assign(a,{x:gate.x,z:gate.z})
 else{a.x+=fx*side*travel*k;a.z+=fz*side*travel*k}
}
export function convoyStage(s,tick=s.sectorTick??0,i=s.system??0){
 const start=s.fleet?.ports[i]?.convoy
 if(start==null)return null
 const exit=departure(i,s.fleet.ports[i].jumpNav)
 const t0=start/60,lead=laneAt(i,lanes[0],t0),first=berthAt(i,0,exit)
 const transit=Math.min(90,Math.max(45,approach(lead,first,terminalAt(i),berth).length/30))
 // Smooth acceleration and braking peak at 1.5 times average speed.
 const departTime=Math.max(32,exit.d*1.5/85)+jumpTime
 const docked=transit+unloadTime,leave=docked+departTime,back=leave+awayTime,age=tick/60-t0
 const stage=age<transit?'transit':age<docked?'docked':age<leave?'departing':age<back?'away':'lane'
 return {start:t0,age,transit,docked,leave,back,stage,exit}
}
function convoyShip(i,j,ship,c){
 const from=laneAt(i,lanes[j],c.start),to=berthAt(i,j,c.exit)
 const route=approach(from,to,terminalAt(i),berth),end=route.at(route.length)
 const path=bearing(end.tx,end.tz)
 if(c.stage==='transit'){
  const u=c.age/c.transit,f=smooth(u),rate=6*u*(1-u)/c.transit
  const p=route.at(route.length*f),v=route.length*rate
  Object.assign(ship,{x:p.x,z:p.z,vx:p.tx*v,vz:p.tz*v,
   h:turn(bearing(from.vx,from.vz),bearing(p.tx,p.tz),smooth(Math.min(1,c.age/8)))})
  return
 }
 // Turn during unloading. Tighten formation only once clear of the terminal.
 // Offset the flare origins so the two gates straddle the assigned jump point.
 const {x,z,ex,ez}=c.exit,side=j?1:-1
 const duration=c.leave-c.docked-jumpTime,u=Math.max(0,Math.min(1,(c.age-c.docked)/duration))
 const f=smooth(u),rate=6*u*(1-u)/duration
 const v=Math.max(0,2*u-1),across=side*(berth-110)
 const shift=across*smooth(v),drift=across*12*v*(1-v)/duration
 const ahead=jumpGateAhead*convoyLengths[j]/435
 const runX=x-ex*ahead-side*berth*ez-to.x,runZ=z-ez*ahead+side*berth*ex-to.z
 Object.assign(ship,{x:to.x+runX*f+ez*shift,z:to.z+runZ*f-ex*shift,
  vx:runX*rate+ez*drift,vz:runZ*rate-ex*drift,
  h:turn(path,bearing(ex,ez),smooth(Math.min(1,(c.age-c.transit)/24)))})
 // Gone from the jump until the next convoy arrives.
 ship.gone=c.age>=c.leave
}
export function traffic(s){
 if(s.model!==1)return []
  const i=s.system??0,t=(s.sectorTick??0)/60
 const base=systemOf(s).station
 const receiver='TCS '+['Wayfarer','Vigilant','Prospect','Dawn','Cedar','Beacon','Sentinel'][i]
 // Slot zero supplies the transfer waypoint even before a receiver arrives.
 const destination={name:receiver,kind:base?'station':'rendezvous',gone:!base,tag:'ST',...terminalAt(i),y:-240,h:0,vx:0,vz:0}
 function lane(name,kind,tag,phase,y,rx,rz,rate,center=0){
  const {x,z,vx,vz}=laneAt(i,[phase,rx,rz,rate],t,center)
  return {name,kind,tag,x,z,y,vx,vz,h:bearing(vx,vz)}
 }
 const known=s.fleet?.ports[i].identified
 const freighter=lane(haulers[i],'freighter','FT',lanes[0][0],-152,...lanes[0].slice(1))
 const tender=lane(haulers[i]+' II','tender','TN',lanes[1][0],-188,...lanes[1].slice(1))
 const c=convoyStage(s)
 // A fresh convoy drops out of jump on the lane.
 const arriving=!!c&&Math.abs(c.age-c.back)<jumpTime
 if(c&&c.stage!=='lane'&&!arriving)for(const [j,a] of [freighter,tender].entries())convoyShip(i,j,a,c)
 if(c)for(const [j,a] of [freighter,tender].entries()){
  const p=(c.age-(arriving?c.back:c.leave))/jumpTime
  if(Math.abs(p)<1)jumpAt(a,p,convoyLengths[j],arriving)
 }
 if(c&&c.age<c.back-jumpTime){
  const port=s.fleet.ports[i]
  for(const [j,a] of [freighter,tender].entries()){
   const hull=port.hulls?.[j]
   if(hull){
    a.shield=hull.shield;a.armor=hull.armor
    if(!a.armor){a.gone=true;delete a.jump}
   }
  }
 }
 const courier=lane(known?ports[i]+' Express':'Unknown '+(i+1),known?'courier':'contact','CX',2,-125,1750,1040,-.018)
 const relief=lane(receiver,'relief cruiser','RF',1,-390,1470,910,.006,1)
 const {ex,ez}=c?.exit??departure(i)
 if(!base)Object.assign(relief,terminalAt(i),{y:destination.y,vx:0,vz:0,h:bearing(ex,ez)})
 const support={...relief,name:ports[i]+' Supply',kind:'auxiliary',tag:'AX',y:-355,
  x:relief.x+300*Math.cos(relief.h*Math.PI/180),z:relief.z+300*Math.sin(relief.h*Math.PI/180)}
 // A relayed distress call diverts the local auxiliary alongside the tender.
 // Both endpoints move. Include the blend derivative in the reported velocity.
 const aid=s.fleet?.ports[i].aid
 if(aid!=null&&!tender.gone){
  const age=t-aid/60,u=Math.max(0,Math.min(1,age/75,(195-age)/75))
  const blend=u*u*(3-2*u),rate=6*u*(1-u)*(age<75?1:-1)/75
  const dx=tender.x-support.x,dz=tender.z-support.z
  support.vx+=(tender.vx-support.vx)*blend+dx*rate
  support.vz+=(tender.vz-support.vz)*blend+dz*rate
  support.x+=dx*blend;support.z+=dz*blend
  if(u>0)support.h=bearing(support.vx,support.vz)
 }
 // A receiver stays until the convoy clears. A distress relay calls in
 // both ships for the entire diversion, including the return to formation.
 const transfer=!base&&c&&[c.start,c.start+c.leave+3]
 const rescue=aid!=null&&[aid/60,aid/60+195]
 function deploy(ship,length,windows){
  const active=windows.filter(w=>w&&t>=w[0]&&t<w[1]+2*jumpTime)
  if(!active.length){ship.gone=true;return}
  const age=t-Math.min(...active.map(w=>w[0]))
  const remaining=Math.max(...active.map(w=>w[1]))-t
  if(age<2*jumpTime)jumpAt(ship,age/jumpTime-1,length,true)
  else if(remaining<=0)jumpAt(ship,-remaining/jumpTime-1,length,false)
 }
 deploy(relief,reliefLength,[transfer,rescue])
 deploy(support,104,[rescue])
 const all=[destination,freighter,tender,courier,relief,support]
 // No civilian flies behind enemy lines.
 if(systemOf(s).hostile)for(const a of all){a.gone=true;delete a.jump}
 return all
}
// Supply: meet the freighter, escort it to the terminal, then cover the assigned jump point.
export function waypoints(s,r){
 if(!r?.task)return systemOf(s).nav
 if(r.nav!=null)return [strikePoint(s,r)]
 const ships=traffic(s)
 const point=a=>[a.x,a.z]
 return r.task==='identify'?[point(ships[3])]:[point(ships[1]),point(ships[0]),systemOf(s).nav[r.jumpNav??2]]
}
export const transportHulls=()=>Array.from({length:2},()=>({shield:60,armor:180}))
export const newPorts=()=>systems.map(()=>({identified:false,deliveries:0}))
