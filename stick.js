// The captain takes a fighter's stick. The controls are plain numbers on the
// carrier (s.stick), set by the keyboard and mouse, so the simulation stays
// one deterministic step after another whoever flies. Speeds, weapons, locks
// and wingman orders follow the Wing Commander II play guide.
import {specs} from './wc2-data.js'
import {nose,agility,boltSpeed,keepStation,situation} from './dogfight.js'
import {keepOut,bigHull} from './avoid.js'
import {pairOf} from './patrol.js'
import {magazine,launch,dropChaff,seekers,missileNames} from './missiles.js'
import {arm,fit,hit,clearLane} from './combat.js'

const rad=Math.PI/180,clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
export const types=['rapier','sabre','ferret',null,'broadsword','epee']
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const pilotKey=a=>'pilot'+a.i
// Maximum velocities in the play guide, in KPS, are ten times the tabled speed.
export const cruise=spec=>spec.speed*2.667,afterburner=spec=>spec.speed*4.8

export const holding=(s,a)=>s.stick?.i===a.i
export const atStick=(s,a)=>holding(s,a)&&a.mode==='patrol'&&a.mission==='patrol'&&a.u>1.6
const free=a=>a?.frame&&!a.away&&!a.fault&&!a.visit&&!a.battle?.disabled&&a.type!==3
// A fighter still on deck is yours as soon as it has cleared the bow.
export function takeStick(s,craft,i){
 const a=craft[i]
 if(!free(a)||a.mission!=='patrol'||s.jump)return false
 s.stick={i,yaw:0,pitch:0,roll:0,throttle:.75,burn:false,fire:false,order:'free',kills:0,lock:0}
 return true
}
export function releaseStick(s,a){
 if(!s.stick)return
 delete s.stick
 if(a){a.swing=0;a.turn=0;delete a.pace}
}

// Turn a ship about its own axes. Angles are in degrees, in the YXZ order of
// the models, so a full loop comes out as a half turn upside down.
export function rotate(a,yaw,pitch,roll){
 const h=a.h*rad,p=(a.pitch??0)*rad,r=(a.bank??0)*rad
 const sh=Math.sin(h),ch=Math.cos(h),sp=Math.sin(p),cp=Math.cos(p),sr=Math.sin(r),cr=Math.cos(r)
 let f=[sh*cp,sp,-ch*cp],x=[ch*cr-sh*sp*sr,cp*sr,sh*cr+ch*sp*sr],u=[-ch*sr-sh*sp*cr,cp*cr,-sh*sr+ch*sp*cr]
 const mix=(a,b,t)=>{const c=Math.cos(t),s=Math.sin(t);return [a.map((v,k)=>v*c+b[k]*s),b.map((v,k)=>v*c-a[k]*s)]}
 ;[f,x]=mix(f,x,yaw*rad)
 ;[f,u]=mix(f,u,pitch*rad)
 ;[x,u]=mix(x,u,roll*rad)
 a.pitch=Math.asin(clamp(f[1],-1,1))/rad
 if(Math.abs(f[1])<.99999){
  a.h=(Math.atan2(f[0],-f[2])/rad+360)%360
  a.bank=Math.atan2(x[1],u[1])/rad
 }
}
// Right and up of a ship, for the lens and the sights.
export function axes(a){
 const h=a.h*rad,p=(a.pitch??0)*rad,r=(a.bank??0)*rad
 const sh=Math.sin(h),ch=Math.cos(h),sp=Math.sin(p),cp=Math.cos(p),sr=Math.sin(r),cr=Math.cos(r)
 return {ahead:[sh*cp,sp,-ch*cp],right:[ch*cr-sh*sp*sr,cp*sr,sh*cr+ch*sp*sr],up:[-ch*sr-sh*sp*cr,cp*cr,-sh*sr+ch*sp*cr]}
}

export function flyManual(a,s,dt,field){
 const k=s.stick,spec=specs[types[a.type]],was=[a.x,a.y,a.z]
 const burning=k.burn&&(a.fuel??100)>2
 if(k.pace==null)k.pace=Math.hypot(a.dx??0,a.dy??0,a.dz??0)
 const wish=burning?afterburner(spec):cruise(spec)*clamp(k.throttle,0,1)
 k.pace+=clamp(wish-k.pace,-70*dt,(burning?120:55)*dt)
 if(burning)a.fuel=Math.max(0,a.fuel-.75*dt)
 // The nose answers the stick with a little weight, less in heavy ships.
 const limit=agility(spec,Math.min(k.pace,spec.speed*2.6))*(burning?.62:1)
 const soft=Math.min(1,dt*(a.type===4?4.5:7.5))
 k.w??=[0,0,0]
 const want=[clamp(k.yaw,-1,1)*limit,clamp(k.pitch,-1,1)*limit,clamp(k.roll,-1,1)*150]
 // With the stick at rest the wings come level by themselves.
 const idle=!k.roll&&Math.hypot(k.yaw,k.pitch)<.12&&Math.abs(a.pitch)<60
 if(idle)want[2]=clamp(-(a.bank??0)*1.1,-45,45)
 // Close to the firing line the nose settles on it, unless you pull away.
 const aim=targetOf(s)?.b
 if(aim&&!aim.capital&&!burning&&range(a,aim)<520){
  const p=leadPoint(a,aim),v=[p[0]-a.x,p[1]-a.y,p[2]-a.z],{ahead,right,up}=axes(a)
  const on=q=>q[0]*v[0]+q[1]*v[1]+q[2]*v[2],f=on(ahead)
  const off=[Math.atan2(on(right),f)/rad,Math.atan2(on(up),f)/rad],miss=Math.hypot(...off)
  if(f>0&&miss<5)for(const j of [0,1])want[j]=want[j]*(.55+.09*miss)+clamp(off[j]*3.2,-11,11)*(1-.6*Math.min(1,Math.abs(want[j])/limit))
 }
 k.w=k.w.map((v,i)=>{const n=v+(want[i]-v)*soft;return Math.abs(n)<1e-6?0:n})
 rotate(a,k.w[0]*dt,k.w[1]*dt,k.w[2]*dt)
 const n=nose(a)
 // A fighter slides a little through a hard turn before it bites.
 const grip=Math.min(1,dt*6.5),v=[a.dx??0,a.dy??0,a.dz??0].map((c,i)=>c+(n[i]*k.pace-c)*grip)
 ;[a.dx,a.dy,a.dz]=v
 a.x+=(s.vx+a.dx)*dt;a.y+=a.dy*dt;a.z+=(s.vz+a.dz)*dt
 const clear=[a.x,a.y,a.z]
 keepOut(a,field)
 k.scrape=Math.hypot(a.x-clear[0],a.y-clear[1],a.z-clear[2])>.02
 a.vx=(a.x-was[0])/dt;a.vy=(a.y-was[1])/dt;a.vz=(a.z-was[2])/dt
 a.turn=k.w[0];a.swing=0
 delete a.rolled
}

export const scoreOf=k=>(k.kills===1?'1 kill':(k.kills||'No')+' kills')+(k.rounds?'  ·  '+Math.min(100,Math.round(100*(k.hits??0)/k.rounds))+'% of volleys on target':'')
// Whoever is behind you with guns to bear.
export function tailing(s,a){
 return contactsOf(s,a).filter(({b})=>!b.capital&&b.prey===a.i&&range(a,b)<520&&situation(b,a).facing>.8&&situation(a,b).facing<.1)
  .sort((p,q)=>range(a,p.b)-range(a,q.b))[0]?.b??null
}
const groups=s=>[['skirmish',s.skirmish],['raid',s.raid],['range',s.range]].filter(([,g])=>g&&!g.done&&g.system===s.system)
const shown=a=>fit(a)&&!a.jump
export function contactsOf(s,a){
 return groups(s).flatMap(([name,g])=>g.ships.map((b,n)=>({name,n,b,g}))).filter(c=>shown(c.b)&&range(a,c.b)<4000)
}
export function targetOf(s){
 const k=s.stick?.target,g=k&&s[k.g]
 const b=g&&!g.done&&g.system===s.system&&g.ships[k.n]
 return b&&shown(b)?{b,g,name:k.g,n:k.n}:null
}
const lockOn=(k,c)=>{
 if(k.target?.g!==c?.name||k.target?.n!==c?.n)k.lock=0
 k.target=c?{g:c.name,n:c.n}:null
}
// Nearest to the gunsight, so a glance and a key are enough.
const sightCost=(a,b)=>{const {range:d,facing}=situation(a,b);return d*(1.35-facing)}
export function leadPoint(a,b,speed=boltSpeed){
 const u=[b.vx-a.vx,(b.vy??0)-a.vy,b.vz-a.vz]
 let t=range(a,b)/speed
 for(let i=0;i<3;i++)t=Math.hypot(b.x+u[0]*t-a.x,b.y+u[1]*t-a.y,b.z+u[2]*t-a.z)/speed
 return [b.x+u[0]*t,b.y+u[1]*t,b.z+u[2]*t]
}
export const bank=(b,t)=>Math.min(100,(b.charge??100)+(t-(b.fired??t))*.34)
export const loads=(a,state)=>[...Object.keys(magazine(state,types[a.type])).filter(k=>state.missiles[k]>0),...state.torps?['torpedo']:[]]
export const loadName=k=>missileNames[k]??'Torpedo'

// Guns, seekers and the wingman, once a tick after the other pilots have
// made up their minds.
export function runStick(s,craft,emit){
 const k=s.stick,a=k&&craft[k.i],t=s.sectorTick
 if(s.range&&(!k||s.range.system!==s.system)&&!s.range.effects.length)delete s.range
 if(!k)return
 if(!free(a)||s.jump||a.mission!=='patrol'||!['bay','launch','patrol'].includes(a.mode)){
  emit('stickScore',a?.id,scoreOf(k))
  releaseStick(s,a)
  emit('stickLost',a?.id,a?.battle?.disabled?'damage':a?.fault?'fault':'recall')
  return
 }
 if(!atStick(s,a))return
 const state=arm(a),spec=specs[types[a.type]]
 k.since??=t
 const near=contactsOf(s,a)
 if(!targetOf(s))lockOn(k,near.filter(c=>range(a,c.b)<2200).sort((p,q)=>sightCost(a,p.b)-sightCost(a,q.b))[0])
 const aim=targetOf(s)
 // Your fight sets the clock: nobody flies off schedule while you are in it.
 if(aim&&range(a,aim.b)<1100){
  if(s.raid?.spawnTick!=null&&s.raid===aim.g)s.raid.spawnTick++
  if(s.skirmish===aim.g&&aim.g.leaving==null)aim.g.start++
 }
 // The sky is clear again: what did it come to?
 if(aim&&range(a,aim.b)<1000&&!k.engaged)k.engaged=t
 else if(k.engaged&&!near.some(c=>range(a,c.b)<2600)){
  emit('stickClear',a.id,scoreOf(k))
  delete k.engaged
 }
 const open=loads(a,state)
 if(!open.includes(k.weapon))k.weapon=open[0]??null
 // Seekers build their lock while the target is where they need it.
 const need=k.weapon==='torpedo'?1.5:seekers[k.weapon]?.aim??0
 let ready=false
 if(k.weapon&&aim){
  const {range:d,facing,aspect}=situation(a,aim.b)
  const good=k.weapon==='torpedo'?aim.b.capital&&facing>.94&&d<950:
   aim.b.capital?k.weapon==='DF'&&d<500:k.weapon==='HS'?facing>.9&&aspect<-.2&&d<560:k.weapon==='IR'?facing>.82&&d<640:k.weapon==='FF'?d<800:true
  k.lock=good?Math.min(need*60,(k.lock??0)+1):Math.max(0,(k.lock??0)-4)
  ready=good&&k.lock>=need*60
 }else k.lock=0
 k.ready=ready
 if(k.fire&&!(state.cool>t)){
  const charge=bank(state,t)
  if(charge>=9){
   const group=aim?.g??near[0]?.g??(s.range??={system:s.system,ships:[],effects:[],kills:0})
   const n=nose(a),own=[a.vx,a.vy,a.vz]
   let way=n
   if(aim){
    // The guns converge on the lead point once it is inside the sight.
    const p=leadPoint(a,aim.b),v=[p[0]-a.x,p[1]-a.y,p[2]-a.z],d=Math.max(1,Math.hypot(...v)),u=v.map(c=>c/d)
    if(u[0]*n[0]+u[1]*n[1]+u[2]*n[2]>Math.cos(2.6*rad))way=u
   }
   const from=[a.x,a.y,a.z].map((c,i)=>c+n[i]*2.2+own[i]/60),list=spec.guns,spread=Math.max(1,...list.map(([,x])=>Math.abs(x)))
   group.effects.push({born:t,free:true,by:a.i,enemy:false,from,to:from.map((c,i)=>c+(way[i]*boltSpeed+own[i])*.8),
    life:48,duration:48,damage:16,h:a.h,bank:Math.round(a.bank??0)||0,
    mounts:list.map(([gun,x])=>[gun,x/spread*2.16])})
   k.rounds=(k.rounds??0)+1
   state.charge=charge-9;state.fired=t;state.cool=t+15
  }
 }
 // The wingman: his own judgement, your wing, your target or your tail.
 const mate=craft[a.i^1]
 if(mate.mode==='patrol'&&mate.mission==='patrol'&&mate.u>1.6&&!mate.fault&&!mate.battle?.disabled&&
    (k.order==='form'||!mate.intercept&&!mate.visit)){
  const v=keepStation(mate,a,a.i%2?2:1)
  const most=afterburner(specs[types[mate.type]])*.8,d=Math.max(1,Math.hypot(...v)),c=Math.min(1,most/d)
  mate.agile=agility(specs[types[mate.type]],Math.min(d,most))
  mate.intercept=[v[0]*c-s.vx,v[1]*c,v[2]*c-s.vz]
  mate.track=0
 }
}
// Who the wingman goes for under your orders, or null for a free choice.
export function wingTarget(s,a,group,targets){
 const k=s.stick
 if(!k||(k.i^1)!==a.i||k.order==='free')return null
 if(k.order==='mine')return targets.find(b=>b===targetOf(s)?.b)??null
 if(k.order==='help'){
  const you={...s.stick}
  const after=targets.filter(b=>b.prey===you.i)
  return after.sort((p,q)=>range(p,a)-range(q,a))[0]??null
 }
 return null
}

// Single presses. Returns a short answer for the log, or null if nothing came of it.
export function press(s,craft,key,emit){
 const k=s.stick,a=k&&craft[k.i],t=s.sectorTick
 if(!k||!atStick(s,a))return null
 const state=arm(a),mate=craft[a.i^1],aim=targetOf(s)
 const list=()=>contactsOf(s,a).sort((p,q)=>range(a,p.b)-range(a,q.b))
 if(key==='target'){
  const c=list(),at=c.findIndex(x=>x.b===aim?.b)
  if(!c.length)return 'No hostile contacts'
  lockOn(k,c[(at+1)%c.length]);return null
 }
 if(key==='sight'){
  const c=list().sort((p,q)=>sightCost(a,p.b)-sightCost(a,q.b))[0]
  if(!c)return 'No hostile contacts'
  lockOn(k,c);return null
 }
 if(key==='weapon'){
  const open=loads(a,state)
  if(!open.length)return 'Guns only'
  k.weapon=open[(open.indexOf(k.weapon)+1)%open.length];k.lock=0
  return loadName(k.weapon)
 }
 if(key==='chaff'){
  magazine(state,types[a.type])
  if(!state.chaff)return 'No chaff pods'
  state.chaff--
  const group=aim?.g??contactsOf(s,a)[0]?.g??s.range
  if(group)dropChaff(group,a,t,pilotKey(a))
  return 'Chaff away'
 }
 if(key==='missile'){
  if(!k.weapon)return 'Guns only'
  if(state.rail>t)return null
  if(!aim&&k.weapon!=='DF')return 'No target'
  if(k.weapon==='torpedo'){
   if(!aim.b.capital)return 'Torpedoes are for capital ships'
   if(!k.ready)return 'No lock. Hold steady'
   if(!clearLane(a,aim.b,[...craft,...aim.g.ships]))return 'Line of fire blocked'
   hit(aim.g,a,aim.b,t,450,true)
   state.torps--;state.rail=t+120;k.lock=0
   emit('torpedoAway',a.id,aim.b.name)
   return null
  }
  if(!k.ready&&k.weapon!=='DF')return 'No lock'
  const group=aim?.g??(s.range??={system:s.system,ships:[],effects:[],kills:0})
  state.missiles[k.weapon]--
  launch(group,a,aim?.b,t,k.weapon,aim?.n??null,a.i)
  state.rail=t+40;k.lock=0
  return loadName(k.weapon)+' away'
 }
 const wing=mate.pilot?.callsign
 if(['free','form','mine','help'].includes(key)){
  if(mate.mode!=='patrol'||mate.battle?.disabled||mate.fault)return 'No wingman on station'
  if(key==='mine'){
   if(!aim)return 'No target'
   if(aim.b.capital&&!mate.battle?.torps)return wing+': my guns will not scratch that ship.'
  }
  k.order=key
  return wing+': '+{free:'breaking and attacking!',form:'forming on your wing.',mine:'I have your target.',help:'hang on, I am coming.'}[key]
 }
 if(key==='report'){
  if(mate.mode==='bay')return 'No wingman on station'
  const m=arm(mate),f=specs[types[mate.type]]
  return wing+': shields '+Math.round(100*m.shield/f.shield)+'%, armor '+Math.round(100*m.armor/f.armor)+'%'
 }
 if(key==='taunt'){
  if(!aim)return 'No target'
  if(aim.b.capital||range(a,aim.b)>1200)return 'They are not listening'
  aim.b.prey=a.i;aim.b.taunted=t+900
  delete aim.b.mind
  return ['Come and get me, hairball!','Your claws are dull, cat.','Is that the best the Empire can send?','I have swept fiercer things out of a hangar.'][Math.floor(t/60)%4]
 }
 return null
}
