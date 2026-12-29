import {note,distress,crewFlight} from './command-watch.js'
export {fatigue} from './careers.js'
import {systems,systemOf,aboard} from './systems.js'
import {traffic,newPorts,convoyStage,planJumpNav,jumpRoute,jumpTime} from './traffic.js'
import {navTeams,outbound} from './missions.js'
import {pair,names} from './patrol.js'

export const fleetActive=s=>!!s.fleet?.active

const log=(s,tick,by,message)=>{
 const entries=s.fleet.log
 entries.push({tick,by,message,system:s.system})
 if(entries.length>60)entries.shift()
}
export function release(s,tick){
 if(!fleetActive(s))return
 s.fleet.active=false
 s.command.autoPower=false
 s.fleet.next=null
 log(s,tick,'Tolwyn','Manual command resumed')
}
export function setFleet(s,wing,tick,on){
 if(s.model!==1||typeof on!=='boolean'||on===fleetActive(s)||s.jump)return false
 if(!on){release(s,tick);return true}
 if(!aboard(wing)||wing.some(a=>a.away||a.mission==='patrol')||s.routes?.length||s.watch||s.ops.incident)return false
 s.fleet??={ports:newPorts(),log:[],completed:0}
 Object.assign(s.fleet,{active:true,due:tick,next:null})
 log(s,tick,'Tolwyn','Resume relief operations in '+systemOf(s).name)
 return true
}
export function objective(s){
 const port=s.fleet?.ports[s.system]
 if(!port?.identified)return 'identify'
 if(s.command?.distress?.status==='escort')return 'supply'
 if(port.deliveries>0&&!port.surveyed)return 'survey'
 return 'supply'
}
export function directive(s){
 const f=s.fleet
 if(f?.next!=null)return 'Transfer to '+systems[f.next].name
 const [station,ship]=traffic(s),r=outbound(s)
 const nav=r?.task==='supply'?(r.jumpNav??2):f?planJumpNav(s):undefined
 return {identify:'Identify the unknown contact near Nav 1',supply:ship.name+' via '+station.name+' · '+jumpRoute(s.system,nav),survey:'Resurvey all three nav points'}[objective(s)]
}
function roster(s,craft){return [...craft.map(a=>a.pilot),...s.ops.pool]}
function recordFlight(s,craft,r,tick){
 const f=s.fleet,port=f.ports[r.system],success=r.reason==='Complete'
 const pilots=r.crew.map(id=>roster(s,craft).find(p=>p.id===id))
 log(s,tick,'Angel',names[r.team]+' · '+r.pilots.join(' + ')+' · '+r.title+' · '+r.reason+(r.kills?' · '+r.kills+' kills':'')+(r.loss?' · '+r.loss:''))
 if(!success)return
 f.completed++
 for(const p of pilots){
  const duty=p.duty
  duty.last=r.title+' / '+systems[r.system].name
  if(duty.missions%3===0){
   duty.commendations++;p.experience+=3
   log(s,tick,'Tolwyn',p.callsign+' awarded a fleet commendation')
  }
 }
 if(r.assignment==='identify'){
  port.identified=true
  log(s,tick,'Edmond',traffic(s)[3].name+' verified · medical supplies cleared')
 }else if(r.assignment==='survey'){
  port.surveyed=true
 }else{
  port.deliveries++;port.surveyed=false
  note(s,tick,'communications','Cargo received at '+traffic(s)[0].name+'. Thank you, Concordia.',traffic(s)[1].name,'Civilian')
  log(s,tick,'Edmond',traffic(s)[0].name+' received shipment '+port.deliveries)
  if(f.active){
   const order=systems.map((_,j)=>(s.system+j+1)%systems.length).slice(0,-1)
   f.next=order.sort((a,b)=>f.ports[a].deliveries-f.ports[b].deliveries)[0]
   note(s,tick,'fleet','Proceed to '+systems[f.next].name+'. Their relief allocation takes priority.',undefined,'14th Fleet')
   log(s,tick,'Tolwyn','Relief due in '+systems[f.next].name+' · prepare to jump')
  }
 }
}
const jumpCallLead=12
// Radio and log the convoy's progress so an escort can be followed from the bridge.
function watchConvoy(s,tick,emit){
 const now=convoyStage(s,tick),before=convoyStage(s,tick-1)
 if(!now)return
 const port=s.fleet.ports[s.system]
 if(port.lost&&now.stage!=='lane')return
 const [station,ship]=traffic(s),convoy=ship.name+' convoy',route=outbound(s)
 if(s.fleet.ports[s.system].convoy===tick){
  if(route)note(s,tick,'flight','Escort formed on '+ship.name+'. Bringing the convoy in to '+station.name+'.',route.pilots[0],'Flight')
  log(s,tick,'Angel',convoy+' under escort to '+station.name)
  return
 }
 // The transports call their jump out while still in sight: early enough to
 // clear the 5 s radio spacing and finish speaking before the surge begins.
 const callAt=now.leave-jumpTime-jumpCallLead
 if(before.age<callAt&&now.age>=callAt)
  note(s,tick,'communications','Transfer complete. '+convoy+' jumping out. Thank you, Concordia.',ship.name,'Civilian')
 if(now.stage===before.stage)return
 if(now.stage==='docked'){
  note(s,tick,'communications',convoy+' secured at '+station.name+'. Beginning transfer.',station.name,'Civilian')
  log(s,tick,'Edmond',convoy+' docked at '+station.name)
  emit('convoyDocked',s.id)
 }else if(now.stage==='departing'){
  const exit=jumpRoute(s.system,s.fleet.ports[s.system].jumpNav)
  note(s,tick,'communications','Transfer complete. Setting course for '+exit+'.',ship.name,'Civilian')
  log(s,tick,'Edmond',convoy+' departing via '+exit)
 }else if(now.stage==='away'){
  log(s,tick,'Edmond',convoy+' jumped out of '+systemOf(s).name)
  emit('convoyJumpOut',s.id)
 }else if(now.stage==='lane'){
  log(s,tick,'Edmond','Next convoy jumped in · '+ship.name+' on the '+station.name+' lane')
  emit('convoyJumpIn',s.id)
 }
}
export function runFleet(w,s,craft,send,emit){
 const f=s.fleet,tick=w.tick
 if(!f)return
 watchConvoy(s,tick,emit)
 if(f.active&&s.ops.incident?.start===tick){
  const a=craft[s.ops.incident.slot]
  log(s,tick,'Sparks',a.pilot.callsign+' · '+(a.fault==='surge'?'Engine surge, priority recovery':'Maintenance due'))
 }
 const r=s.debrief
 if(r?.assignment&&r.end===tick){
  recordFlight(s,craft,r,tick)
  f.due=tick+720
  emit('fleetReport',s.id)
 }
 if(!f.active||s.jump||s.routes?.length||s.ops.incident||tick<f.due)return
 if(s.command.repair)return
 if(f.next!=null){
  // Hold the jump until the escorted convoy has jumped out itself.
  if(!aboard(craft)||s.ops.move)return
  const c=convoyStage(s,tick)
  if(c&&c.age<c.leave+8)return
  if(send({type:'jump',mode:'recall',value:f.next})){
   f.next=null;f.due=tick+600
  }
  return
 }
 if(distress(s,tick))return
 const [x,z]=systemOf(s).nav[0]
 if(Math.hypot(s.x-x,s.z-z)>5200){
  if(s.target!==0)send({type:'navigate',value:0})
  return
 }
 if(objective(s)==='identify'&&Math.hypot(s.x-x,s.z-z)>650){
  if(s.target!==0)send({type:'navigate',value:0})
 }else if(s.speed||s.target!=null)send({type:'speed',value:0})
 if(objective(s)==='supply'&&s.fleet.ports[s.system].lost&&convoyStage(s,tick)?.stage!=='lane')return
 const teams=navTeams(s,craft)
 const choice=crewFlight(s,craft,teams,tick,objective(s))
 if(!choice){
  const reason=teams.length?'Resting the flight crews. Recommend holding position.':'No serviceable pair. Awaiting deck clearance.'
  const o=s.command.staff.flight
  if(o.history.at(-1)?.text!==reason)note(s,tick,'flight',reason)
  return
 }
 const {team,pilots}=choice
 if(!send({type:'navPatrol',value:team}))return
 const flight=outbound(s),assignment=objective(s)
 Object.assign(flight,{assignment,crew:pair(craft,team).map(a=>a.pilot.id),
  title:{identify:'Contact check',supply:'Convoy escort',survey:'Sector survey'}[assignment]})
 if(assignment!=='survey')flight.task=assignment
 if(assignment==='supply')flight.jumpNav=planJumpNav(s)
 const preferred=pilots.find(p=>p.career.preference===assignment)
 const reason=teams.length<3?'Other aircraft unavailable.':preferred?preferred.callsign+' prefers this assignment.':'Both cleared for duty.'
 // The preference stays in the log; spoken aloud it sounds silly.
 const call=flight.pilots.join(' and ')+', '+flight.title.toLowerCase()+'.'
 note(s,tick,'flight',call+' '+reason,undefined,undefined,preferred&&teams.length>=3?call:undefined)
 log(s,tick,'Tolwyn',directive(s))
 log(s,tick,'Angel',names[team]+' assigned · '+flight.pilots.join(' + '))
 emit('fleetLaunch',s.id)
}
export function validateFleet(s,craft,tick){
 const f=s.fleet,people=roster(s,craft)
 const count=n=>Number.isSafeInteger(n)&&n>=0
 const validNav=n=>n===undefined||n===1||n===2
 const system=n=>count(n)&&n<systems.length
 if(f!==undefined&&(!f||typeof f.active!=='boolean'||f.active&&s.model!==1||
  !count(f.due)||!count(f.completed)||f.next!==null&&!system(f.next)||
  !Array.isArray(f.ports)||f.ports.length!==systems.length||f.ports.some(p=>!p||typeof p.identified!=='boolean'||!count(p.deliveries)||!validNav(p.jumpNav)||
   p.hulls!=null&&(!Array.isArray(p.hulls)||p.hulls.length!==2||p.hulls.some(h=>!h||!count(h.armor)||h.armor>180||!count(h.shield)||h.shield>60))||
   p.aid!=null&&(!count(p.aid)||p.aid>tick)||p.convoy!=null&&(!count(p.convoy)||p.convoy>tick))||
  !Array.isArray(f.log)||f.log.length>60||f.log.some(e=>!e||!count(e.tick)||e.tick>tick||!system(e.system)||typeof e.message!=='string'||typeof e.by!=='string')))throw Error('Invalid fleet')
 for(const p of people){
  const d=p.duty
  if(d&&(!count(d.missions)||!count(d.commendations)||!count(d.restUntil)||!d.bonds||!Object.values(d.bonds).every(count)))throw Error('Invalid duty')
 }
 for(const r of [...(s.routes??[]),s.debrief].filter(Boolean)){
  if(!r.assignment&&!r.task)continue
  if(!f||!system(r.system)||!validNav(r.jumpNav)||!['identify','supply','survey'].includes(r.assignment)||
   r.task!==(r.assignment==='survey'?undefined:r.assignment)||!Array.isArray(r.crew)||r.crew.length!==2||
   r.crew.some(id=>!people.some(p=>p.id===id))||r.task==='identify'&&r.leg>(r.reason?1:0))throw Error('Invalid assignment')
 }
}
