import {planPower} from './reactor.js'
import {traffic} from './traffic.js'
import {aboard,systemOf,systems} from './systems.js'
import {types} from './campaign.js'
import {personality,debrief,plan,relieve} from './careers.js'
import {names,ready} from './patrol.js'
import {aimCannon,hold,standDown,cannonName} from './ptc.js'

// On the radio the headquarters is "that starbase"; the screen keeps its name.
const target=b=>b.base?'starbase':cannonName(b)

const departments={
 fleet:['Tolwyn','14th Fleet deployment'],flight:['Angel','Flight assignments'],
 communications:['Major Edmond','Traffic and signals'],deck:['Sparks','Repair Deck'],
 navigation:['Costa','Course planning'],helm:['Park','Ship handling'],
 engineering:['Iqbal','Power distribution'],executive:['Shaw','Departure readiness']
}
export function commission(s,craft,tick){
 const b=s.command??={staff:{},log:[],serial:0,repair:null,meet:false,prepare:false,distress:null,autoPower:!!s.fleet?.active}
 const valid=n=>Number.isSafeInteger(n)&&n>=0
 const line=e=>e&&Object.hasOwn(departments,e.role)&&valid(e.tick)&&e.tick<=tick&&typeof e.text==='string'&&typeof e.by==='string'&&valid(e.id)&&e.id<=b.serial&&(e.air===null||valid(e.air))&&typeof e.channel==='string'&&[e.said,e.voice].every(v=>v===undefined||typeof v==='string')
 if(!b.staff||Object.keys(b.staff).some(k=>!Object.hasOwn(departments,k))||!valid(b.serial)||!Array.isArray(b.log)||b.log.length>96||!b.log.every(line)||
  ![b.meet,b.prepare,b.autoPower].every(v=>typeof v==='boolean')||
  b.repair!==null&&typeof b.repair!=='string'||b.distress!==null&&(!valid(b.distress.until)||!['waiting','escort','relay'].includes(b.distress.status)))throw Error('Invalid command watch')
 for(const [role,[by,domain]] of Object.entries(departments)){
  const o=b.staff[role]??={intent:domain,pending:null,history:[]}
  Object.assign(o,{by,domain})
  if(typeof o.intent!=='string'||o.pending!==null&&typeof o.pending!=='string'||!Array.isArray(o.history)||o.history.length>12||!o.history.every(line))throw Error('Invalid officer')
 }
 for(const p of [...craft.map(a=>a.pilot),...s.ops.pool])personality(p)
}
// said: what goes on air when it differs from the logged text.
// voice: the part of it that has a recording. Empty for a caption alone.
// A line said often comes in several versions, chosen by the clock.
const pickLine=(lines,tick)=>lines[Math.floor(tick/60)%lines.length]
const clearSky=['Scopes are clear. Well flown, all of you.','That is the last of them. Good shooting.','Raid broken. Form up and come home.','Nothing left out there but wreckage. Nicely done.','All contacts destroyed. Concordia is safe for now.']
const bruised=['They took a beating, but the target is gone and everyone is home.','Target destroyed. Sparks will want a word about those fighters.','Mission done. Get those fighters down to Sparks.']
const standing=['The starbase is still there. Next wave, man your fighters.','We hurt it. Rearm, and go back in.','Not enough torpedoes got through. We try again.']
export function note(s,tick,role,text,by,channel='Bridge',said,voice){
 const b=s.command,o=b.staff[role]
 const last=b.log.findLast(e=>e.air!=null)
 const start=Math.max(tick,(last?.air??-300)+300)
 // Iqbal's reactor routine wears out sooner than an order does.
 const fresh=role==='engineering'?36000:7200
 const repeated=b.log.some(e=>e.text===text&&e.air!=null&&tick-e.tick<fresh)
 // A null voice keeps a line to the log.
 const air=role==='deck'||voice===null||repeated||start>tick+600?null:start
 const e={id:++b.serial,tick,role,by:by??o.by,text,channel,air}
 if(said!==undefined)e.said=said
 if(voice!=null)e.voice=voice
 b.log.push(e);if(b.log.length>96)b.log.shift()
 o.history.push(e);if(o.history.length>12)o.history.shift()
}
export function signal(s,tick){
 if(s.model!==1)return null
 // Radio silence holds the wing's own chatter; the bridge keeps talking.
 return s.command?.log.findLast(e=>e.air!=null&&tick>=e.air&&tick<e.air+240&&!(s.ops.silent&&e.channel==='Flight'))
}
const cleared='All local flights aboard. Cleared for jump.'
export function delay(s,craft){
 if(s.jump?.phase==='jump')return 'Jump sequence in progress.'
 if(!aboard(craft))return 'Waiting for '+craft.filter(a=>a.mode!=='bay'&&a.mode!=='away'||a.deck.prep).map(a=>a.pilot.callsign).join(', ')+'. Reserve the approach lane.'
 if(s.ops.incident)return s.ops.incident.stage+' under way. Wait for Sparks to release the deck.'
 if(s.command.repair)return 'Priority service pending. Hold departure.'
 if(s.reactor.jump<100)return 'Jump drive charging. '+Math.floor(s.reactor.jump/10)*10+' percent.'
 if(s.heat>85)return 'Drive too hot. Reduce drive power.'
 if(craft.some(a=>a.away))return 'Pilots stranded. Return to '+systems[craft.find(a=>a.away).away.system].name+' for recovery.'
 return cleared
}
export const tail=a=>types[a.type]+' '+a.frame.id.split('/').slice(1).join(' ')
export function captain(s,craft,tick,c,send){
 const b=s.command,v=c.value
 const say=(role,text)=>note(s,tick,role,text)
 if(s.model!==1)return false
 if(v==='report'){
  const route=s.routes?.[0]
  const activity=s.ops.incident?s.ops.incident.stage:s.watch?'Carrier defense active':route?names[route.team]+' on '+(route.title??'nav patrol'):b.meet?'Intercepting '+traffic(s)[1].name:'Monitoring local traffic'
  say('communications',systemOf(s).name+'. '+craft.filter(a=>ready(a)&&a.mission==='recover').length+' ready on deck. '+activity+'.')
  return true
 }
 if(v==='delay'){say('executive',delay(s,craft));return true}
 if(s.jump&&v!=='power')return false
 switch(v){
  case 'campaign':case 'handover':
   return send({type:'fleet',value:v==='campaign'})
  case 'patrol':
   if(!send({type:'watch'}))return false
   say('flight','Continuous patrol, Captain. I’ll rotate the flights.');break
  case 'prepare':
   if(!send({type:'recover'}))return false
   b.prepare=true
   say('flight','All flights, return to base. Report aboard for jump.');break
  case 'repair':{
   const a=craft.find(a=>a.frame?.id===c.tail&&!a.away&&!a.fault)
   if(!a||b.repair||s.ops.incident?.slot===a.i)return false
   b.repair=c.tail
   say('deck',tail(a)+' gets the next free lift.');break
  }
  case 'meet':
   if(b.meet||!send({type:'speed',value:0}))return false
   b.meet=true
   say('navigation','Plotting an intercept with '+traffic(s)[1].name+'.');break
  case 'cannon':{
   if(s.ptc?.phase==='charge'){
    if(c.officer||!standDown(s,tick))return false
    say('engineering','Cannon standing down. Bleeding off the charge.');break
   }
   const why=hold(s,tick)
   if(why){if(!c.officer)say('engineering',why);break}
   const b=aimCannon(s,c.officer?'Shaw':'Captain',tick)
   if(c.officer)say('executive','Nothing else will stop that '+target(b)+'. Phase-Transit Cannon, now.')
   say('engineering','Reactor to the Phase-Transit Cannon. Point defence goes dark.')
   say('helm','Bringing the bow onto the '+target(b)+'.');break
  }
  case 'power':
   if(typeof c.enabled!=='boolean')return false
   b.autoPower=c.enabled
   say('engineering',b.autoPower?'I’ll manage reactor load and reserves.':'Returning power control to you.');break
  case 'escort':case 'relay':
   if(!s.fleet?.active||b.distress?.status!=='waiting')return false
   b.distress.status=v
   if(v==='relay')dispatchAid(s,tick)
   say('communications',v==='escort'?'Escort authorized. Angel has the coordinates.':'Request relayed to the relief cruiser.');break
  default:return false
 }
 return true
}
export function override(s,c,tick){
 const b=s.command
 if(c.type==='power'||c.type==='priority')b.autoPower=false
 if(c.type==='fleet'){
  b.autoPower=c.value
  note(s,tick,'fleet',c.value?'Resume relief operations in '+systemOf(s).name+'.':'Concordia, you have the conn.',undefined,'14th Fleet')
 }
 if(['heading','speed','navigate','jump','fleet'].includes(c.type)&&b.meet){
  b.meet=false;note(s,tick,'helm','Intercept cancelled by new orders.')
 }
 if(['watch','navPatrol','caernarvon','station','gettysburg','launchPair','patrol','fleet','jump'].includes(c.type))b.prepare=false
 if(!s.fleet?.active&&b.distress){
  if(b.distress.status==='waiting'){
   dispatchAid(s,tick)
   note(s,tick,'communications','Command transferred. Relaying the call to local traffic.')
  }
  b.distress=null
 }
 if(c.type==='loadout')b.repair=null
}
function dispatchAid(s,tick){
 s.fleet.ports[s.system].aid=tick
}
// A returning convoy requests priority ahead of the scheduled survey.
// Without captain's authority the local carrier takes the call.
export function distress(s,tick){
 const b=s.command,port=s.fleet.ports[s.system]
 if(!b.distress&&port.identified&&port.deliveries&&!port.surveyed&&(port.deliveries+s.system)%3===1&&(!port.aid||port.aid<port.convoy)){
  b.distress={status:'waiting',until:tick+1800}
  note(s,tick,'communications','Concordia, our tender has lost its navigation fix. Request immediate escort.',traffic(s)[1].name,'Civilian')
  note(s,tick,'communications','Captain, divert our survey flight or relay to '+traffic(s)[4].name+'?')
 }
 const d=b.distress
 if(d?.status==='waiting'&&tick>=d.until){
  d.status='relay'
  dispatchAid(s,tick)
  note(s,tick,'communications',traffic(s)[4].name+' has the call. Keeping our survey on schedule.')
 }
 return d?.status==='waiting'
}

export function crewFlight(s,craft,teams,tick,task){
 const choice=plan(s,craft,teams,tick,task)
 if(!choice)return null
 let told=false
 choice.flight.forEach((a,i)=>{
  const p=choice.pilots[i]
  if(a.pilot===p)return
  // One relief on the air is enough; the other goes in the log.
  note(s,tick,'flight',a.pilot.callsign+' needs rest. '+p.callsign+' takes the seat.',undefined,undefined,undefined,told?null:undefined)
  told=true
  relieve(s,a,p,tick)
 })
 return choice
}

export function duty(s,craft,tick,send,scans){
 const b=s.command,{staff:o}=b,e=s.ops.incident
 if(b.distress?.status==='waiting'&&tick>=b.distress.until)distress(s,tick)
 if(b.prepare){
  const reason=delay(s,craft)
  if(o.executive.pending!==reason)note(s,tick,'executive',reason)
  b.prepare=reason!==cleared
  o.executive.pending=b.prepare?reason:null
 }else o.executive.pending=null
 if(b.repair){
  const a=craft.find(f=>f.frame?.id===b.repair)
  if(!a||e?.slot===a.i){
   note(s,tick,'deck',a?'Emergency crew already on this tail.':'Tail no longer on the flight line.')
   b.repair=null
  }else if(!e&&ready(a)&&!a.deck.prep&&a.mission==='recover'&&send({type:'refit',value:b.repair})){
   note(s,tick,'deck','Inspecting '+tail(a)+'. Spare reserved.')
   b.repair=null
  }else if(!e&&a.mission==='patrol'&&!s.watch&&!s.routes?.length&&send({type:'recallPair',value:a.i>>1}))
   note(s,tick,'communications','Recalling '+names[a.i>>1]+' for priority service.')
 }
 if(tick%60)return
 const active=s.fleet?.active
 const request=b.distress?.status==='waiting'
 o.communications.pending=request?'Authorize escort or relay to local traffic':null
 o.fleet.intent=active?s.fleet.next!=null?'Redeploy to '+systems[s.fleet.next].name:systemOf(s).hostile?'Destroy the Kilrathi headquarters':'Supply '+traffic(s)[0].name:'Hold fleet in formation'
 o.fleet.pending=active&&s.fleet.next!=null&&(e||b.repair)?'Wait for deck release':null
 o.deck.intent=e?e.stage:'Maintain serviceable spares'
 o.deck.pending=b.repair?'Awaiting lane or return of '+b.repair:null
 o.flight.intent=s.routes?.[0]?.title??(s.watch?'Rotate patrol pairs':s.routes?.length?'Survey nav points':'Maintain flight readiness')
 o.flight.pending=active&&!s.routes?.length?(request?'Awaiting diversion authority':e?'Hold launches for repairs':tick<s.fleet.due?'Review debrief':'Select rested pair'):null
 o.executive.intent=b.prepare?'Secure ship for jump':'Coordinate departments'
 if(b.autoPower&&s.jump?.phase!=='jump'){
  const scanning=systemOf(s).nav.some(([x,z],i)=>scans[i]<1&&Math.hypot(s.x-x,s.z-z)<=1240)
  const [target,priority,intent]=planPower(s,craft,scanning)
  if(o.engineering.intent!==intent)note(s,tick,'engineering',intent+'.')
  o.engineering.intent=intent
  if(s.reactor.priority!==priority)send({type:'priority',value:priority})
  const from=s.power.findIndex((n,i)=>n>target[i])
  if(from>=0)send({type:'power',system:s.power.findIndex((n,i)=>n<target[i]),value:1,from})
 }else o.engineering.intent='Monitor reactor load'
 for(const role of ['helm','navigation','communications'])o[role].intent=s.ops.officers.find(a=>a.role===role).task
 if(s.jump)return
 o.helm.pending=b.meet&&s.power[0]<2?'Recommend more drive power for intercept':null
 if(!b.meet)return
 const ship=traffic(s)[1],dx=ship.x-s.x,dz=ship.z-s.z,d=Math.hypot(dx,dz)
 o.navigation.intent='Intercept '+ship.name+' · '+Math.round(d)+' m'
 if(d<370){
  send({type:'speed',value:0});b.meet=false
  note(s,tick,'helm','Rendezvous complete. Holding near '+ship.name+'.')
  return
 }
 const lead=Math.min(35,d/32)
 const heading=(360+Math.atan2(dx+ship.vx*lead,-dz-ship.vz*lead)*180/Math.PI)%360
 const speed=Math.abs((heading-s.h+540)%360-180)>50?0:Math.min(40,Math.max(20,(d-280)/9))
 if(Math.abs(s.order-heading)>.3)send({type:'heading',value:heading})
 if(s.speed!==speed)send({type:'speed',value:speed})
}

export function observe(s,craft,tick,type,id){
 const a=craft.find(f=>f.id===id),b=s.command
 if(type==='onStation'&&(!s.watch.rotations||s.watch.rotations%5===0))note(s,tick,'flight',names[s.watch.active]+' on station. Relief in 36 seconds.')
 if(type==='breach')note(s,tick,'engineering','Shield breach. Reactor at thermal limit.')
 if(type==='impact')note(s,tick,'engineering','Debris impact. Shields at '+Math.round(s.reactor.shields/10)*10+' percent.')
 if(type==='mayday')note(s,tick,'communications','Priority lane reserved for '+a.pilot.callsign+'. Sparks, stand by.')
 if(type==='battleOver')note(s,tick,'flight',pickLine(clearSky,tick),undefined,undefined,undefined,'')
 if(type==='flypast'&&a){
  note(s,tick,'flight','Concordia, requesting a flyby.',a.pilot.callsign,'Flight',undefined,'')
  note(s,tick,'executive','Approved. You have earned it.',undefined,undefined,undefined,'')
 }
 if(type==='holding')note(s,tick,'helm','Holding station at the assigned nav point.')
 if(type==='transfer')note(s,tick,'deck',s.ops.move.frame.id+' withdrawn for '+s.ops.incident.component.toLowerCase()+' service.')
 if(type==='restored')note(s,tick,'deck',tail(a)+' passed power checks. '+a.pilot.callsign+' cleared for duty.')
 if(type==='arrival'){b.distress=null;note(s,tick,'navigation','Arriving in '+systemOf(s).name+'. Debris inbound. Point defence active.')}
 if(type==='navArrival'&&a){
  const r=s.routes.find(r=>r.team===(a.i>>1))
  if(r.task==='rescue')note(s,tick,'flight',r.cold?'No beacon. Nobody here.':'I can see the pilot. Match speed and hold steady. Tractor beam on.',a.pilot.callsign,'Flight',undefined,'')
  else if(r.nav!=null)note(s,tick,'flight',r.task==='strike'?r.sunk&&r.sunk===r.prizes?'Target destroyed. Looking for survivors before we head home.':'They are still out there. We did what we could.':'Nothing left on the scopes. Returning to Concordia.',a.pilot.callsign,'Flight',undefined,'')
  else if(r.leg===0)note(s,tick,'flight',r.task==='identify'?'Contact in sight. Checking the transponder.':r.task==='supply'?traffic(s)[1].name+' in sight. Moving alongside.':'At Nav One. Beginning sweep.',a.pilot.callsign,'Flight')
 }
 if(type==='debrief'){
  const r=s.debrief,people=[...craft.map(a=>a.pilot),...s.ops.pool]
  const crew=r.crew?r.crew.map(id=>people.find(p=>p.id===id)):r.pilots.map(name=>people.find(p=>p.callsign===name))
  if(crew.includes(undefined))return
  const lines=crew.map((p,i)=>debrief(p,crew[1-i],r,tick))
  const i=lines.findIndex(Boolean)
  if(i>=0){
   note(s,tick,'flight',lines[i],crew[i].callsign,'Flight')
   if(r.reason==='Complete')note(s,tick,'flight',crew[i].callsign+', that makes '+crew[i].duty.bonds[crew[1-i].callsign]+' together. See you on the Observation Deck.',crew[1-i].callsign,'Flight')
  }
  if(r.sunk&&r.sunk===r.prizes&&r.task==='strike')note(s,tick,'flight',pickLine(bruised,tick),undefined,undefined,undefined,'')
  else if(r.reason==='Starbase holds')note(s,tick,'flight',pickLine(standing,tick),undefined,undefined,undefined,'')
  else if(r.reason!=='Complete'&&r.task==='rescue')note(s,tick,'flight',r.cold?'We were too late.':'They had to turn back. That beacon is still out there.',undefined,undefined,undefined,'')
  else if(r.reason!=='Complete')note(s,tick,'flight',r.reason+'. '+(s.fleet?.active?'I’ll detail a rested crew for another run.':'Flight stood down.'))
 }
}
