import {pair,pairOf,ready,names} from './patrol.js'
import {surveys,systemOf,systems} from './systems.js'
import {waypoints,traffic,convoyStage,transportHulls} from './traffic.js'
import {verdict,reelTicks} from './war.js'
import {planVisit,visitTime,visitStatus,boardingLead,stationCall,bayNumber,localCruiser} from './station-flight.js'

export const scanRadius=270,scanTicks=120
const scanNeed=r=>r.task==='rescue'&&!r.cold?reelTicks:scanTicks
export const outbound=s=>s.routes?.find(r=>!r.reason)
export const routeFor=(s,a)=>s.routes?.find(r=>r.team===pairOf(a))

// Where this fighter is heading now: its flight's current nav point, the
// convoy, the station, or home to Concordia. Drives the cockpit nav page
// and the HUD nav cross.
export function destinationOf(s,a){
 const r=routeFor(s,a),home={point:s,name:'TCS CONCORDIA'}
 if(!r||r.reason||r.end!=null||a.mode==='return'||a.mode==='bay')return home
 const station=systemOf(s).station
 if(r.cruiser)return {point:r.visit??localCruiser(s),name:'TCS GETTYSBURG'}
 if(r.station){
  const v=r.visit,[base]=traffic(s)
  return {point:{x:v?.x??base.x,y:v?.y??base.y,z:v?.z??base.z,kind:'relay'},name:(station?.name??base.name).toUpperCase()}
 }
 const targets=waypoints(s,r)
 if(!(r.leg<targets.length))return home
 const [x,z]=targets[r.leg],point={x,y:0,z,kind:'relay'}
 const navName=i=>'NAV 0'+(i+1)
 if(r.nav!=null)return {point,name:r.title.toUpperCase()}
 if(r.task==='identify')return {point,name:traffic(s)[3].name.toUpperCase()}
 if(r.task==='supply'){
  const ships=traffic(s)
  const name=[ships[1].name,station?.name??ships[0].name,navName(r.jumpNav??2)][r.leg]
  return {point,name:name.toUpperCase()}
 }
 return {point,name:navName(r.leg)}
}

// A spare pair can make a port call alongside the current mission. Reserve
// the visit slot until both visitors have cleared the host's deck.
export function navTeams(s,craft,visit=false){
 if(s.model!==1||s.jump||s.watch||s.ops.incident||s.routes?.some(r=>r.visit||!r.reason&&(!visit||r.station)))return []
 return [0,1,2].filter(n=>pair(craft,n).every(a=>ready(a)&&a.mission!=='patrol'&&a.frame.condition>=80&&!routeFor(s,a)))
  .sort((i,j)=>craft[2*i].sorties-craft[2*j].sorties)
}
export const availableTeam=(s,craft)=>navTeams(s,craft)[0]

export function dispatch(s,craft,tick,order,choice,visit){
 const teams=navTeams(s,craft,!!visit),team=choice==null?teams[0]:teams.includes(choice)?choice:undefined
 if(team===undefined)return false
 const flight=pair(craft,team)
 s.routes??=[]
 s.routes.push({team,system:s.system,start:tick,leg:0,scan:0,phase:'launch',...visit,
  pilots:flight.map(a=>a.pilot.callsign),frames:flight.map(a=>a.frame.id)})
 for(const a of flight)order(a,'patrol')
 return true
}

export function returnFlight(s,craft,order,reason='Recalled',r=outbound(s)){
 if(!r||r.reason)return false
 if(r.fighting){
  r.fighting=false
  if(!s.skirmish?.escort&&!s.skirmish?.strike)delete s.skirmish
 }
 r.phase='return'
 r.reason=reason
 if(r.visit){
  const t=visitTime(r.visit,s.sectorTick)
  // Once committed, clear the station under power before steering home.
  if(t>=-2)r.visit.release=Math.min(r.visit.release,Math.max(48,Math.ceil(t)+boardingLead))
  else{
   delete r.visit
   for(const a of pair(craft,r.team))delete a.visit
  }
 }
 for(const a of pair(craft,r.team))order(a,'recover')
 return true
}

export function progressRoutes(w,s,craft,order,emit){
 if(!s.routes?.length)return
 // If two pairs recover on one tick, leave the fleet assignment in
 // s.debrief for runFleet to credit after this loop.
 for(const r of [...s.routes].sort((a,b)=>Number(!!a.assignment)-Number(!!b.assignment))){
  const flight=pair(craft,r.team),lead=flight[0]
  if(r.visit){
   const v=r.visit,t=visitTime(v,w.tick)
   const call=stage=>r.cruiser?'gettysburg'+stage:'station'+stage
   r.status=visitStatus(v,t)
   // Ask within range of the station, or late enough that the answer
   // still comes before the approach fix.
   if(t<0&&v.called==null&&(Math.hypot(lead.x-v.x,lead.z-v.z)<=stationCall.range||t>=-stationCall.reply)){
    v.called=w.tick
    emit(call('Inbound'),lead.id)
   }
   if(v.called!=null&&w.tick-v.called===stationCall.reply*60)emit(call('Cleared'),lead.id,r.cruiser?undefined:bayNumber(v))
   if(t===0)emit(call('Approach'),lead.id)
   if(t===12)for(const a of flight)emit(call('Touchdown'),a.id)
   if(t===17)emit(call('Parked'),lead.id)
   if(t===v.release-4)emit(call('Launch'),lead.id)
   for(const a of flight)if(t===v.release+4*(a.i%2))emit(call('Go'),a.id)
   if(!flight.some(a=>a.mode==='away')&&t<v.release+16)continue
   delete r.visit
   for(const a of flight)delete a.visit
   if(!r.reason){
    r.leg=1
    returnFlight(s,craft,order,'Complete',r)
    emit(call('Clear'),lead.id)
   }
  }
  if(r.reason){
   if(flight.some(a=>a.mode==='away'))r.reason='Left behind'
   else if(!flight.every(a=>a.mode==='bay'&&!a.deck.prep))continue
   s.debrief={...r,end:w.tick}
   s.routes.splice(s.routes.indexOf(r),1)
   emit('debrief',lead.id)
   continue
  }
  if(r.loss||flight[r.task==='rescue'||r.nav!=null&&s.skirmish?.strike?'every':'some'](a=>a.battle?.disabled)){
   returnFlight(s,craft,order,r.loss?'Transport lost':'Combat damage',r)
   continue
  }
  if(flight.some(a=>a.fault)){
   returnFlight(s,craft,order,'Emergency',r)
   continue
  }
  if(!flight.every(a=>a.mode==='patrol'))continue
  // Budget the flight back to a moving deck, plus approach and holding.
  if(flight.some(a=>a.fuel<=11+Math.hypot(a.x-s.x,a.z-s.z)*.0028)){
   returnFlight(s,craft,order,'Fuel reserve',r)
   emit('reserveFuel',lead.id)
   continue
  }
  if(r.fighting)continue
  if(r.phase==='launch'){
   if(!flight.every(a=>a.u>=1.6))continue
   r.phase='enroute'
   if(r.station){
    r.visit=planVisit(s,flight,w.tick,r.cruiser?localCruiser(s):null)
    r.status='Inbound'
    emit(r.cruiser?'gettysburgOutbound':'stationOutbound',lead.id)
    continue
   }
   emit('navOutbound',lead.id,r.leg)
  }
  const targets=waypoints(s,r),[x,z]=targets[r.leg]
  if(r.task==='supply'&&r.leg>0){
   const stage=convoyStage(s,w.tick)?.stage
   if(r.leg===2){
    if(stage!=='away'&&stage!=='lane')continue
    emit('navClear',lead.id,r.leg)
    r.leg++
    returnFlight(s,craft,order,'Complete',r)
    continue
   }
   if(stage==='transit')continue
   emit('navClear',lead.id,r.leg)
   emit('convoyArrived',lead.id,r.leg)
   r.leg++;r.scan=0;r.phase='escort'
   continue
  }
  // A convoy that has jumped out leaves nothing to meet until the next one arrives.
  if(r.task==='supply'&&r.leg===0&&traffic(s)[1].gone)continue
  if(!flight.every(a=>Math.hypot(a.x-x,a.z-z)<=scanRadius))continue
  if(!r.scan){
   r.phase='survey'
   emit('navArrival',lead.id,r.leg)
  }
  r.scan++
  if(!r.task){
   const scans=surveys(w,s)
   scans[r.leg]=Math.max(scans[r.leg],r.scan/scanTicks)
  }
  if(r.scan<scanNeed(r))continue
  emit('navClear',lead.id,r.leg)
  r.leg++;r.scan=0
  if(r.task==='supply'&&r.leg===1){
   Object.assign(s.fleet.ports[s.system],{convoy:w.tick,jumpNav:r.jumpNav??2,lost:null,hulls:transportHulls(),attack:r.start})
   r.phase='escort'
   emit('escortJoined',lead.id,0)
   continue
  }
  if(r.leg===targets.length)returnFlight(s,craft,order,verdict(r),r)
  else r.phase='enroute'
 }
}

export function routeLabel(r){
 const name=names[r.team]+' · '
 const report=r.kills?' · '+r.kills+(r.kills>1?' kills':' kill'):''
 if(r.fighting)return name+(r.nav!=null?r.title:r.task?'Defending convoy':'Nav '+(r.leg+1))+' · In combat'+report
 if(r.station)return name+(r.end!=null?r.title+' · '+r.reason:r.visit?r.status:r.reason?'Returning':'Launching')
 if(r.task){
  const leg=r.nav!=null?r.title:r.task==='identify'?'Contact check':['Rendezvous','Escorting convoy','Escorting to Nav '+((r.jumpNav??2)+1)][r.leg]
  return name+(r.end!=null?r.title+' · '+r.reason+report:r.reason?'Returning':r.phase==='launch'?'Launching':leg)
 }
 if(r.end!=null)return name+r.reason+' · '+r.leg+'/3'+report
 if(r.reason)return name+(r.reason==='Complete'?'Returning':r.reason+' · RTB')
 if(r.phase==='launch')return name+'Launching'
 return name+'Nav '+(r.leg+1)+(r.scan?' · '+Math.floor(100*r.scan/scanTicks)+'%':'')
}

export function validateRoutes(s,tick,craft){
 const routes=s.routes??[]
 if(!Array.isArray(routes)||routes.length>3||new Set(routes.map(r=>r?.team)).size!==routes.length||
    routes.filter(r=>!r?.reason&&!r?.station).length>1||
    routes.filter(r=>r?.station&&(!r.reason||r.visit)).length>1||routes.length&&(s.model!==1||s.watch))throw Error('Invalid routes')
 for(const r of [...routes,...(s.debrief?[s.debrief]:[])]){
  const v=r.visit
  if(r.fighting&&(!s.skirmish||s.skirmish.done||s.skirmish.route!==r.start||r.reason||r.station||r.task==='identify')||
     r.kills!=null&&(!Number.isSafeInteger(r.kills)||r.kills<0))throw Error('Invalid mission combat')
  if(r.cruiser&&(!r.station||r.end==null&&(!r.reason||v)&&!localCruiser(s))||
     v&&(!!r.cruiser!==Number.isFinite(v.yaw))||
     r.station&&(!r.cruiser&&!systems[r.system]?.station||r.task||r.phase==='enroute'&&!v)||
     v&&(!r.station||![v.x,v.y,v.z,v.gate,v.duration,v.release,v.sector].every(Number.isFinite)||
     v.called!=null&&!Number.isInteger(v.called)||!Array.isArray(v.origin)||v.origin.length!==2||v.origin.some(p=>!p||!['x','y','z','vx','vy','vz'].every(k=>Number.isFinite(p[k])))))
   throw Error('Invalid station visit')
  if(!r||![0,1,2].includes(r.team)||!Number.isInteger(r.start)||r.start<0||r.start>tick||
    !Number.isInteger(r.scan)||r.scan<0||r.scan>=scanNeed(r)||![0,1,2,3].includes(r.leg)||
    ![r.frames,r.pilots].every(v=>Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==='string'))||
    !['launch','enroute','survey','escort','return'].includes(r.phase)||
    (r.phase==='return')!==!!r.reason||(!r.reason&&r.leg===3)||
    (r===s.debrief?(!Number.isInteger(r.end)||r.end<r.start||r.end>tick):
     !r.reason&&r.system!==s.system||pair(craft,r.team).some(a=>a.mission!==(r.reason?'recover':'patrol'))))
   throw Error('Invalid nav patrol')
 }
}
