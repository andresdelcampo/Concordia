import {arrival} from './reactor.js'
// Original sector layout. Positions are schematic, all destinations are direct.
export const systems=[
 {name:'Gwynedd',station:{name:'Caernarvon Station',x:720,z:-2520},x:39,y:48,sun:0xfff0de,nav:[[250,-2200],[2550,-3800],[-1800,-4700]]},
 {name:'Niven',rendezvous:{x:-2340,z:-950},x:16,y:20,sun:0xffc48a,nav:[[-1400,-1600],[-3200,700],[1800,2300]]},
 {name:'Ghorah Khar',station:{name:'Olympus Station',x:940,z:-1790},x:72,y:18,sun:0xaccaff,nav:[[1900,-900],[3000,2450],[-2500,-3200]]},
 {name:'Heaven’s Gate',rendezvous:{x:-1720,z:1590},x:83,y:65,sun:0xffaea1,nav:[[-2400,600],[-800,3300],[3400,200]]},
 {name:'Pembroke',station:{name:'Pembroke Station',x:2070,z:3450},x:52,y:81,sun:0xffdf96,nav:[[1400,2400],[2800,-3200],[-3700,-400]]},
 {name:'Tesla',rendezvous:{x:-2140,z:710},x:14,y:73,sun:0xb7faff,nav:[[-1200,1400],[2000,1100],[700,-3800]]},
 // The Empire's headquarters in Enigma. Off the charts until somebody finds it.
 {name:'K’tithrak Mang',hostile:true,base:{x:3150,y:-40,z:-1900},rendezvous:{x:-2400,z:900},x:88,y:39,sun:0xff9a62,nav:[[2450,-1750],[-1500,-2600],[900,3100]]}
]
export const charted=(s,i)=>!systems[i].hostile||!!s.war?.found
export const systemOf=s=>systems[s.system??0]
export const surveys=(w,s)=>s.system?w.surveys[s.system]:w.scans
export const flashTicks=120
// Shared by formation jumps and single ships. Phase runs from -1 to +1.
export const jumpTravel=850,jumpGateAhead=585,jumpVanish=810
export function jumpPhase(p){
 const t=1-Math.abs(p),u=Math.max(0,Math.min(1,(t-.69)/(.97-.69)))
 return {side:p<0?1:-1,t,travel:jumpTravel*t**3,peak:u*u*(3-2*u)}
}
export const airborne=a=>a.mode!=='bay'&&a.mode!=='away'
export const aboard=wing=>wing.every(a=>a.mode==='away'||a.mode==='bay'&&!a.deck.prep)

// A launch can still be on the rails. Landing begins inside the recovery gate.
export function outside(s,a){
 if(a.mode!=='launch')return a.mode==='patrol'||a.mode==='return'
 const h=s.h*Math.PI/180
 return (a.z-s.z)*Math.cos(h)-(a.x-s.x)*Math.sin(h)<-216
}

export const followsJump=a=>a.type===4&&a.mode==='patrol'&&!a.fault&&!a.battle?.disabled
export function progressJump(s,wing,emit){
 const j=s.jump
 if(!j)return
 if(j.phase==='recall'){
  if(!aboard(wing))return
  j.phase='charge'
 }
 if(j.phase==='charge'){
  if(s.reactor.jump<100)return
  j.phase='jump'
 }
 if(++j.ticks===flashTicks){
  // Off-system flights retain their last position and their exact pilot and tail.
  const rendezvous=wing.find(a=>a.away?.system===j.to)?.away
  const x=rendezvous?.x??0,z=rendezvous?.z??0
  for(const a of wing){
   if(a.mode==='away'){
    if(a.away.system!==j.to)continue
    delete a.away
    a.mode='return';a.u=0
    // The flight asks for clearance once it is close to the carrier.
    delete a.deck.called
   }else if(followsJump(a)){
    a.x+=x-s.x;a.z+=z-s.z
    a.mission='recover'
    delete a.intercept
   }else if(outside(s,a)){
    a.away={system:s.system,x:s.x,z:s.z}
    a.mode='away';a.mission='recover';a.u=0
    a.deck.wave=0;a.deck.retried=false
    delete a.final;delete a.formationStart;delete a.gateSpeed
    emit('leftBehind',a.id)
   }else{
    a.x+=x-s.x;a.z+=z-s.z
   }
  }
  for(const a of s.escorts??[]){a.x+=x-s.x;a.z+=z-s.z}
  s.x=x;s.z=z
  arrival(s)
  if(s.raid?.spawnTick!=null)delete s.raid
  if(s.raid){
   s.raids.records[s.system]=s.raid
   delete s.raid
  }
  delete s.skirmish
  s.system=j.to
  emit('arrival',s.id)
 }
 if(j.ticks===2*flashTicks)s.jump=null
}
