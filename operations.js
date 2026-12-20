import {systemOf} from './systems.js'
import {kps} from './campaign.js'
import {inventory,reserve,transport,history} from './storage.js'
import {pairOf,names} from './patrol.js'
import {outbound,routeLabel} from './missions.js'
import {driveLimit,wrap} from './flight.js'
import {emergencyHold} from './deck.js'

const roster=[
 ['helm','Lt','I. Park'],['navigation','Lt','M. Costa'],['communications','Major','Edmond'],
 ['flight','Col.','Angel Devereaux'],['engineering','Lt','S. Iqbal'],['executive','Cdr','E. Shaw']
]
export function operations(id,seed=65){
 const officers=roster.map(([role,rank,name])=>({id:id+'/'+role,role,rank,name,task:'Standing by',since:0}))
 return {storage:inventory(id),loadout:'standard',hold:[],officers,orders:[],history:[],incident:null,seed,quiet:60*(240+seed%40),automatic:true}
}
export function acknowledge(s,c,tick){
 const ops=s.ops
 const role=({heading:'helm',speed:'helm',priority:'engineering',power:'engineering',jump:'navigation',cancelJump:'navigation',navigate:'navigation',emergency:'executive',refit:'engineering'})[c.type]??'flight'
 const owner=ops.officers.find(o=>o.role===role)
 const helm=['navigate','heading','speed'].includes(c.type)
 for(const o of ops.orders)if((helm||c.type==='jump')&&o.status==='executing'&&
  (o.type===c.type||c.type==='navigate'||o.type==='navigate'))o.status='superseded'
 ops.orders.push({tick,type:c.type,value:c.value??null,system:c.system??null,owner:owner.id,
  status:helm?'executing':'accepted'})
 if(ops.orders.length>24)ops.orders.shift()
}
export function refit(s,craft,tick,id){
 if(s.model!==1||s.ops.incident)return false
 const a=craft.find(f=>f.frame?.id===id&&f.mode==='bay'&&!f.turnaround&&!f.deck.prep&&f.mission==='recover')
 if(!a)return false
 const e={slot:a.i,start:tick,stage:'Inspection',since:tick,component:['Coolant pump','Power bus','Turbine',null,'Turret drive','Thruster gimbal'][a.type]}
 if(!reserve(s,a,e))return false
 s.ops.incident=e
 a.turnaround=540;a.pilot.available=false;a.fault='inspection';a.u=3
 return true
}
export function emergency(s,craft,tick){
 const ops=s.ops
 if(s.model!==1||ops.incident)return false
 const a=craft.find(f=>!f.visit&&f.mode==='patrol'&&f.mission==='patrol'&&
  (!s.watch||pairOf(f)===s.watch.active)&&craft[f.i^1].mode==='patrol'&&craft[f.i^1].mission==='patrol')
 if(!a)return false
 ops.incident={slot:a.i,start:tick,stage:'Mayday',since:tick}
 if(!reserve(s,a,ops.incident)){ops.incident=null;return false}
 a.frame.condition=Math.min(44,a.frame.condition)
 a.fault='surge'
 if(s.watch)s.watch.due=tick
 ops.seed=(Math.imul(ops.seed,1664525)+1013904223)>>>0
 ops.quiet=60*(480+ops.seed%301)
 return true
}
export function coordinate(s,craft,tick,assign,emit){
 const ops=s.ops
 const active=s.watch||s.fleet?.active&&outbound(s)?.phase==='enroute'
 if(ops.automatic&&active&&!ops.incident&&ops.quiet>0)ops.quiet--
 if(!ops.quiet&&ops.automatic&&active)emergency(s,craft,tick)
 if(ops.automatic&&(s.watch||s.debrief)&&!ops.incident&&!s.command?.repair){
  const due=craft.find(a=>a.frame.condition<80&&a.mode==='bay'&&!a.turnaround&&!a.deck.prep&&a.mission==='recover'&&
   (s.watch||a.pilot.history.at(-1)?.navPatrol))
  if(due)refit(s,craft,tick,due.frame.id)
 }
 const e=ops.incident
 if(!e)return
 if(craft[e.slot].mode==='away')return
 const a=craft[e.slot],escort=craft[e.slot^1],age=tick-e.start
 function stage(name,type){
  delete e.work
  e.stage=name;e.since=tick;emit(type,a.id)
 }
 if(e.stage==='Mayday')stage('Engine surge','mayday')
 if(e.stage==='Engine surge'&&age>=240)stage('Priority recovery','priority')
 if(e.stage==='Priority recovery'&&age>=480)stage('Deck team ready','reception')
 if(a.mode==='patrol'&&age>=720&&(!s.watch||age>=emergencyHold*60)){
  if(s.watch?.active===pairOf(a))s.watch.active=null
  assign(a,'recover');assign(escort,'recover')
 }
 if(a.mode==='return'&&e.stage!=='Escorted return')stage('Escorted return','escort')
 if(a.mode==='land'&&e.stage!=='Final approach')stage('Final approach','final')
 if(a.mode!=='bay')return
 if(a.fault==='surge'){stage('Shutdown','shutdown');a.fault='offline'}
 if(a.turnaround===540&&a.fault==='offline'){
  a.fault='inspection';stage('Inspection','diagnosis')
 }
 // Accumulate powered work, keeping the lift and clearance timings physical.
 if((a.fault==='inspection'||a.fault==='repair')&&tick>e.since){
  e.work=(e.work??(tick-e.since-1)*3)+s.power[1]
 }
 if(a.fault==='inspection'&&e.work>=1080){
  if(craft.some(f=>f.final||f.mode==='land'||f.mode==='launch'))return
  a.fault='repair';stage(e.component+' repair',e.component==='Regulator'?'repair':'overhaul')
 }
 if(a.fault==='repair'&&e.work>=900){
  // Wait for committed traffic, then hold the shared lift corridor for both legs.
  if(!ops.move&&craft.some(f=>f.final||f.mode==='land'||f.mode==='launch'))return
  if(!ops.move)e.removed=a.frame.id
  if(!transport(s,a,e,tick,emit))return
  const repaired=ops.storage[e.destination]
  repaired.condition=100;repaired.status='Ready'
  history(repaired,{start:e.start,tick,component:e.component,result:'Passed'})
  delete a.fault;stage('Power test','tested')
  a.turnaround=241;a.pilot.available=false
  if(s.watch)s.watch.next=pairOf(a)
 }
 if(!a.turnaround){ops.incident=null;emit('restored',a.id)}
}
export function report(s,craft,tick){
 const {officers,orders,incident:e,history}=s.ops
 const speed=Math.hypot(s.vx,s.vz),route=systemOf(s).nav[s.target]
 for(const o of orders)if(o.status==='executing'){
  if(o.type==='navigate'? !route:o.type==='heading'?Math.abs(wrap(s.h-o.value+180)-180)<.5:
   Math.abs(speed-o.value)<.2)o.status='complete'
 }
 const last=history.at(-1),id=e?names[e.slot>>1]+' '+(1+e.slot%2):''
 const patrol=outbound(s)??s.routes?.[0]
 const tasks=[
  s.speed>driveLimit(s)?'Drive limited':Math.abs(s.rate)>.1?'Turning to '+Math.round(s.order):'Hold '+kps(s.speed)+' KPS',
  s.jump?'Jump / '+s.jump.phase:route?'Nav '+(s.target+1)+' / '+Math.round(Math.hypot(route[0]-s.x,route[1]-s.z))+' m':systemOf(s).name+' / No nav set',
  e?id+' / '+e.stage:last&&tick-last.tick<300?'Traffic / '+last.type:'Monitor patrol net',
  s.ops.move?(s.ops.move.inbound?'Dispatch':'Withdraw')+' / Bay '+(1+s.ops.move.rack):e&&craft[e.slot].mode!=='bay'?'Reserve lane / '+id:patrol?routeLabel(patrol):s.watch?'Defense / '+(names[s.watch.active]??'forming'):'Deck control',
  e?e.stage:s.heat>85?'Thermal limit':'Drive '+s.power[0]+' / Deck '+s.power[1],
  e?'Coordinate '+id:s.heat>85?'Reduce drive load':'Monitor departments'
 ]
 officers.forEach((o,i)=>{if(o.task!==tasks[i]){o.task=tasks[i];o.since=tick}})
}
