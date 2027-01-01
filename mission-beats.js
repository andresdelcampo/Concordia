import {specs} from './wc2-data.js'
import {waypoints,traffic,convoyStage,jumpRoute} from './traffic.js'
import {outbound,routeFor,routeLabel} from './missions.js'
import {bayNumber} from './station-flight.js'
import {names} from './patrol.js'
import {systemOf} from './systems.js'
import {composition,recordOf,adrift,cloaked,rosterOf,atStation,finalRecord,currentOp} from './war.js'

// Title cards for the moments of a sortie, so a flight can be followed from
// any camera: where the flight is, what it is doing and what happens next.
const flightOf=r=>names[r.team]+' flight'
const nav=n=>'Nav '+(n+1)
export function missionBeat(s,craft,{type,id,relay}){
 const [station,ship,,contact]=traffic(s),convoy=ship?ship.name+' convoy':''
 if(type==='convoyDocked')return [station.name,convoy+' docked · unloading relief cargo']
 if(type==='convoyJumpOut')return ['Jump detected',convoy+' has jumped out of '+systemOf(s).name]
 if(type==='convoyJumpIn')return ['Jump detected',convoy+' has jumped in on the '+station.name+' lane']
 const a=craft.find(f=>f.id===id),r=a&&(routeFor(s,a)??(s.debrief?.team===a.i>>1?s.debrief:null))
 if(!r)return null
 const who=flightOf(r)
 if(type==='gettysburgOutbound')return ['TCS Gettysburg',who+' · Approach over the bow']
 if(type==='gettysburgCleared')return ['Gettysburg · Flight deck',who+' cleared to land']
 if(type==='gettysburgClear')return ['Clear of Gettysburg',who+' returning to Concordia']
 if(type==='stationOutbound')return [station.name,who+' · Proceed to the lower ring']
 if(type==='stationCleared')return ['Bay '+bayNumber(r.visit),who+' cleared to land']
 // Keep the pilot and launch officer close-ups free of title cards.
 if(type==='stationClear')return ['Clear of '+r.title,who+' returning to Concordia']
 if(r.nav!=null){
  const op=r,wave=r.record===finalRecord?currentOp(s)?.tries:0,title=r.title+(wave?' · Wave '+(wave+1):'')
  if(r.task==='rescue'){
   if(type==='navOutbound')return [title,'Distress beacon at '+nav(r.nav)+' · '+who+' outbound with a Broadsword']
   if(type==='navAmbush')return [title,composition(recordOf(op)[2])+' got here first · '+who+' engaging']
   if(type==='navArrival')return [title,r.cold?'No signal · '+who+' searching':'Pilot in sight · Broadsword on the tractor beam']
   if(type==='navClear')return r.cold?null:['Pilot aboard',who+' returning to Concordia']
  }
  if(type==='navOutbound')return [title,composition(rosterOf(s,op))+' at '+(atStation(s,r)?systemOf(s).station.name:nav(r.nav))]
  if(type==='navAmbush')return [title,who+' engaging'+(r.task==='strike'?' · Broadswords on the way':'')]
  if(type==='navArrival')return [title,who+' sweeping the area for survivors']
  if(type==='navClear')return null
 }else if(r.task==='identify'){
  if(type==='navOutbound')return [nav(0)+' · Contact check',who+' outbound to an unidentified contact']
  if(type==='navArrival')return [nav(0)+' · Contact check',who+' closing on '+contact.name+' · reading the transponder']
  if(type==='navClear')return ['Contact identified','Transponder confirmed · '+who+' returning to Concordia']
 }else if(r.task==='supply'){
  if(type==='navOutbound')return [nav(0)+' · Rendezvous',who+' outbound to meet the '+convoy]
  if(type==='navArrival'&&relay===0)return [nav(0)+' · Rendezvous',who+' joining the '+convoy]
  if(type==='escortJoined')return [nav(1)+' · Convoy escort',who+' escorting the '+convoy+' to '+station.name]
  if(type==='convoyArrived')return [station.name,who+' covering transfer · '+jumpRoute(r.system,r.jumpNav)]
  if(type==='navClear'&&relay===2)return ['Escort complete',who+' returning to Concordia']
 }else{
  if(type==='navOutbound')return ['Nav patrol',who+' outbound to '+nav(r.leg)]
  if(type==='navArrival')return [nav(relay),who+' on station · sweeping the area']
  if(type==='navClear')return [nav(relay)+' clear',relay===2?who+' returning to Concordia':who+' proceeding to '+nav(relay+1)]
 }
 if(type==='reserveFuel')return ['Fuel reserve',who+' returning to Concordia']
 if(type==='debrief'&&s.debrief?.end!=null)return ['Flight recovered',who+' · '+(s.debrief.title??'Nav patrol')+' · '+s.debrief.reason+(s.debrief.kills?' · '+s.debrief.kills+(s.debrief.kills>1?' kills':' kill'):'')]
 return null
}

// One line for the corner of the screen while a flight is out.
export function objective(s,craft){
 const r=s.routes?.find(r=>r.visit)??outbound(s)
 if(!r)return ''
 const lead=craft[r.team*2],[station,ship,,contact]=traffic(s),who=names[r.team].toUpperCase()
 const far=(x,z)=>(Math.hypot(lead.x-x,lead.z-z)/1000).toFixed(1)+' km'
 if(r.fighting&&!cloaked(s.skirmish)){
  const count=s.skirmish.ships.length-s.skirmish.kills
  if(r.task==='supply'){
   const hulls=s.fleet.ports[s.system].hulls
   return who+' · '+count+' hostile · Hulls '+hulls.map(h=>Math.ceil(h.armor/1.8)+'%').join(' / ')
  }
  if(r.nav!=null){
   const big=s.skirmish.ships.find(a=>a.capital&&!a.destroyed&&!a.gone)
   return who+' · '+r.title+' · '+count+' hostile'+(big?' · '+big.name.replace('Kilrathi ','')+' hull '+Math.ceil(100*big.armor/specs[big.type].armor)+'%':'')
  }
  return who+' · '+nav(r.leg)+' · '+count+' hostile · Scan on hold'
 }
 if(r.phase==='launch')return who+' · Launching'
 if(r.station)return r.title+' · '+routeLabel(r)
 if(r.task==='rescue'&&adrift(s)){
  const left=Math.max(0,Math.ceil((adrift(s).until-s.sectorTick)/60))
  return who+' · '+(r.scan?'Tractor beam · '+Math.floor(r.scan/4.8)+'%':'Distress beacon · '+far(...waypoints(s,r)[0])+' · Life support '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'))
 }
 if(r.nav!=null)return who+' · '+r.title+' · '+far(...waypoints(s,r)[0])
 if(r.task==='identify')return who+' · Contact check · '+contact.name+' · '+far(contact.x,contact.z)
 if(r.task==='supply'){
  if(r.leg===0)return who+' · Rendezvous with '+ship.name+' · '+far(ship.x,ship.z)
  if(r.leg===1){
   const c=convoyStage(s)
   return who+' · Escorting '+ship.name+' to '+station.name+' · '+(c?Math.max(0,Math.ceil(c.transit-c.age))+' s out':'')
  }
  const c=convoyStage(s)
  if(c?.stage==='docked')return who+' · Covering transfer at '+station.name+' · '+Math.ceil(c.docked-c.age)+' s'
  return who+' · Escorting '+ship.name+' · '+jumpRoute(r.system,r.jumpNav)+' · '+far(...systemOf(s).nav[r.jumpNav??2])
 }
 const [x,z]=systemOf(s).nav[r.leg]
 return who+' · '+nav(r.leg)+' · '+(r.scan?'Sweeping':far(x,z))
}
