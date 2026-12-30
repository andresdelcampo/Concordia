import {arrives,cycle,stays,withdrawing,raidAge,spawnRaid,withBomberCover,shortcutGroup,jumpPose,missionGroup} from './warband.js'
import {specs} from './wc2-data.js'
import {traffic,convoyStage,transportHulls} from './traffic.js'
import {systemOf} from './systems.js'
import {pair} from './patrol.js'
import {routeFor} from './missions.js'
import {detection} from './reactor.js'
import {hulls,clearCourse,keepOut,berthOf,sidestep,skinPoint,bigHull} from './avoid.js'

const rad=Math.PI/180,clamp=(v,m)=>Math.max(-m,Math.min(m,v))
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const bearing=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)/rad
const turn=(a,b)=>(bearing(a,b)-a.h+540)%360-180
const types=['rapier','sabre','ferret',null,'broadsword','epee']
const nearest=(a,list)=>list.reduce((best,b)=>!best||range(a,b)<range(a,best)?b:best,null)
const point=a=>[a.x,a.y,a.z]
const protectedHull=b=>b.type==='ralatha'||b.type==='fralthra'

// INTELSHP has 27 probability/action/action triples. Contexts and maneuvers
// are interpretations, not a port of the DOS executable's opcode handlers.
function maneuver(a,b,t,i){
 const d=range(a,b),off=Math.abs(turn(a,b))
 const row=d<105?1:off>110?3:d>600?0:off>45?4:5
 const column=a.armor<specs[a.type].armor*.4?2:a.shield<20?1:0
 const [chance,left,right]=specs[a.type].ai[row*3+column]
 const roll=((Math.imul(t+i*379,2654435761)>>>0)/4294967296)*100
 const op=roll<chance?left:right
 return ({40:0,48:0,49:24,29:74,37:115,30:90,18:67,17:35,8:60,14:45,41:80,36:55,12:50,21:125})[op]??0
}

// Repeatable dice: the same tick and shooter always give the same number.
const dice=(t,i,salt=2654435761)=>(Math.imul(t+i*379+1,salt)>>>0)/4294967296

// What everyone has to fly around this tick. Rebuilt before each use, never
// saved. See avoid.js.
let around={hulls:[],fighters:[]}
export function lookAround(s,craft){
 const pilots=craft.filter(a=>a.mode==='patrol'||a.mode==='return')
 around={hulls:hulls(s),fighters:[s.skirmish,s.raid].flatMap(g=>g?.system===s.system?
  g.ships.filter(a=>!a.capital&&!a.gone&&!a.destroyed):[]).concat(pilots)}
 return around
}

function steer(a,b,t,i,withdraw,age,station=false){
 a.slot=i
 const spec=specs[a.type],limit=a.capital?6:spec.speed*1.9
 if(!station&&!a.run&&!a.capital&&(!a.decide||t>=a.decide)){
  a.offset=maneuver(a,b,t,i)*(i%2?1:-1)||0
  a.decide=t+65+i*3
 }
 const offset=station?0:a.run?(a.run.breaking?(i%2?155:-155):0):a.jink>t?a.jinkSide:a.offset||0
 let heading=(a.h+turn(a,b)+(withdraw?180:offset))*rad
 let speed=spec.speed*(a.capital?1.1:!withdraw&&age<24?1:2.8)
 const d=Math.hypot(a.x-b.x,a.z-b.z)
 if(a.capital&&!withdraw&&d<standoff+400){
  // Close to gun range, then come about onto the target's course and trade
  // broadsides. Capital ships used to press on until they sat on top of it.
  const k=clamp((standoff-d)*.07,16)/Math.max(1,d)
  const x=b.vx+(a.x-b.x)*k,z=b.vz+(a.z-b.z)*k
  if(Math.hypot(x,z)>3)heading=Math.atan2(x,-z)
  speed=Math.max(8,Math.min(spec.speed*1.45,Math.hypot(x,z)))
  a.pace=speed=(a.pace??spec.speed*1.1)+clamp(speed-(a.pace??spec.speed*1.1),.04)
 }
 const climb=a.capital?0:clamp((b.y+30*(i%3-1)-a.y)*.65,speed*.45)
 let wish=[speed*Math.sin(heading),climb,-speed*Math.cos(heading)]
 if(!a.capital){
  const push=sidestep(a,around.fighters)
  wish=wish.map((v,k)=>v+push[k])
 }
 wish=a.capital?clearCourse(a,wish,around.hulls,90+a.length*.5,14):clearCourse(a,wish,around.hulls)
 const error=(Math.atan2(wish[0],-wish[2])/rad-a.h+900)%360-180
 // Roll in and out of turns instead of snapping between them.
 const yaw=clamp(error*2,limit),was=a.yaw??0
 a.yaw=was+clamp(yaw-was,limit*(a.capital?.02:.09))
 a.h=(a.h+a.yaw/60+360)%360
 a.bank=-a.yaw/limit*(a.capital?2:43)||0
 a.vx=speed*Math.sin(a.h*rad);a.vz=-speed*Math.cos(a.h*rad)||0
 a.vy+=clamp(clamp(wish[1],speed*(a.capital?.25:.85))-a.vy,a.capital?.06:2.6)
 a.pitch=a.capital?0:Math.atan2(a.vy,speed)/rad
 a.x+=a.vx/60;a.y+=a.vy/60;a.z+=a.vz/60
 keepOut(a,around.hulls,a.capital?berthOf(a):3+a.length*.4)
}
// Capital ships trade fire from here, inside their 740 gun range.
const standoff=570

// Grikaths have to hold the carrier in their sights. A missed approach
// turns into a new pass rather than a point-blank launch through the deck.
function bomberPass(r,a,s,i,age,emit){
 const t=s.sectorTick
 const run=a.run??={torps:3,lock:0,breaking:false}
 const d=range(a,s)
 if(run.breaking&&d>930&&run.torps)run.breaking=false
 if(d<330)run.breaking=true
 steer(a,s,t,i,false,age)
 const aligned=Math.abs(turn(a,s))<16&&Math.abs(a.y-s.y)<d*.3
 run.lock=!run.breaking&&aligned&&d<950?run.lock+1:0
 if(run.lock<90||d>540-55*(i%3)||a.cool>t)return
 hit(r,a,s,t,28,true)
 const round=r.effects.at(-1)
 round.grikath=i
 // Intersect the incoming path with Concordia's elongated shield envelope.
 const h=s.h*rad,dx=a.x-s.x,dz=a.z-s.z
 const across=dx*Math.cos(h)+dz*Math.sin(h),along=dx*Math.sin(h)-dz*Math.cos(h)
 const k=1/Math.hypot(across/90,along/235,(a.y-s.y)/55)
 round.center=round.to
 round.to=round.center.map((v,j)=>v+(round.from[j]-point(s)[j])*k)
 // It only has to cover the distance to the shields.
 round.life=round.duration=Math.round(60*separation(round.from,round.to)/160)
 run.torps--
 run.lock=0
 run.breaking=true
 a.cool=t+420
 emit('incomingTorpedo',s.id,a.name)
}

// Rotate local hull axes into world space in the same YXZ order as the models.
function defendBomber(group,a,b,t){
 if(a.hostile?a.type!=='grikath':a.type!==4)return
 if(b.capital||b.type==='grikath'||b.type===4||a.battle?.disabled)return
 const d=range(a,b)
 if(d>480||d<1)return
 const h=a.h*rad,p=(a.pitch??0)*rad,r=(a.bank??0)*rad
 const sh=Math.sin(h),ch=Math.cos(h),sp=Math.sin(p),cp=Math.cos(p),sr=Math.sin(r),cr=Math.cos(r)
 const aft=[-sh*cp,-sp,ch*cp],right=[ch*cr-sh*sp*sr,cp*sr,sh*cr+ch*sp*sr]
 const up=[-ch*sr-sh*sp*cr,cp*cr,-sh*sr+ch*sp*cr]
 const lead=d/720
 const delta=[b.x-a.x+lead*b.vx,b.y-a.y+lead*(b.vy??0),b.z-a.z+lead*b.vz]
 const dot=axis=>axis.reduce((sum,v,i)=>sum+v*delta[i],0)
 const back=dot(aft),side=dot(right),len=Math.hypot(...delta)
 // The Grikath has one wide tail arc. Broadsword waist guns take over
 // abeam, leaving the forward cone to the pilot.
 const rear=a.hostile||back>=Math.abs(side)
 if(rear?back<len*.22:Math.abs(side)<len*.5||back<-.42*len)return
 const mount=rear?'rear':side<0?'port':'starboard'
 const battery=a.hostile?a:arm(a)
 const ready=battery.turrets??={}
 if(t<ready[mount])return
 ready[mount]=t+60
 const x=rear?0:Math.sign(side)*1.45,z=rear?(a.hostile?3.8:2.1):.2
 const from=point(a).map((v,i)=>v+x*right[i]+.38*up[i]+z*aft[i])
 hit(group,a,b,t,a.hostile?10:16,false,{mount,from})
 if(!group.turretShot||t-group.turretShot.tick>=210){
  group.turretShot={tick:t,mount,enemy:group.ships.indexOf(a.hostile?a:b),fighter:a.hostile?b.i:a.i,hostile:!!a.hostile}
 }
}

// Nobody shoots perfectly. Rounds land in a circle around the lead point that
// widens with range and with how hard the target is turning, so long shots
// mostly streak past and the kills come out of close passes. Escorts that
// guard a ship or stalk a bomber take steadier aim.
function scatter(a,b,t,to){
 const d=range(a,b),i=a.i??a.slot??11
 const jinking=Math.min(1,Math.abs(b.yaw??b.turn??0)/80)
 const wide=(2+d*(a.hostile?.057:.05)*(a.screenSide||a.pursuit!=null?.7:1))*(1+.5*jinking)*Math.sqrt(dice(t,i))
 const spin=2*Math.PI*dice(t,i,2246822507)
 const x=(to[0]-a.x)/Math.max(1,d),z=(to[2]-a.z)/Math.max(1,d)
 to[0]-=z*wide*Math.cos(spin);to[2]+=x*wide*Math.cos(spin)
 to[1]+=wide*Math.sin(spin)
}

// Damage per volley and the pause between bursts, in ticks. Three volleys on
// target strip a light fighter's shields; it takes several passes to kill.
const guns={friend:{damage:17,pause:45},foe:{damage:10,pause:75}}

// A pilot who has just been hit breaks across the line of fire first.
function weave(a,t,v){
 if(!(a.battle?.jink>t))return v
 const [x,y,z]=v,k=a.battle.jinkSide
 return [x*.3-z*k*.95,y+45*k,z*.3+x*k*.95]
}

// Squeeze off a burst, then line up again.
function burst(group,a,b,t,damage,state,pause){
 hit(group,a,b,t,damage)
 state.rounds=((state.rounds??0)+1)%4
 state.cool=t+(state.rounds?8:pause)
}
// The nose has to be on the target, in elevation as well as in azimuth.
function sighted(a,b,limit=16){
 const d=Math.max(1,range(a,b)),t=d/720,p=(a.pitch??0)*rad,h=a.h*rad
 const x=b.x-a.x+b.vx*t,y=b.y-a.y+(b.vy??0)*t,z=b.z-a.z+b.vz*t
 const cos=(x*Math.sin(h)*Math.cos(p)+y*Math.sin(p)-z*Math.cos(h)*Math.cos(p))/Math.max(1,Math.hypot(x,y,z))
 return cos>Math.cos(limit*rad)
}

// Slow enough to watch one run in, and for the batteries to answer.
const torpedoSpeed=190
function hit(r,a,b,tick,damage,torpedo=false,turret=null){
 // Record the participants in each sustained exchange, without model or
 // camera references. New volleys can change targets several times a second.
 const enemy=a.hostile?a:b,friend=a.hostile?b:a
 const index=r.ships.indexOf(enemy),last=r.exchange
 // Stay with one raider while it is still in the fight, so that the Director
 // tells its story to the end instead of hopping between targets.
 if(last?.enemy===index)last.live=tick
 const same=last?.enemy===index||!last||r.ships[last.enemy].gone||tick-last.live>=150
 if(same&&(!last||tick-last.tick>=180||r.ships[last.enemy].gone&&tick-last.tick>=60)){
  r.exchange={tick,live:tick,pass:(last?.pass??-1)+1,enemy:index,fighter:friend.i??null,
   transport:friend.kind==='freighter'?1:friend.kind==='tender'?2:null}
 }
 const guns=torpedo?[['torpedo',0]]:specs[a.hostile?a.type:types[a.type]]?.guns??[['flak',0]]
 let duration=Math.max(5,Math.round(60*range(a,b)/(torpedo?torpedoSpeed:720)))
 const lead=[b.x+b.vx*duration/60,b.y+(b.vy??0)*duration/60,b.z+b.vz*duration/60]
 const big=bigHull(b)&&(!torpedo||b.capital)
 // Rounds burst on the plating, not in the middle of the ship.
 const to=big?skinPoint({...b,x:lead[0],y:lead[1],z:lead[2]},turret?.from??point(a)):lead
 if(!torpedo&&!big)scatter(a,b,tick,to)
 if(torpedo&&big)duration=Math.max(5,Math.round(60*separation(point(a),to)/torpedoSpeed))
 const spread=Math.max(1,...guns.map(([,x])=>Math.abs(x)))
 const mounts=turret?[['neutron',-.42],['neutron',.42]]:guns.map(([gun,x])=>[gun,x/spread*(a.length??6)*.36])
 const target=b.hostile?r.ships.indexOf(b):b.reactor?'carrier':b.kind==='freighter'?'freighter':b.kind==='tender'?'tender':'pilot'+b.i
 r.effects.push({born:tick,from:turret?.from??point(a),to,enemy:!!a.hostile,torpedo,life:duration,duration,target,
  damage,h:turret?bearing(a,b):a.h,mounts})
 if(big)r.effects.at(-1).center=lead
 if(turret)r.effects.at(-1).turret=turret.mount
 if(torpedo&&b.capital&&a.type===4)r.effects.at(-1).bomber=a.i
 if(b.hostile&&b.run&&a.kind==='fighter')r.effects.at(-1).fromFighter=true
}

function destruction(b,tick,blast){
 return {born:tick,to:point(b),blast,life:96,duration:96,name:b.name,h:b.h,
  length:b.length??120,bank:b.bank??0,pitch:b.pitch??0}
}

// Selected TurretStyle hardpoints measured on Concordia, in deck coordinates.
const batteries=[
 [-.7,17.4,18.4],[-25.4,-8.6,-202.5],[24.5,-8.6,-203.3],
 [-45.4,-.4,-114.2],[45.9,-.4,-115],[-42.4,2,8.3],[42.5,2,8.2],
 [-65.9,-2.4,139.5],[65.9,-2.4,136.9],[-31.9,30.8,169.5],[32.4,30.8,168.7],
 [-45.3,-23.3,131.1],[45.7,-23.3,130.3]
]
const track=(e,ahead)=>e.from.map((v,i)=>v+(e.to[i]-v)*(1-(e.life-ahead)/e.duration))
const separation=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])

// Approximate battery locations sampled from the packed hull surfaces,
// in fractions of hull length. Mirror the outboard stations to port.
const kilrathiBatteries={
 dorkathi:[[.145,.106,-.379],[.178,.108,.5],[.391,.019,-.284],[0,-.203,-.468],[0,.235,.086]],
 kamekh:[[0,-.031,-.5],[.16,.104,.399],[.53,-.007,.169],[.295,.23,.165],[.381,-.23,.169]],
 ralatha:[[0,.034,-.499],[.192,.189,.422],[.337,.032,.104],[.198,.2,.181],[0,-.2,.181]],
 fralthra:[[0,-.011,-.491],[0,.003,.498],[.237,.127,.172],[0,.275,.104],[0,-.275,.172]]
}
function pointDefense(s,r){
 const t=s.sectorTick
 const incoming=r.effects.filter(e=>(e.grikath!=null||e.bomber!=null)&&!e.engaged&&e.life<=e.duration*.6)
  .sort((a,b)=>a.life-b.life)
 for(const e of incoming){
  const enemy=e.bomber!=null
  const ship=enemy?r.ships[e.target]:s
  const battery=enemy?ship:r
  if(!ship||ship.gone||ship.destroyed||battery.flakCool>t)continue
  if(enemy?!ship.capital:s.reactor.weapons<8)continue
  const c=Math.cos(ship.h*rad),b=Math.sin(ship.h*rad),now=track(e,0)
  const scale=enemy?ship.length:1
  const layout=enemy?kilrathiBatteries[ship.type]:batteries
  const mounts=[]
  for(const [x,y,z] of layout){
   const mount=u=>[ship.x+scale*(c*u-b*z),ship.y+scale*y,ship.z+scale*(b*u+c*z)]
   mounts.push(mount(x))
   if(enemy&&x)mounts.push(mount(-x))
  }
  const from=mounts.reduce((p,q)=>separation(p,now)<separation(q,now)?p:q)
  // Find the first reachable point on the moving torpedo's flight path.
  let duration=1
  while(duration<e.life&&separation(from,track(e,duration))>duration*12)duration++
  if(duration>=e.life)continue
  const to=track(e,duration)
  const h=Math.atan2(to[0]-from[0],from[2]-to[2])
  // Deterministic tracking error increases with range. Each salvo is
  // resolved against the actual torpedo position when the flak arrives.
  const source=e.bomber??e.grikath
  const roll=(Math.imul(e.born+source*379,2654435761)>>>0)/4294967296
  const spread=.85+duration*(enemy?.25:.24)
  const error=(2*roll-1)*spread
  to[0]+=Math.cos(h)*error
  to[2]+=Math.sin(h)*error
  // The smaller Kilrathi batteries also have elevation scatter.
  if(enemy){
   const elevation=(Math.imul(e.born+source*641,2246822507)>>>0)/4294967296
   to[1]+=(2*elevation-1)*spread
  }
  r.effects.push({born:t,from,to,h:h/rad,life:duration,duration,mounts:[['flak',-.8],['flak',.8]],
   defense:true,launch:e.born,source,enemy,defender:enemy?e.target:null})
  e.engaged=true
  if(!enemy)s.reactor.weapons-=8
  battery.flakCool=t+54
 }
}

// Resolve the burst before advancing any projectiles so array order cannot
// let an intercepted torpedo damage its target. Save only scalar references.
function resolveDefense(r,emit,id){
 for(const shot of r.effects){
  if(!shot.defense||shot.life!==1)continue
  const torp=r.effects.find(e=>e.born===shot.launch&&(shot.enemy?
   e.bomber===shot.source&&e.target===shot.defender:e.grikath===shot.source))
  if(!torp||torp.life<=1)continue
  const p=track(torp,1)
  if(separation(p,shot.to)>4)continue
  shot.hit=true
  torp.stopped=true
  if(shot.enemy)emit('strikeIntercepted',id,r.ships[shot.defender].name)
  else emit('torpedoStopped',id)
 }
}

// Ballistic volleys keep their lead solution. A hard turn during flight
// can carry the target clear. Damage and the flash occur on arrival.
function resolveShots(group,s,craft,emit,route){
 resolveDefense(group,emit,s.id)
 const flying=group.effects
 group.effects=[]
 let convoy
 for(const e of flying){
  if(e.stopped){
   group.effects.push({born:s.sectorTick,to:track(e,1),from:e.from,stoppedBlast:true,life:48,defender:e.bomber!=null?e.target:null,source:e.bomber??e.grikath,launch:e.born})
   continue
  }
  if(--e.life>0){group.effects.push(e);continue}
  if(e.stray)continue
  if(e.defense){
   if(!e.hit)group.effects.push({born:s.sectorTick,to:e.to,spark:true,life:8})
   continue
  }
  if(!e.mounts||group.done)continue
  const key=e.target
  let b,hull
  if(typeof key==='number')b=group.ships[key]
  else if(key==='carrier')b=s
  else if(key.startsWith('pilot')){
   b=craft[Number(key.slice(5))]
   if(b.mode!=='patrol'||!b.battle||b.battle.disabled)continue
  }else{
   convoy??=traffic(s)
   const j=key==='freighter'?0:1
   b=convoy[j+1]
   hull=s.fleet.ports[s.system].hulls[j]
  }
  if(b.gone||b.destroyed)continue
  const aim=e.center??e.to
  const miss=Math.hypot(b.x-aim[0],b.y-aim[1],b.z-aim[2])
  if(miss>(hull||b.reactor||b.capital?85:5.5+(b.length??(b.type===4?13:6))*.3)){
   // A miss flies on past the target.
   if(!e.torpedo){
    const k=220/Math.max(1,separation(e.from,e.to))
    group.effects.push({...e,stray:true,from:e.to,to:e.to.map((v,j)=>v+(v-e.from[j])*k),life:18,duration:18})
   }
   continue
  }
  if(b.run&&!b.run.breaking&&(b.hostile?e.fromFighter:e.enemy))b.run.lock=0
  if(b.hostile&&b.pursuit!=null&&e.cover)b.evadeUntil=s.sectorTick+90
  if(e.screenFire!=null)(group.counterfire??={})[b.i]={enemy:e.screenFire,until:s.sectorTick+90}
  const pool=hull??b.battle??b
  group.effects.push(e.torpedo&&b.capital?{born:s.sectorTick,to:e.to,impact:true,life:42,from:e.from,launch:e.born}:
   {born:s.sectorTick,to:e.center?e.to:point(b),spark:true,life:8})
  // Whoever gets hit breaks hard, unless holding a bomb run or a pursuit.
  if(b.hostile&&!b.capital&&!b.run&&b.pursuit==null&&!(b.jink>s.sectorTick-70)){
   b.jink=s.sectorTick+50
   b.jinkSide=dice(s.sectorTick,b.slot??1)<.5?-105:105
  }else if(b.battle&&b.type!==4&&!(b.battle.jink>s.sectorTick-150)){
   b.battle.jink=s.sectorTick+45
   b.battle.jinkSide=dice(s.sectorTick,b.i)<.5?-1:1
  }
  if(b.reactor){
   if(b.reactor.shields<e.damage)b.heat=Math.max(b.heat,98)
   b.reactor.shields=Math.max(0,b.reactor.shields-e.damage)
   if(e.grikath!=null){
    group.effects.push({born:s.sectorTick,to:e.to,impact:true,life:42,from:e.from,launch:e.born})
    emit('torpedoImpact',s.id,Math.round(b.reactor.shields))
   }
   continue
  }
  const absorbed=e.torpedo?0:Math.min(e.damage,pool.shield)
  pool.shield-=absorbed
  pool.armor=Math.max(0,pool.armor-e.damage+absorbed)
  if(hull&&pool.armor&&!hull.warned){hull.warned=true;emit('transportHit',s.id,b.name)}
  if(pool.armor)continue
  if(b.hostile){
   b.destroyed=b.gone=true
   group.effects.push(destruction(b,s.sectorTick,b.capital?Math.max(70,b.length*.6):Math.max(16,b.length*2)))
   group.kills++
   if(route)route.kills=(route.kills??0)+1
  }else if(hull){
   group.done=true
   for(const a of group.ships)a.gone=true
   group.effects.push(destruction(b,s.sectorTick,72))
   s.fleet.ports[s.system].lost=b.name
   if(route)route.loss=b.name
   emit('transportLost',s.id,b.name)
  }else{
   pool.disabled=true
   b.frame.condition=Math.max(0,b.frame.condition-25)
   emit('combatDamage',b.id)
  }
 }
}

const ready=a=>a.mode==='patrol'&&a.u>1.6&&!a.fault&&!a.battle?.disabled
export function spawnKilrathi(s,tick,craft){
 const r=s.raid
 if(s.jump||s.skirmish||r?.spawnTick!=null||r?.effects.length||
    r?.ships.some(a=>!a.gone&&range(a,s)<1500))return false
 const route=s.routes?.find(r=>!r.reason&&!r.station&&r.task!=='identify'&&r.phase!=='launch'&&
  (r.task!=='supply'||r.leg===1&&convoyStage(s)?.stage==='transit'))
 if(route){
  const flight=pair(craft,route.team)
  if(flight.every(ready)){
   const group=s.skirmish=shortcutGroup(s,tick,flight[0])
   const escort=route.task==='supply'
   if(escort){
    delete s.fleet.ports[s.system].attack
    route.engaged=route.leg
   }
   for(const a of group.ships){
    a.local=true
    a.name+=' / '+(escort?'Convoy':'Nav '+(route.leg+1))
   }
   deploy(group,escort?traffic(s).slice(1,3):flight,tick,route,flight)
   route.fighting=true
   return true
  }
 }
 const wing=craft.filter(a=>ready(a)&&a.mission==='patrol'&&!routeFor(s,a)&&!craft[a.i^1]?.fault)
 const origin=wing.length?wing[(s.spawnIndex??0)%wing.length]:s
 // Park a distant scheduled raid until the shortcut encounter clears.
 if(r)s.raids.records[s.system]=r
 const group=s.raid=withBomberCover(s,shortcutGroup(s,tick,origin))
 group.warned=true
 if(origin!==s){
  group.pilot=origin.i
  group.contactTick=tick
  for(const a of group.ships)a.local=true
 }
 return true
}

// Keep a section on the capital ship's flanks while the rest attack.
// Grikaths retain their anti-ship mission. Surviving fighters can reinforce
// the screen when the bombers approach.
function capitalScreen(s,craft,group,age){
 const capital=group.ships.find(a=>a.capital&&!a.gone)
 const fighters=group.ships.filter(a=>!a.capital&&a.type!=='grikath'&&!a.screenSide&&!a.gone)
 const handled=new Set()
 const previous=group.duel
 delete group.duel
 for(const a of fighters)delete a.pursuit
 if(!capital||!fighters.length)return handled
 const t=s.sectorTick
 const bombers=craft.filter(a=>a.type===4&&ready(a)&&a.mission==='patrol'&&
  (a.battle?.torps??4)>0&&range(a,capital)<1650)
 const guards=bombers.length?fighters:fighters.slice(-2)
 for(const [j,a] of guards.entries()){
  const i=group.ships.indexOf(a),side=j%2?1:-1
  const bomber=bombers.length?bombers[j%bombers.length]:null
  handled.add(a)
  if(!bomber||a.evadeUntil>t){
   const h=capital.h*rad
   const x=side*(330+60*Math.sin(t/120+j)),z=260+100*Math.cos(t/120+j)
   const station={x:capital.x+x*Math.cos(h)-z*Math.sin(h),
    y:capital.y+240,z:capital.z+x*Math.sin(h)+z*Math.cos(h)}
   steer(a,station,t,i,false,age,true)
   continue
  }
  arm(bomber)
  a.pursuit=bomber.i
  if(!group.duel)group.duel={enemy:i,bomber:bomber.i,since:previous?.since??t}
  const lead=Math.min(.85,range(a,bomber)/500)
  const aim={x:bomber.x+lead*bomber.vx,y:bomber.y+lead*bomber.vy,z:bomber.z+lead*bomber.vz}
  steer(a,aim,t,i,false,age)
  defendBomber(group,bomber,a,t)
  if(t>=a.cool&&range(a,bomber)<450&&sighted(a,bomber))burst(group,a,bomber,t,guns.foe.damage,a,guns.foe.pause)
 }
 return handled
}

// Fly ahead of the bomber pair and engage the fighters actually chasing
// them. If a burst hits, the interceptor turns to defend itself briefly.
function coverGrikaths(s,r,live,pursuers,age,withdraw){
 const t=s.sectorTick,previous=r.screenFight
 delete r.screenFight
 const bombers=live.filter(a=>a.type==='grikath'&&a.run?.torps!==0)
 const assigned=new Set()
 for(const a of live){
  if(!a.screenSide)continue
  const i=r.ships.indexOf(a)
  if(withdraw||!bombers.length){
   steer(a,s,t,i,true,age,true)
   continue
  }
  const lead=bombers[a.screenSide<0?0:bombers.length-1]
  const threats=pursuers.filter(p=>range(p.pilot,p.bomber)<1100&&range(a,p.pilot)<1400)
  const threat=threats.find(p=>p.bomber===lead&&!assigned.has(p.pilot))??
   threats.find(p=>!assigned.has(p.pilot))??threats[0]
  if(!threat){
   const h=lead.h*rad,side=a.screenSide*110
   const station={x:lead.x+side*Math.cos(h)+150*Math.sin(h),y:lead.y+40,
    z:lead.z+side*Math.sin(h)-150*Math.cos(h)}
   steer(a,station,t,i,false,age,true)
   continue
  }
  const {pilot,bomber}=threat
  assigned.add(pilot)
  if(!r.screenFight)r.screenFight={escort:i,pilot:pilot.i,bomber:r.ships.indexOf(bomber),since:previous?.since??t}
  const look=Math.min(.8,range(a,pilot)/500)
  steer(a,{x:pilot.x+look*pilot.vx,y:pilot.y+look*pilot.vy,z:pilot.z+look*pilot.vz},t,i,false,age)
  defendBomber(r,pilot,a,t)
  if(t<a.cool||range(a,pilot)>470||!sighted(a,pilot))continue
  burst(r,a,pilot,t,guns.foe.damage,a,guns.foe.pause)
  r.effects.at(-1).screenFire=i
 }
}

export function combat(s,craft,emit){
 lookAround(s,craft)
 const t=s.sectorTick,seconds=t/60-arrives,n=Math.floor(seconds/cycle)
 for(const a of craft){
  delete a.intercept
  if(a.mode==='bay')delete a.battle
  else if(a.mode==='patrol'&&a.battle&&!a.battle.disabled){
   const max=specs[types[a.type]].shield
   a.battle.shield=Math.min(max,a.battle.shield+max/2100)
  }
 }
 if(s.raid?.spawnTick!=null){
  const r=s.raid
  if(!r.effects.length&&(withdrawing(r,raidAge(s,r)-8)||r.kills===r.ships.length))delete s.raid
 }
 if(s.raid?.spawnTick==null){
  if(seconds<0||seconds-n*cycle>=stays){delete s.raid;return}
  // Keep the outcome when jumping away and back during this cycle.
  if(s.raid?.system!==s.system||s.raid.n!==n){
   if(s.raids?.n!==n)s.raids={n,records:{}}
   s.raid=s.raids.records[s.system]??spawnRaid(s,n)
   delete s.raids.records[s.system]
  }
 }
 const r=s.raid,age=raidAge(s,r)
 if(s.jump?.phase==='jump')return
 const kills=r.kills
 resolveShots(r,s,craft,emit)
 pointDefense(s,r)
 if(r.kills!==kills)emit('combatKill',s.id,r.ships.length-r.kills)
 const wing=craft.filter(a=>!s.strike?.members.includes(a.i)&&a.mode==='patrol'&&a.mission==='patrol'&&!a.fault&&!craft[a.i^1]?.fault&&a.u>1.6&&!routeFor(s,a))
 const live=r.ships.filter(a=>!a.destroyed)
 if(!live.length)return
 if(!r.warned&&age<25){
  r.warned=true
  emit('raidWarning',s.id)
 }
 const withdraw=withdrawing(r,age)
 const defenders=r.strike?[...wing,...s.strike.members.map(i=>craft[i]).filter(ready)]:wing
 const available=defenders.filter(f=>!f.battle?.disabled)
 const guards=!withdraw&&capitalScreen(s,craft,r,age)
 for(const [i,a] of r.ships.entries()){
  if(a.destroyed||a.screenSide||guards&&guards.has(a))continue
  const defender=nearest(a,available)
  const bomber=a.type==='grikath'
  const b=!a.capital&&!bomber&&defender&&range(a,defender)<1050?defender:s
  if(bomber&&!withdraw&&!jumpPose(a,age).gone)bomberPass(r,a,s,i,age,emit)
  else steer(a,b,t,i,withdraw,age)
  if(jumpPose(a,age).gone||withdraw)continue
  const d=range(a,b)
  if(!r.contact&&Math.hypot(a.x-s.x,a.z-s.z)<=detection(s)){
   r.contact=true;r.contactTick=t
   emit('hostiles',s.id,live.length)
  }
  if(b!==s)defendBomber(r,b,a,t)
  if(bomber||a.cool>t||d>(a.capital?740:450)||(!a.capital&&!sighted(a,b,b===s?32:16)))continue
  if(b===s)burst(r,a,s,t,a.capital?3:1.2,a,a.capital?150:guns.foe.pause)
  else if(b.battle)burst(r,a,b,t,guns.foe.damage,a,guns.foe.pause)
 }
 const pursuers=[]
 const crowded=wing.length>live.filter(b=>!b.capital).length
 for(const a of wing){
  const state=arm(a)
  if(state.disabled||withdraw)continue
  const targets=live.filter(b=>!jumpPose(b,age).gone&&(!protectedHull(b)||state.torps))
  const inbound=targets.filter(b=>b.run&&!b.run.breaking&&range(b,s)<1450)
  const response=r.counterfire?.[a.i]
  const attacker=response?.until>t?r.ships[response.enemy]:null
  const b=attacker&&!attacker.gone?attacker:nearest(s,inbound)??nearest(a,targets.filter(b=>!b.capital))??nearest(a,targets)
  if(!b||r.pilot==null&&range(b,s)>1450||range(a,b)>1600)continue
  const d=range(a,b),lead=Math.min(.9,d/480)
  defendBomber(r,b,a,t)
  if(b.run&&b.run.torps)pursuers.push({pilot:a,bomber:b})
  if(b.run&&r.interceptor?.tick!==t)r.interceptor={pilot:a.i,enemy:r.ships.indexOf(b),tick:t}
  a.intercept=weave(a,t,point(b).map((v,i)=>v-point(a)[i]+lead*([b.vx,b.vy,b.vz][i]-[s.vx,0,s.vz][i])))
  // With numbers to spare the leader makes the attack, and the wingman flies
  // cover off the leader's quarter, shooting at whatever crosses the nose.
  const leader=craft[a.i^1]
  if(crowded&&a.i%2&&a.type!==4&&!inbound.length&&leader.intercept&&range(a,leader)<900){
   const h=leader.h*rad,x=leader.x-70*Math.sin(h)+48*Math.cos(h),z=leader.z+70*Math.cos(h)+48*Math.sin(h)
   a.intercept=weave(a,t,[leader.vx-s.vx+(x-a.x)*.9,leader.vy+(leader.y+16-a.y)*.9,leader.vz-s.vz+(z-a.z)*.9])
  }
  if(state.cool>t||d>480||!sighted(a,b,22))continue
  const torp=b.capital&&state.torps>0
  if(torp){
   state.torps--
   hit(r,a,b,t,450,true)
   state.cool=t+240
  }else burst(r,a,b,t,guns.friend.damage,state,guns.friend.pause)
 }
 if(r.screenFight||live.some(a=>a.screenSide))coverGrikaths(s,r,live,pursuers,age,withdraw)
 const target=nearest(s,live.filter(a=>!jumpPose(a,age).gone&&!protectedHull(a)))
 if(target&&range(s,target)<620&&s.reactor.weapons>=45&&!(r.cool>t)){
  s.reactor.weapons-=8
  hit(r,s,target,t,24)
  r.cool=t+54
 }

}
function arm(a){
 const spec=specs[types[a.type]]
 return a.battle??={shield:spec.shield,armor:spec.armor,cool:0,torps:a.type===4?4:a.type===1?2:0}
}

function deploy(group,targets,t,route,flight){
 group.start=t
 group.route=route.start
 group.escort=route.task==='supply'
 group.ships.forEach((a,i)=>{
  const b=targets[i%2],angle=(flight[i%2].h+(i%2?-1:1)*(group.escort?30+i*16:48+i*7))*rad
  const reach=a.capital?850:group.escort?620:450
  a.x=b.x+reach*Math.sin(angle)
  a.z=b.z-reach*Math.cos(angle)
  a.y=b.y+45+i*18
  if(group.escort)a.victim=i%2
  keepOut(a,around.hulls,a.capital?berthOf(a):20,1e4)
  a.h=(angle/rad+180)%360
 })
}

const runaway=600
// Cover each transport with a local intercept on its flank.
export function missionCombat(s,craft,emit){
 lookAround(s,craft)
 const t=s.sectorTick
 const port=s.fleet?.ports[s.system]
 const convoy=port?.attack!=null?s.routes?.find(r=>r.start===port.attack&&r.task==='supply'):null
 const r=convoy??s.routes?.find(r=>!r.reason&&!r.station&&r.task!=='identify')
 const flight=r?pair(craft,r.team):[]
 const escort=r?.task==='supply'
 let group=s.skirmish
 if(group){
  resolveShots(group,s,craft,emit,r?.start===group.route?r:null)
  if(!group.done&&group.system===s.system)pointDefense(s,group)
  if(group.system!==s.system||group.done&&!group.effects.length){
   delete s.skirmish
   group=null
  }else if(group.done)return
  else if(group.leaving!=null){
   // Beaten survivors run for it before they drop off the scopes.
   const gone=t-group.leaving>=runaway
   for(const [i,a] of group.ships.entries())if(!a.destroyed){
    steer(a,nearest(a,flight.length?flight:[s]),t,i,true,60,true)
    if(gone)a.gone=true
   }
   group.done=gone
   return
  }
 }
 if(!group){
  if(!r||r.phase==='launch'||r.engaged===r.leg||!convoy&&!flight.every(a=>a.mode==='patrol'))return
  if(escort){
   if(r.leg!==1||convoyStage(s).age<9)return
   delete port.attack
   port.hulls??=transportHulls()
  }else{
   const [x,z]=systemOf(s).nav[r.leg]
   if(Math.hypot(flight[0].x-x,flight[0].z-z)>620)return
  }
  r.engaged=r.leg
  group=missionGroup(s,r)
  if(!group)return
  s.skirmish=group
  deploy(group,escort?traffic(s).slice(1,3):flight,t,r,flight)
  r.fighting=!r.reason
  emit(escort?'convoyAttack':'navAmbush',flight[0].id,escort?group.ships.length:r.leg)
 }
 const active=r?.start===group.route&&r.fighting
 if(!active&&!group.escort){delete s.skirmish;return}
 const defenders=active?flight.filter(a=>a.mode==='patrol'&&!a.fault&&!arm(a).disabled):[]
 const targets=group.escort?traffic(s).slice(1,3):defenders
 const age=(t-group.start)/60
 if(!targets.length||group.escort&&convoyStage(s).stage!=='transit'){
  group.done=true
  for(const a of group.ships)a.gone=true
  if(active)r.fighting=false
  return
 }
 const guards=capitalScreen(s,craft,group,age+24)
 for(const [i,a] of group.ships.entries()){
  if(a.destroyed||guards.has(a))continue
  const b=targets[i%targets.length]
  steer(a,b,t,i,false,age+24)
  if(!group.escort)defendBomber(group,b,a,t)
  if(a.cool>t||range(a,b)>(a.capital?740:group.escort?330:420)||!a.capital&&!sighted(a,b))continue
  // With no fighters to worry about they press home every run.
  if(group.escort)burst(group,a,b,t,a.capital?4:defenders.length?6:15,a,guns.foe.pause)
  else if(!b.battle.disabled)burst(group,a,b,t,guns.foe.damage,a,guns.foe.pause)
 }
 for(const a of defenders){
  const home=group.escort?targets[a.i%2]:a
  const available=group.ships.filter(e=>!e.destroyed&&(!protectedHull(e)||a.battle.torps))
  const targetsInRange=available.filter(e=>range(a,e)<=540)
  const threat=group.escort&&nearest(home,targetsInRange.filter(e=>e.victim===a.i%2))
  const b=threat||nearest(home,targetsInRange)||nearest(home,available)
  if(!b||a.battle.disabled)continue
  const d=range(a,b)
  const lead=Math.min(.65,d/460)
  const chase=[b.x-a.x+lead*(b.vx-s.vx),b.y-a.y+lead*b.vy,b.z-a.z+lead*(b.vz-s.vz)]
  // Turn out to intercept, then break back towards the escorted hull
  // before the pursuit can draw the flight away from the convoy.
  if(group.escort){
   if(range(a,home)>310)continue
   const k=Math.min(1,63/Math.max(1,Math.hypot(...chase)))
   a.intercept=chase.map((v,i)=>v*k+[home.vx-s.vx,0,home.vz-s.vz][i])
  }else a.intercept=weave(a,t,chase)
  defendBomber(group,b,a,t)
  const torp=b.capital&&a.battle.torps>0
  if(t<a.battle.cool||d>(torp?480:420)||!sighted(a,b,22))continue
  if(torp){
   a.battle.torps--
   hit(group,a,b,t,450,true)
   a.battle.cool=t+240
  }else burst(group,a,b,t,guns.friend.damage*(group.escort?1.5:1.35),a.battle,guns.friend.pause)
 }
 if(group.kills===group.ships.length||!group.strike&&age>=(group.escort?60:50)){
  if(group.kills===group.ships.length)group.done=true
  else group.leaving=t
  if(active){
   r.fighting=false
   r.withdrawn=(r.withdrawn??0)+group.ships.length-group.kills
   emit('missionClear',flight[0].id,r.kills??0)
  }
 }
}
// A torpedo takes a while to run in, so nobody may be sitting in its lane.
function clearLane(a,b,others){
 const d=range(a,b),x=(b.x-a.x)/d,y=(b.y-a.y)/d,z=(b.z-a.z)/d
 return !others.some(f=>{
  if(f===a||f===b||f.gone||f.hostile===undefined&&f.mode!=='patrol')return false
  const u=(f.x-a.x)*x+(f.y-a.y)*y+(f.z-a.z)*z
  return u>0&&u<d&&Math.hypot(f.x-a.x-u*x,f.y-a.y-u*y,f.z-a.z-u*z)<22
 })
}
// Line up outside the hull, hold a steady nose-on lock, then break away
// before turning back for a fresh pass. Guidance ends at weapon release.
export function flyStrike(s,craft,group,emit){
 const t=s.sectorTick
 const live=group.ships.filter(a=>!a.gone)
 const target=live.find(a=>a.capital)
 if(!target)return
 const members=s.strike.members.map(i=>craft[i]).filter(a=>ready(a)&&a.mission==='patrol')
 const bombers=members.filter(a=>a.type===4)
 const cover=members.filter(a=>a.type!==4)
 const attackers=live.filter(a=>a.pursuit!=null)
 const assigned=new Set()
 for(const a of members){
  const state=arm(a)
  const bomber=a.type===4
  const lead=!bomber&&bombers.length?bombers[cover.indexOf(a)%bombers.length]:null
  if(!bomber&&!lead)continue
  const free=attackers.filter(f=>!assigned.has(f))
  const threat=!bomber&&(nearest(lead,free.filter(f=>f.pursuit===lead.i))??
   nearest(lead,free)??nearest(lead,attackers)??nearest(lead,live.filter(f=>!f.capital&&range(f,lead)<600)))
  const b=bomber?target:threat??lead
  const d=range(a,b)
  const side=a.i%2?1:-1
  const approach=(x,y,z,speed)=>{
   const scale=speed/Math.max(1,Math.hypot(x,y,z))
   a.intercept=[x*scale-s.vx,y*scale,z*scale-s.vz]
  }
  if(!bomber){
   const follow=b===lead
   if(threat){
    defendBomber(group,b,a,t)
    assigned.add(b)
    if(group.duel&&group.ships[group.duel.enemy]===b)group.duel.escort=a.i
   }
   const ahead=follow?0:Math.min(.8,d/450)
   approach(b.x-a.x+(follow?side*85:ahead*b.vx),b.y-a.y+(follow?30:ahead*b.vy),
    b.z-a.z+ahead*b.vz,follow&&d<160?70:130)
   if(b===threat&&state.cool<=t&&d<470&&sighted(a,b,22)){
    burst(group,a,b,t,guns.friend.damage,state,guns.friend.pause)
    if(b.pursuit!=null)group.effects.at(-1).cover=true
   }
   continue
  }
  const index=group.ships.indexOf(b)
  if(a.run?.target!==index)a.run={target:index,lock:0}
  const run=a.run
  if(run.breaking&&d>740)run.breaking=false
  if(d<260)run.breaking=true
  if(run.breaking||!state.torps){
   run.lock=0
   approach(a.x-b.x+side*220,a.y-b.y+120,a.z-b.z,126)
   continue
  }
  const leadTime=Math.min(3,d/torpedoSpeed)
  approach(b.x-a.x+b.vx*leadTime,b.y-a.y,b.z-a.z+b.vz*leadTime,d>820?126:64)
  const aligned=Math.abs(turn(a,b))<16&&Math.abs(a.y-b.y)<d*.3
  run.lock=d<950&&aligned?run.lock+1:0
  if(run.lock>=90&&d<=540&&t>=state.cool&&clearLane(a,b,[...craft,...group.ships])){
   hit(group,a,b,t,450,true)
   state.torps--
   state.cool=t+240
   run.breaking=true
   run.lock=0
   emit('torpedoAway',a.id,b.name)
  }
 }
}
