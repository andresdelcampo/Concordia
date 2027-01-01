import {coordinateStrike,coordinateIntercept} from './strike.js'
import {runStick} from './stick.js'
import {checkCannon,lastResort} from './ptc.js'
import {runFlypast,checkFlypast} from './flypast.js'
import {runCannon} from './cannon.js'
import {resolveShots,flyStrike,combat,missionCombat,spawnKilrathi,lookAround} from './combat.js'
import {reactor,priorities,checkReactor,detection} from './reactor.js'
import {commission,captain,override,duty,observe,crewFlight} from './command-watch.js'
import {charted,systems,systemOf,surveys,progressJump,flashTicks,aboard} from './systems.js'
import {identify,wingOrders,flyEscorts,escorts} from './campaign.js'
import {localCruiser,trackCruiser} from './station-flight.js'
import {runFleet,release,setFleet,validateFleet} from './fleet-orders.js'
import {checkInventory,configure,stageReserve,outfit,stockConcordia} from './storage.js'
import {operations,acknowledge,emergency,refit,coordinate,report} from './operations.js'
import {dock,flyCarrier,flyFighter,relays} from './flight.js'
import {pilotFor,startWatch,recallPair,directWatch,pair} from './patrol.js'
import {newPorts} from './traffic.js'
import {deckState,preflight} from './deck.js'
import {newWar,watchWar,runWar,jumped,validateWar} from './war.js'
import {separation} from './formation.js'
import {sidestep} from './avoid.js'
import {dispatch,progressRoutes,returnFlight,validateRoutes,routeFor} from './missions.js'
export {deck,deployed,driveLimit,overheated,local,rad,relays,wrap} from './flight.js'

const hz=60,wingSize=6
const spacecraft=(id,kind)=>({id,kind,x:0,y:0,z:0,vx:0,vy:0,vz:0,h:0,pitch:0})
const index=(i,list)=>Number.isInteger(i)&&i>=0&&i<list.length
const carriers=w=>w.ships.filter(a=>a.kind==='carrier')
export const complement=(w,id)=>w.ships.filter(a=>a.home===id).sort((a,b)=>a.i-b.i)
export const range=s=>400+140*s.power[2]
export const radarScale=s=>Math.max(1200,detection(s),range(s)*1.1)
export const elapsed=w=>w.tick/hz

export function addCarrier(w,id){
 if(typeof id!=='string'||!id||w.ships.some(a=>a.id===id||a.id.startsWith(id+'/')))throw Error('Invalid carrier ID')
 const s={...spacecraft(id,'carrier'),system:0,jump:null,ops:operations(id),model:1,watch:null,vz:-14,order:0,rate:0,speed:24,
  target:null,reactor:reactor(),power:[4,3,3],heat:23,delay:0}
 w.ships.push(s)
 for(let i=0;i<wingSize;i++){
  const a={...spacecraft(id+'/'+(i+1),'fighter'),home:id,i,mission:'recover',
   mode:'bay',u:0,sorties:0,turnaround:0,patrolSpeed:112}
  a.pilot=pilotFor(a);a.deck=deckState()
  dock(s,a)
  w.ships.push(a)
 }
 outfit(s,complement(w,id))
 stockConcordia(s)
 s.war=newWar()
 commission(s,complement(w,id),w.tick)
 for(const a of complement(w,id))dock(s,a)
 return s
}

export function fresh(){
 const w={version:6,tick:0,fraction:0,surveys:systems.map(()=>[0,0,0]),scans:relays.map(()=>0),ships:[]}
 addCarrier(w,'cv')
 return w
}

function assign(a,type){
 a.mission=type
 if(type==='recover')delete a.formationStart
}

// Commands are synchronous at tick boundaries, including while paused.
export function command(w,id,c){
 const s=w.ships.find(a=>a.id===id)
 if(c?.type==='spawnKilrathi')return s?.kind==='carrier'&&spawnKilrathi(s,w.tick,complement(w,id))
 if(c?.type==='captain')return s?.kind==='carrier'&&captain(s,complement(w,id),w.tick,c,order=>command(w,id,order))
 const ok=execute(w,id,c)
 const visit=c?.type==='gettysburg'||c?.type==='station'||c?.type==='caernarvon'||
  c?.type==='recallPair'&&s?.routes?.some(r=>r.station&&r.team===c.value)
 if(ok&&!visit&&(!['fleet','power','priority','wingOrder','refit','emergency'].includes(c.type)||c.type==='wingOrder'&&c.value==='Return to base'))
  release(s.home?w.ships.find(a=>a.id===s.home):s,w.tick)
 if(ok)override(s.home?w.ships.find(a=>a.id===s.home):s,c,w.tick)
 if(ok&&s.model===1)acknowledge(s,c,w.tick)
 return ok
}
function execute(w,id,c){
 const s=w.ships.find(a=>a.id===id)
 if(!s||!c)return false
 const carrier=s.kind==='carrier'?s:w.ships.find(a=>a.id===s.home)
 if(s.mode==='away')return false
 // A nav patrol keeps its own pair; the other flights stay under direct orders.
 if(carrier.routes?.length){
  if(s.kind==='fighter'&&routeFor(carrier,s)||['watch','loadout'].includes(c.type))return false
  if(c.type==='recover'&&s.kind==='carrier')for(const r of carrier.routes)returnFlight(carrier,complement(w,carrier.id),assign,'Recalled',r)
 }
 if(carrier.jump&&c.type!=='cancelJump'&&!['power','priority'].includes(c.type))return false
 if(c.type==='patrol'&&(s.ops?.incident||w.ships.find(b=>b.id===s.home)?.ops?.incident))return false
 if(c.type==='patrol'||c.type==='recover'){
  if(s.kind==='fighter'){
   if(w.ships.find(b=>b.id===s.home).watch)return false
   assign(s,c.type)
  }else{
   s.watch=null
   const local=complement(w,id).filter(a=>a.mode!=='away')
   if(c.type==='patrol'&&!local.length)return false
   for(const a of local)if(c.type==='recover'||a.mission!=='patrol'&&!routeFor(s,a)){delete a.formationStart;assign(a,c.type)}
  }
  return true
 }
 if(s.kind!=='carrier')return false
 const v=c.value
 switch(c.type){
  case 'fleet':return setFleet(s,complement(w,id),w.tick,v)
  case 'jump': {
   if(s.model!==1||!index(v,systems)||!charted(s,v)||v===s.system||!['recall','now'].includes(c.mode))return false
   if(c.mode==='recall')execute(w,id,{type:'recover'})
   else{
    for(const r of s.routes??[])returnFlight(s,complement(w,id),assign,'Recalled',r)
    s.watch=null
    for(const a of complement(w,id))if(a.mode==='bay'||a.mode==='launch')assign(a,'recover')
   }
   s.target=null
   s.jump={to:v,phase:c.mode==='recall'&&!aboard(complement(w,id))?'recall':s.reactor.jump<100?'charge':'jump',ticks:0}
   return true
  }
  case 'cancelJump':
   if(!['recall','charge'].includes(s.jump?.phase))return false
   s.jump=null
   return true
  case 'wingOrder': {
   if(s.model!==1||!wingOrders.includes(v))return false
   const wing=complement(w,id)
   if(v==='Return to base')return execute(w,id,{type:'recover'})
   if(v==='Keep radio silence'||v==='Broadcast freely'){
    // Silence holds for the sortie it was ordered for and lifts once the
    // wing is back aboard (see step), so it cannot linger unnoticed.
    s.ops.silent=v==='Keep radio silence';s.ops.silentOut=false
    return true
   }
   if(v==='Damage report')return true
   if(!['Keep formation','Form on my wing','Help me out here'].includes(v)||s.ops.incident)return false
   const teams=[0,2,4].filter(i=>[wing[i],wing[i+1]].every(f=>f.mode==='patrol'&&f.mission==='patrol'))
   for(const i of teams)for(const f of [wing[i],wing[i+1]]){
    f.formationStart??=elapsed(w)
   }
   return teams.length>0
  }
  case 'loadout': {
   const craft=complement(w,id)
   if(!configure(s,craft,w.tick,v))return false
   for(const a of craft)dock(s,a)
   return true
  }
  case 'refit':return refit(s,complement(w,id),w.tick,v)
  case 'emergency':return emergency(s,complement(w,id),w.tick)
  case 'watch':return startWatch(s,complement(w,id))
  case 'navPatrol':return dispatch(s,complement(w,id),w.tick,assign,v)
  case 'gettysburg':
   return !!localCruiser(s)&&dispatch(s,complement(w,id),w.tick,assign,v,{station:true,cruiser:true,title:'Gettysburg'})
  case 'station':
  case 'caernarvon':{
   const base=systems[s.system].station
   if(!base||c.type==='caernarvon'&&s.system!==0)return false
   return dispatch(s,complement(w,id),w.tick,assign,v,{station:true,title:s.system===0?'Caernarvon':base.name})
  }
  case 'launchPair': {
   // One flight scrambles to patrol near Concordia, independent of the others.
   if(s.model!==1||s.watch||s.ops.incident||![0,1,2].includes(v))return false
   const flight=pair(complement(w,id),v)
   if(flight.some(a=>a.mode==='away'||a.mission==='patrol'||routeFor(s,a)))return false
   for(const a of flight){delete a.formationStart;assign(a,'patrol')}
   return true
  }
  case 'recallPair': {
   if(![0,1,2].includes(v))return false
   const craft=complement(w,id)
   const route=s.routes?.find(r=>r.team===v)
   if(route)return returnFlight(s,craft,assign,'Recalled',route)
   if(s.watch)return recallPair(s,craft,v,assign)
   const flight=pair(craft,v)
   if(!flight.some(a=>a.mission==='patrol'))return false
   for(const a of flight)assign(a,'recover')
   return true
  }
  case 'navigate':
   if(!index(v,relays))return false
   s.target=v
   return true
  case 'heading':
  case 'speed':
   if(!Number.isFinite(v)||v<0||(c.type==='speed'?v>48:v>=360))return false
   s.target=null
   s[c.type==='speed'?'speed':'order']=v
   return true
  case 'priority':
   if(!priorities.includes(v))return false
   s.reactor.priority=v
   return true
  case 'power': {
   const i=c.system,p=s.power
   if(!index(i,p)||(v!==1&&v!==-1))return false
   const k=c.from??[0,1,2].filter(a=>a!==i).sort((a,b)=>v*(p[b]-p[a]))[0]
   if(!index(k,p)||k===i||p[i]+v<1||p[i]+v>6||p[k]-v<1||p[k]-v>6)return false
   p[i]+=v;p[k]-=v
   return true
  }
  default:return false
 }
}

export function step(w,notify){
 w.tick++
 for(const s of carriers(w)){
  const emit=(type,id,relay)=>{
   const event={tick:w.tick,type,id}
   if(type==='arrival'||type==='leftBehind')event.system=s.system
   const post=craft.find(a=>a.id===id)
   if(post&&s.model===1){
    event.airframe=post.frame?.id??s.ops.move?.frame.id
    event.pilot=post.pilot.assignment?post.pilot.id:null
   }
   if(relay!==undefined)event.relay=relay
   if(s.model===1){
    observe(s,craft,w.tick,type,id)
    const log=s.ops.history
    log.push(event)
    if(log.length>40)log.shift()
   }
   notify?.({...event})
  }
  const craft=complement(w,s.id)
  s.sectorTick=w.tick
  if(s.model===1)coordinate(s,craft,w.tick,assign,emit)
  if(s.model===1){
   coordinateStrike(s,craft,assign,emit)
   coordinateIntercept(s,craft,assign,emit)
  }
  if(!s.strike)directWatch(s,craft,w.tick,assign,emit,crewFlight)
  flyCarrier(s,craft,1/hz,emit)
  flyEscorts(s,1/hz)
  if(s.model===1){
   combat(s,craft,emit)
   missionCombat(s,craft,emit)
   watchWar(s,w.tick,emit)
   const strike=s.skirmish?.strike?s.skirmish:s.raid?.strike?s.raid:null
   if(s.strike&&strike&&!strike.done)flyStrike(s,craft,strike,emit)
   if(lastResort(s,w.tick))command(w,s.id,{type:'captain',value:'cannon',officer:true})
   runCannon(s,craft,emit)
   runFlypast(s,craft,emit)
   if(s.range)resolveShots(s.range,s,craft,emit)
   if(s.stick||s.range)runStick(s,craft,emit)
   for(const a of craft)if(!routeFor(s,a)&&a.battle?.disabled&&a.mission==='patrol'&&a.mode==='patrol'){
    // Keep the watch covered while an early relief pair launches.
    if(s.watch)s.watch.due=w.tick
    else execute(w,s.id,{type:'recallPair',value:a.i>>1})
   }
  }
  const transfer=s.routes?.find(r=>r.cruiser&&r.visit)
  if(transfer)trackCruiser(transfer.visit,localCruiser(s))
  const offsets=s.model===1&&craft.some(a=>a.mode!=='bay')?separation(craft):null
  const flying=s.model===1&&craft.some(a=>a.mode==='patrol')?lookAround(s,craft):null
  if(flying&&offsets)for(const a of craft)if(a.intercept){
   const foes=flying.fighters.filter(b=>b.hostile)
   sidestep(a,foes).forEach((v,i)=>{offsets[a.i][i]+=v})
  }
  for(const a of craft)if(a.mode!=='away')flyFighter(a,s,craft,elapsed(w),1/hz,emit,offsets?.[a.i],flying?.hulls)
  // Each visit starts a fresh survey: the nav points are swept again.
  const from=s.system
  progressJump(s,craft,emit)
  if(s.system!==from){surveys(w,s).fill(0);jumped(s)}
  progressRoutes(w,s,craft,assign,emit)
  const send=c=>{
   if(!execute(w,s.id,c))return false
   acknowledge(s,c,w.tick)
   return true
  }
  if(s.ops?.silent){
   if(!aboard(craft))s.ops.silentOut=true
   else if(s.ops.silentOut)s.ops.silent=s.ops.silentOut=false
  }
  if(s.model===1){
   duty(s,craft,w.tick,send,surveys(w,s))
   if(s.fleet)runFleet(w,s,craft,send,emit)
   runWar(s,w.tick,emit)
  }
  for(const a of craft)if(a.frame){
   a.frame.location=a.mode==='bay'?'stand/'+a.stand:a.mode
   a.frame.status=a.fault??(a.turnaround?'Service':a.mode==='bay'?a.deck.prep?'Preparing':'Ready':a.mode)
  }
  if(s.model===1){stageReserve(s,craft,w.tick);report(s,craft,w.tick)}
  const scans=surveys(w,s)
  systemOf(s).nav.forEach(([x,z],i)=>{
   if(scans[i]>=1||Math.hypot(s.x-x,s.z-z)>range(s))return
   const rate=s.power[2]+craft.filter(a=>a.mode==='patrol'&&Math.hypot(a.x-s.x,a.z-s.z)<=range(s)).length
   scans[i]=Math.min(1,scans[i]+rate/(hz*65))
   if(scans[i]===1)emit('survey',s.id,i)
  })
 }
}

// Fractional ticks survive frame boundaries and saves. Rate zero pauses.
export function advance(w,seconds,rate=1,notify,onEffect){
 const total=w.fraction+seconds*rate*hz
 if(!Number.isFinite(seconds)||!Number.isFinite(rate)||seconds<0||rate<0||
    total>Number.MAX_SAFE_INTEGER-w.tick)throw RangeError('Invalid time interval')
 if(!seconds||!rate)return
 const ticks=Math.floor(total+1e-9)
 w.fraction=Math.max(0,total-ticks)
 for(let i=0;i<ticks;i++){
  step(w,notify)
  // Very short rounds can spawn and land between rendered frames.
  // Keep sound cues out of the officers' history and saved mission log.
  if(onEffect)for(const s of w.ships)if(s.kind==='carrier'){
   for(const group of [s.raid,s.skirmish])if(group)
    for(const e of group.effects)if(e.born===w.tick)onEffect(s,e)
  }
 }
}

// Concordia is the only carrier. Patrols saved aboard the retired Meridian or
// Star Destroyer hulls move their wing to her deck: parked craft take their
// stands and anything on approach rejoins her pattern.
function toConcordia(w,s){
 s.model=1
 delete s.escorts
 for(const a of complement(w,s.id)){
  a.deck=deckState();delete a.final;delete a.gateSpeed
  if(a.mode==='bay')dock(s,a)
  if(['land','return','descend'].includes(a.mode))a.mode='return'
  if(a.mode==='launch')a.mode='patrol'
 }
}

// Import the original flat browser patrol. Never replace IDs from unversioned data.
function migrate(data){
 const w=fresh(),s=w.ships[0]
 if(!Array.isArray(data.craft)||data.craft.length!==wingSize||typeof data.wing!=='boolean'||
    data.model!=null&&![0,1,2].includes(data.model))throw Error('Invalid patrol')
 for(const key of ['x','z','vx','vz','h','order','rate','speed','power','heat','delay'])s[key]=data[key]
 s.target=data.target??null
 w.version=5;w.tick=Math.round(data.t*hz)
 w.scans=data.scans
 for(const a of complement(w,s.id)){
  const old=data.craft[a.i]
  for(const key of ['mode','u','x','y','z'])a[key]=old[key]
  a.mission=data.wing?'patrol':'recover'
  a.pilot=pilotFor(a)
 }
 toConcordia(w,s)
 return w
}

export function restore(json){
 const data=JSON.parse(json)
 const w=data.version==null?migrate(data):data
 const valid=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max
 if(![2,3,4,5,6].includes(w.version)||!Number.isSafeInteger(w.tick)||w.tick<0||!valid(w.fraction,1)||w.fraction===1||
    !Array.isArray(w.scans)||w.scans.length!==relays.length||!w.scans.every(n=>valid(n,1))||
    !Array.isArray(w.ships)||!carriers(w).length)throw Error('Invalid patrol')
 w.surveys??=systems.map(()=>[0,0,0])
 for(const a of carriers(w))if([0,2].includes(a.model))toConcordia(w,a)
 // K'tithrak Mang was added later than the first saves.
 const grow=(list,make)=>{if(Array.isArray(list)&&list.length===6)list.push(make())}
 grow(w.surveys,()=>[0,0,0])
 for(const a of carriers(w)){grow(a.fleet?.ports,()=>newPorts()[6]);grow(a.war?.fronts,()=>newWar().fronts[6])}
 if(!Array.isArray(w.surveys)||w.surveys.length!==systems.length||
    w.surveys.some(row=>!Array.isArray(row)||row.length!==relays.length||row.some(n=>!valid(n,1))))throw Error('Invalid surveys')
 const ids=new Set(),pilots=new Set()
 for(const a of w.ships){
  if(typeof a.id!=='string'||!a.id||ids.has(a.id)||
     !['x','y','z','vx','vy','vz','h','pitch'].every(k=>Number.isFinite(a[k])))throw Error('Invalid spacecraft')
  ids.add(a.id)
  if(a.kind==='carrier'){
   a.system??=0;a.jump??=null
   checkReactor(a);checkCannon(a,w.tick);checkFlypast(a,w.tick)
   const j=a.jump
   if(!index(a.system,systems)||j!==null&&(a.model!==1||!index(j.to,systems)||!Number.isInteger(j.ticks)||
    !valid(j.ticks,2*flashTicks-1)||!['recall','charge','jump'].includes(j.phase)||j.phase!=='jump'&&j.ticks!==0||
    (j.ticks>=flashTicks)!==(j.to===a.system)))throw Error('Invalid jump')
   if(w.version<5)a.ops=operations(a.id)
   const ops=a.ops,e=ops?.incident
   if(!ops||!Array.isArray(ops.history)||!Array.isArray(ops.orders)||!Array.isArray(ops.officers)||
    ops.officers.length!==6||operations(a.id).officers.some((o,i)=>ops.officers[i]?.id!==o.id)||
    typeof ops.automatic!=='boolean'||!Number.isInteger(ops.seed)||!valid(ops.seed,0xffffffff)||
    ops.history.length>40||ops.orders.length>24||ops.officers.some(o=>typeof o.task!=='string'||!valid(o.since,w.tick))||
    ops.orders.some(o=>!o||!valid(o.tick,w.tick)||!ops.officers.some(p=>p.id===o.owner))||
    !Number.isSafeInteger(ops.quiet)||ops.quiet<0)throw Error('Invalid departments')
   const wing=complement(w,a.id)
   if(e!==null&&(!e||e.work!==undefined&&(!Number.isSafeInteger(e.work)||e.work<0)||!index(e.slot,wing)||a.model!==1||!Number.isSafeInteger(e.start)||
    !valid(e.start,w.tick)||!valid(e.since,w.tick)||e.since<e.start||typeof e.stage!=='string'))throw Error('Invalid incident')
   for(const f of wing)if(f.fault!==undefined&&(e?.slot!==f.i||
    !['surge','offline','inspection','repair'].includes(f.fault)||
    (f.fault!=='surge'&&(f.mode!=='bay'||!f.turnaround))))throw Error('Invalid fault')
   if(w.version===2)a.watch=null
   const r=a.watch
   if(r!==null&&(!r||a.model!==1||![r.active,r.relief].every(n=>n===null||index(n,[0,1,2]))||
     (r.active!==null&&r.active===r.relief)||!index(r.next,[0,1,2])||
     ![r.due,r.rotations].every(n=>Number.isSafeInteger(n)&&n>=0)))throw Error('Invalid watch')
   if(a.home!=null||a.model!==1||(a.target!==null&&!index(a.target,relays))||
      !['rate','order','heat','speed','delay'].every(k=>Number.isFinite(a[k]))||
      !Array.isArray(a.power)||a.power.length!==3||!a.power.every(n=>Number.isInteger(n)&&n>=1&&n<=6)||
      a.power.reduce((x,y)=>x+y)!==10||wing.length!==wingSize||wing.some((f,i)=>f.i!==i))throw Error('Invalid carrier')
  }else if(a.kind!=='fighter'||!carriers(w).some(s=>s.id===a.home)||
     !['bay','launch','patrol','return','land','away'].includes(a.mode)||
     !['recover','patrol'].includes(a.mission)||!Number.isFinite(a.u)||a.u<0||
     a.sorties<0||!Number.isSafeInteger(a.sorties)||!Number.isFinite(a.patrolSpeed)||a.patrolSpeed<=0)throw Error('Invalid fighter')
  if(a.kind==='fighter'){
   const home=w.ships.find(b=>b.id===a.home)
   if(a.mode==='away'?home.model!==1||a.mission!=='recover'||!index(a.away?.system,systems)||
    a.away.system===home.system||![a.away.x,a.away.z].every(Number.isFinite)||a.final||a.turnaround:
    a.away!==undefined)throw Error('Invalid detached flight')
   if(w.version<4)a.deck=deckState()
   const d=a.deck
   if(d&&d.called!==undefined&&!(Number.isFinite(d.called)&&d.called>=0))delete d.called
   if(!d||!Number.isInteger(d.prep)||!valid(d.prep,preflight)||!Number.isInteger(d.wave)||
     !valid(d.wave,240)||typeof d.retried!=='boolean')throw Error('Invalid deck state')
   if(w.version===2){a.pilot=pilotFor(a);a.turnaround=0}
   const p=a.pilot
   if(!p||typeof p.id!=='string'||!p.id||pilots.has(p.id)||typeof p.available!=='boolean'||
     !Number.isSafeInteger(p.sorties)||p.sorties<0||!Number.isSafeInteger(a.turnaround)||a.turnaround<0||
     (p.available&&(a.mode!=='bay'||a.turnaround))||
     (a.formationStart!==undefined&&!Number.isFinite(a.formationStart)))throw Error('Invalid pilot')
   pilots.add(p.id)
  }
 }
 for(const s of carriers(w)){
  const craft=complement(w,s.id)
  if(s.escorts!==undefined&&(!Array.isArray(s.escorts)||s.escorts.length!==escorts.length||
   s.escorts.some((a,i)=>!['x','z','vx','vz','h'].every(k=>Number.isFinite(a?.[k]))||
    (a.transition!==undefined||a.detached!==undefined)&&(
     i===1||!Number.isSafeInteger(a.transition)||a.transition<0||a.transition>w.tick||typeof a.detached!=='boolean'))))throw Error('Invalid escorts')
  s.ops.loadout??='standard';s.ops.hold??=[]
  if(w.version<6)outfit(s,craft)
  checkInventory(s,craft,ids,pilots)
  validateRoutes(s,w.tick,craft)
  validateFleet(s,craft,w.tick)
  s.war??=newWar(w.tick)
  validateWar(s)
  for(const p of [...s.ops.pool,...craft.map(a=>a.pilot)])identify(p)
  commission(s,craft,w.tick)
  operations(s.id).officers.forEach(({name,rank},i)=>Object.assign(s.ops.officers[i],{name,rank}))
 }
 w.version=6
 return w
}
