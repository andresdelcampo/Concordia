import {identify} from './campaign.js'
// Coordinates are in the carrier frame. Racks are numbered across the upper tier first.
// Types: 0 Rapier, 1 Sabre, 2 Ferret, 4 Broadsword, 5 Epee. 3 is a retired slot.
// Each plan lists type and stand by flight post. Every pair spans both runways.
// Broadswords take the outer forward stands, with only Epees parked behind them.
export const loadouts={
 standard:{types:[0,0,1,1,2,2],stands:[0,2,4,1,3,5]},
 strike:{types:[0,0,4,4,5,5],stands:[1,4,3,5,0,2]},
 escort:{types:[4,0,4,0,5,5],stands:[3,1,5,4,0,2]}
}
export const storageLayout=[0,1,null,2,2,null,0,1]
export const travelTicks=480,legTicks=840
export const palletOffset=[1.03724,1.11397,0.88074,null,1.15921,.87606]
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
export const frame=(id,type,location,sorties=0)=>({
 id,type,location,sorties,condition:100,status:'Ready',history:[],travel:0
})
// New types follow the original eight rack numbers, so every tail stays unique.
const commission=id=>[4,5].flatMap((type,k)=>[1,2,3,4].map(n=>
 ({...frame(id+'/reserve/'+(8+4*k+n),type,'hold'),status:'Stored'})))
export function inventory(id){
 return storageLayout.map((type,i)=>type==null?null:frame(id+'/reserve/'+(i+1),type,'rack/'+i))
}
export function history(record,item){
 record.history.push(item)
 if(record.history.length>32)record.history.shift()
}
export function pilot(p,assignment){
 return identify({experience:p.sorties*2,history:[],assignment,...p})
}
export function outfit(s,craft){
 const o=s.ops
 o.storage??=inventory(s.id)
 o.storage=o.storage.map((f,i)=>f&&({...frame(f.id,f.type,'rack/'+i),...f}))
 o.pool=[7,8].map(n=>pilot({id:s.id+'/pilot/'+n,available:true,sorties:0},null))
 o.move=null
 for(const a of craft){
  a.stand=loadouts.standard.stands[a.i]
  a.type=loadouts.standard.types[a.i]
  a.frame=frame(a.id,a.type,a.mode==='bay'?'stand/'+a.stand:a.mode,a.sorties)
  a.pilot=pilot(a.pilot,a.frame.id)
  if(a.fault){
   a.frame.condition=44
   a.frame.status=a.fault
  }
 }
 if(o.incident&&!reserve(s,craft[o.incident.slot],o.incident))throw Error('Missing reserve')
}
// Concordia keeps two Rapiers and one of every other type within hoist reach.
// Upgrade the original paired racks without disturbing an engineering transfer.
export function stockConcordia(s){
 if(s.model!==1)return
 const o=s.ops,e=o.incident
 if(!o.hold.length)o.hold=commission(s.id)
 const standard=o.loadout==='standard'
 for(const [from,to] of standard?[[1,4],[2,5]]:[[4,1],[5,2]]){
  const i=o.storage.findIndex((f,i)=>f?.type===from&&i!==e?.source&&i!==e?.destination&&!f.travel)
  const j=o.hold.findIndex(f=>f.type===to)
  if(i<0||j<0)throw Error('Missing storage exchange')
  const stored=o.storage[i],ready=o.hold[j]
  stored.location='hold';stored.status='Stored'
  ready.location='rack/'+i;ready.status='Ready'
  o.storage[i]=ready;o.hold[j]=stored
 }
}
// Exchange airframes between the deck, racks and hold without losing records.
export function configure(s,craft,tick,value){
 const o=s.ops
 if(s.model!==1||typeof value!=='string'||!Object.hasOwn(loadouts,value)||s.watch||o.incident||o.move||
  craft.some(a=>a.stowed||a.mode!=='bay'||a.mission!=='recover'||!a.frame||a.fault||a.turnaround||a.deck.prep||!a.pilot.available)||
  o.storage.some(f=>f&&(f.travel||f.status!=='Ready')))return false
 if(o.loadout===value&&!craft.every(a=>a.type===a.i%3))return true
 const {types,stands}=loadouts[value]
 const all=[...craft.map(a=>a.frame),...o.storage.filter(Boolean),...o.hold]
 const free=new Set(all)
 const take=f=>{free.delete(f);return f}
 // Posts keep a suitable airframe. The rest draw by the usual reserve ranking.
 const fitted=craft.map(a=>a.frame.type===types[a.i]?take(a.frame):null)
 for(const a of craft){
  const f=fitted[a.i]??take([...free].filter(f=>f.type===types[a.i])
   .sort((a,b)=>b.condition-a.condition||a.sorties-b.sorties||(a.id<b.id?-1:1))[0])
  a.type=f.type;a.stand=stands[a.i]
  if(a.frame!==f){
   a.frame=f
   a.pilot.assignment=f.id
   history(a.pilot,{tick,assigned:f.id})
  }
  f.location='stand/'+a.stand;f.status='Ready';f.travel=0
 }
 // Replace any reserve selected for flight with the same type from the hold.
 const racks=o.storage.map(f=>f&&free.has(f)?take(f):null)
 o.storage=o.storage.map((f,i)=>f&&(racks[i]??take([...free].find(r=>r.type===f.type))))
 o.storage.forEach((f,i)=>{if(f){f.location='rack/'+i;f.status='Ready';f.travel=0}})
 o.hold=[...free]
 for(const f of o.hold){f.location='hold';f.status='Stored';f.travel=0}
 o.loadout=value
 return true
}
export function reserve(s,a,e){
 const racks=s.ops.storage
 const spare=racks.filter(f=>f?.type===a.type&&f.status==='Ready')
  .sort((a,b)=>b.condition-a.condition||a.sorties-b.sorties)[0]
 e.source=racks.indexOf(spare)
 e.destination=e.component?racks.lastIndexOf(null):racks.indexOf(null)
 e.component??='Regulator'
 return e.source>=0&&e.destination>=0
}
export function stageReserve(s,craft,tick){
 const {incident:e,storage,hold}=s.ops
 // The hangar crews keep working on what comes back to the hold.
 if(tick%1200===0){
  const worn=hold.filter(f=>f.condition<100).sort((a,b)=>b.condition-a.condition)[0]
  if(worn)worn.condition=Math.min(100,worn.condition+4)
 }
 for(const [i,f] of storage.entries())if(f){
  const stage=e&&i===e.source&&tick-e.start>=480&&craft[e.slot].fault
  f.travel=stage?Math.min(travelTicks,f.travel+1):Math.max(0,f.travel-1)
 }
}
export function rackPose(i,f){
 return [(1.5-i%4)*9.31,(i<4?10.29:6.15)+palletOffset[f.type],87.4-1.56*ease(f.travel/travelTicks),0]
}
// The hoist tows the pallet broadside and backwards without changing its
// bow-facing orientation. Delivery retraces the same path.
export function position(move,pad){
 const {rack,frame:f,elapsed,inbound}=move
 const [x,y,z]=pad,[rx,ry,rz]=rackPose(rack,f)
 const t=(inbound?legTicks-elapsed:elapsed)/60
 const ramp=(a,b)=>ease((t-a)/(b-a))
 return [x+(rx-x)*ramp(2,6),y+(11.4-y)*ramp(0,2)+(ry-11.4)*ramp(9,10.4),
  z+(76.9-z)*ramp(6,9)+(rz-76.9)*ramp(10.4,12),0]
}
export function transport(s,a,e,tick,emit){
 const o=s.ops
 if(!o.move){
  o.move={rack:e.destination,frame:a.frame,elapsed:0,inbound:false,stand:a.stand}
  a.frame=null
  a.pilot.assignment=null
  emit('transfer',a.id)
 }
 const m=o.move
 m.frame.location='lift'
 m.frame.status='Transfer'
 if(++m.elapsed<legTicks)return false
 if(!m.inbound){
  m.frame.location='rack/'+m.rack
  m.frame.status='Testing'
  o.storage[m.rack]=m.frame
  m.frame=o.storage[e.source]
  o.storage[e.source]=null
  m.frame.status='Transfer';m.frame.location='lift'
  m.inbound=true;m.elapsed=0;m.rack=e.source
  emit('replacement',a.id)
  return false
 }
 a.frame=m.frame
 a.frame.travel=0;a.frame.status='Ready';a.frame.location='stand/'+a.stand
 o.move=null
 const rested=o.pool.filter(p=>p.available).sort((a,b)=>Math.max(0,(a.duty?.restUntil??0)-tick)-Math.max(0,(b.duty?.restUntil??0)-tick)||a.sorties-b.sorties||b.experience-a.experience)[0]
 a.pilot.available=true
 if(rested){
  o.pool[o.pool.indexOf(rested)]=a.pilot
  a.pilot=rested
 }
 a.pilot.assignment=a.frame.id
 history(a.pilot,{tick,assigned:a.frame.id})
 emit('assigned',a.id)
 return true
}
export function checkInventory(s,craft,ids,pilots){
 const {storage,pool,move:m,incident:e,loadout,hold}=s.ops
 if(typeof loadout!=='string'||!Object.hasOwn(loadouts,loadout)||!Array.isArray(hold))throw Error('Invalid loadout')
 const plan=loadouts[loadout],standard=loadout==='standard'
 const aboard=[...new Set(plan.types)]
 // Standard flights may exchange types. Their stands accept the original fittings.
 const borrowed=craft.filter(a=>a.stowed)
 const parked=a=>hold.find(f=>f.id===a.stowed)
 if(borrowed.some(a=>!standard||a.type!==4||!parked(a)||parked(a).type===4)||
    new Set(borrowed.map(a=>a.stowed)).size!==borrowed.length)throw Error('Invalid strike assignment')
 const fits=a=>standard?[a.stand%3,[0,1,0,2,1,2][a.stand]].includes(a.stowed?parked(a).type:a.type):
  a.type===plan.types[a.i]&&a.type===plan.types[plan.stands.indexOf(a.stand)]
 const valid=f=>f&&typeof f.id==='string'&&f.id&&[0,1,2,4,5].includes(f.type)&&
  Number.isInteger(f.travel)&&f.travel>=0&&f.travel<=travelTicks&&Number.isInteger(f.condition)&&
  f.condition>=0&&f.condition<=100&&Number.isSafeInteger(f.sorties)&&f.sorties>=0&&Array.isArray(f.history)
 const rack=i=>Number.isInteger(i)&&i>=0&&i<8
 if(!Array.isArray(storage)||storage.length!==8||!Array.isArray(pool)||pool.length!==2||
  new Set(craft.map(a=>a.stand)).size!==6||craft.some(a=>!Number.isInteger(a.stand)||a.stand<0||a.stand>=6||
  !fits(a)||a.pilot.assignment!==(a.frame?.id??null)||
  (a.frame?a.frame.type!==a.type:!m||e?.slot!==a.i))||
  (e&&(!rack(e.source)||!rack(e.destination)||e.source===e.destination))||
  (e&&craft[e.slot].fault&&(m?.inbound?
   storage[e.destination]?.id!==e.removed||storage[e.destination]?.status!=='Testing':
   storage[e.destination]!==null||storage[e.source]?.type!==craft[e.slot].type))||
  (m&&(!e||typeof m.inbound!=='boolean'||craft[e.slot].fault!=='repair'||craft[e.slot].frame!==null||!valid(m.frame)||m.stand!==craft[e.slot].stand||m.frame.type!==craft[e.slot].type||
   m.rack!==(m.inbound?e.source:e.destination)||storage[m.rack]||!Number.isInteger(m.elapsed)||
   m.elapsed<0||m.elapsed>=legTicks)))throw Error('Invalid storage')
 const all=[...storage,...craft.map(a=>a.frame),m?.frame].filter(Boolean)
 const legacy=!borrowed.length&&aboard.every(type=>all.filter(f=>f.type===type).length===4)
 if(storage.some((f,i)=>f&&f.location!=='rack/'+i)||
    all.length!==12||!all.every(valid))throw Error('Invalid airframes')
 if((hold.length||!standard||!legacy)&&(hold.length!==8||!hold.every(f=>valid(f)&&f.location==='hold'&&f.status==='Stored'&&!f.travel)))throw Error('Invalid hold')
 for(const type of [0,1,2,4,5]){
  const expected=legacy?(aboard.includes(type)?4:0):plan.types.filter(t=>t===type).length+(type===0?2:1)+
   borrowed.filter(a=>a.type===type).length-borrowed.filter(a=>parked(a).type===type).length
  if(all.filter(f=>f.type===type).length!==expected||
   (hold.length&&hold.filter(f=>f.type===type).length!==4-expected))throw Error('Invalid complement')
 }
 if(!hold.length)hold.push(...commission(s.id))
 all.push(...hold)
 if(new Set(all.map(f=>f.id)).size!==all.length)throw Error('Duplicate airframe')
 for(const f of all)if(!craft.some(a=>a.id===f.id)){
  if(ids.has(f.id))throw Error('Duplicate airframe')
  ids.add(f.id)
 }
 for(const p of pool){
  if(!p||typeof p.id!=='string'||pilots.has(p.id)||p.assignment!==null||typeof p.available!=='boolean'||
    !Number.isSafeInteger(p.sorties)||p.sorties<0)throw Error('Invalid standby pilot')
  pilots.add(p.id)
 }
 for(const p of [...pool,...craft.map(a=>a.pilot)])if(!Array.isArray(p.history)||!Number.isFinite(p.experience))throw Error('Invalid duty record')
 if(legacy)stockConcordia(s)
}
