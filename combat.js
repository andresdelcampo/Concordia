import {arrives,cycle,stays,withdrawing,raidAge,spawnRaid,withBomberCover,shortcutGroup,jumpPose,missionGroup} from './warband.js'
import {specs} from './wc2-data.js'
import {screenGroup} from './campaign.js'
import {traffic,convoyStage,transportHulls,waypoints} from './traffic.js'
import {systemOf} from './systems.js'
import {pair} from './patrol.js'
import {routeFor} from './missions.js'
import {detection} from './reactor.js'
import {think,tracking,situation,agility,topSpeed,keepStation,nose,dice,boltSpeed} from './dogfight.js'
import {hulls,clearCourse,keepOut,berthOf,sidestep,platingPoint,bigHull,within} from './avoid.js'
import {guide,closest,fuse,consider,counter} from './missiles.js'
import {atStick,wingTarget} from './stick.js'
import {temperOf,skillOf,clawsOf} from './temper.js'
import {honour} from './flypast.js'
import {strikeHome} from './cannon.js'

const rad=Math.PI/180,clamp=(v,m)=>Math.max(-m,Math.min(m,v))
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const bearing=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)/rad
const turn=(a,b)=>(bearing(a,b)-a.h+540)%360-180
const types=['rapier','sabre','ferret',null,'broadsword','epee']
const nearest=(a,list)=>list.reduce((best,b)=>!best||range(a,b)<range(a,best)?b:best,null)
const point=a=>[a.x,a.y,a.z]
const protectedHull=b=>b.type==='ralatha'||b.type==='fralthra'||b.base

// Still in the fight: a ship that has taken its last hit is out of it, even
// while it burns.
import {fit} from './ptc.js'
export {fit}

// What everyone has to fly around this tick. Rebuilt before each use, never
// saved. See avoid.js.
let around={hulls:[],fighters:[]}
export function lookAround(s,craft){
 const pilots=craft.filter(a=>a.mode==='patrol'||a.mode==='return')
 around={hulls:hulls(s),fighters:[s.skirmish,s.raid].flatMap(g=>g?.system===s.system?
  g.ships.filter(a=>!a.capital&&!a.gone&&!a.destroyed):[]).concat(pilots)}
 return around
}

// Turn, climb and change speed at the rates of this airframe. Fighters always
// fly the way they point.
function move(a,wish,speed,{bank=62,spin=0,track=0}={}){
 const spec=specs[a.type],full=topSpeed(spec)
 const was=a.pace??spec.speed*2
 a.pace=was+clamp(speed-was,speed>full?2.6:1.7)
 const push=sidestep(a,around.fighters)
 const [x,y,z]=clearCourse(a,wish.map((v,k)=>v*a.pace+push[k]),around.hulls)
 const limit=agility(spec,a.pace,a.ace?.skill)
 const error=(Math.atan2(x,-z)/rad-a.h+900)%360-180
 const yaw=clamp(track+error*4,limit),turning=a.yaw??0
 // Roll in and out of turns instead of snapping between them.
 a.yaw=turning+clamp(yaw-turning,limit*.09)
 a.h=(a.h+a.yaw/60+360)%360
 a.bank=(-a.yaw/limit*bank||0)+spin
 const level=Math.max(8,Math.hypot(x,z))
 const climb=clamp(Math.atan2(y,level)/rad,58),pitch=a.pitch??0
 a.pitch=pitch+clamp(clamp((climb-pitch)*3,limit)/60,1.6)
 const flat=a.pace*Math.cos(a.pitch*rad)
 a.vx=flat*Math.sin(a.h*rad);a.vz=-flat*Math.cos(a.h*rad)||0
 a.vy=a.pace*Math.sin(a.pitch*rad)
 a.x+=a.vx/60;a.y+=a.vy/60;a.z+=a.vz/60
 keepOut(a,around.hulls,3+a.length*.4)
}

function steer(a,b,t,i,withdraw,age,station=false){
 if(a.base)return
 a.slot=i
 const spec=specs[a.type]
 if(!a.capital){
  const v=[b.x-a.x,b.y+30*(i%3-1)-a.y,b.z-a.z],d=Math.hypot(...v)
  if(withdraw)v.forEach((k,j)=>v[j]=-k*(j===1?.3:1))
  const off=Math.abs(turn(a,b))
  // Ease off to swing the nose round, open up again once lined up.
  const pace=withdraw?2.8:station?2.6:a.run?(a.run.breaking?2.9:2.2):off>50&&d<400?1.2:off>28?1.7:d>330?3.2:2.5
  if(a.run?.breaking){
   const h=(a.h+turn(a,b)+(i%2?155:-155))*rad
   v[0]=Math.sin(h)*d;v[2]=-Math.cos(h)*d
  }
  return move(a,v.map(k=>k/Math.max(1,d)),spec.speed*pace,{track:withdraw||station||a.run?0:tracking(a,b)})
 }
 const limit=6
 let heading=(a.h+turn(a,b)+(withdraw?180:0))*rad
 let speed=spec.speed*1.1
 const d=Math.hypot(a.x-b.x,a.z-b.z)
 if(!withdraw&&d<standoff+400){
  // Close to gun range, then come about onto the target's course and trade
  // broadsides. Capital ships used to press on until they sat on top of it.
  const k=clamp((standoff-d)*.07,16)/Math.max(1,d)
  const x=b.vx+(a.x-b.x)*k,z=b.vz+(a.z-b.z)*k
  if(Math.hypot(x,z)>3)heading=Math.atan2(x,-z)
  speed=Math.max(8,Math.min(spec.speed*1.45,Math.hypot(x,z)))
  a.pace=speed=(a.pace??spec.speed*1.1)+clamp(speed-(a.pace??spec.speed*1.1),.04)
 }
 const wish=clearCourse(a,[speed*Math.sin(heading),0,-speed*Math.cos(heading)],around.hulls,90+a.length*.5,14)
 const error=(Math.atan2(wish[0],-wish[2])/rad-a.h+900)%360-180
 const yaw=clamp(error*2,limit),was=a.yaw??0
 a.yaw=was+clamp(yaw-was,limit*.02)
 a.h=(a.h+a.yaw/60+360)%360
 a.bank=-a.yaw/limit*2||0
 a.vx=speed*Math.sin(a.h*rad);a.vz=-speed*Math.cos(a.h*rad)||0
 a.vy+=clamp(clamp(wish[1],speed*.25)-a.vy,.06)
 a.pitch=0
 a.x+=a.vx/60;a.y+=a.vy/60;a.z+=a.vz/60
 keepOut(a,around.hulls,berthOf(a))
}

// A Kilrathi pilot in a dogfight, or making strafing runs on a big ship.
function fight(a,b,t,i,group){
 a.slot=i
 const spec=specs[a.type]
 const dodging=counter(group,a,t,a.type,a,i)
 if(bigHull(b)||b.reactor){
  // Dive in, shoot, pull off over the hull and come round again.
  const d=range(a,b),in_=b.reactor?300:190
  if(a.off?d>620:d<in_)a.off=!a.off
  const side=i%2?1:-1,v=[b.x-a.x,b.y+(a.off?150:20)-a.y,b.z-a.z]
  if(a.off){
   const h=(a.h+turn(a,b)+side*150)*rad
   v[0]=Math.sin(h)*d;v[2]=-Math.cos(h)*d;v[1]=d*.25
  }
  const n=Math.max(1,Math.hypot(...v)),lined=Math.abs(turn(a,b))<30
  return move(a,v.map(k=>k/n),spec.speed*(a.off?3:lined?2.3:1.4))
 }
 const f=a.mind??={}
 const {want,speed,track}=think(f,a,b,t,i,a.type,{hostile:true,hurt:a.jink>t||dodging,temper:clawsOf(a),skill:a.ace?.skill??0,
  health:health(a)})
 move(a,want,speed*(1+.08*(a.ace?.skill??0)),{spin:f.spin,track})
}

// A wing comes in as one formation, as in WC2, and bursts apart when it gets
// close or takes fire. Returns true for the ships it has flown.
function arrive(group,fighters,targets,t,pace=1.75){
 const wing=fighters.filter(fit)
 const flown=new Set()
 if(!wing.length||!targets.length)return flown
 if(group.split==null){
  const near=wing.some(a=>a.jink!=null||targets.some(b=>range(a,b)<(b.reactor||bigHull(b)?700:560)))
  if(near){
   group.split=t
   const c=['x','y','z'].map(k=>wing.reduce((sum,a)=>sum+a[k],0)/wing.length)
   for(const [n,a] of wing.entries()){
    const out=point(a).map((v,k)=>v-c[k]),ahead=nose(a)
    // The leader pulls up out of the middle, the others peel off.
    if(wing.length===1||Math.hypot(...out)<4)out.splice(0,3,0,1,0)
    const d=Math.hypot(...out)
    a.peel=out.map((v,k)=>+(ahead[k]*.8+v/d+(k===1?(n%2?-.25:.35):0)).toFixed(4))
   }
  }
 }
 for(const [n,a] of wing.entries()){
  const i=group.ships.indexOf(a)
  if(group.split==null){
   const lead=wing[0],b=nearest(lead,targets)
   a.slot=i
   if(!n){
    const v=[b.x-a.x,b.y-a.y,b.z-a.z],d=Math.max(1,Math.hypot(...v))
    // Everybody can keep up with a leader at cruising speed.
    move(a,v.map(k=>k/d),specs[a.type].speed*(d>1150?3.1:pace),{bank:38})
   }else{
    const v=keepStation(a,lead,n),speed=Math.max(8,Math.hypot(...v))
    move(a,v.map(k=>k/speed),speed,{bank:38})
   }
   flown.add(a)
  }else if(a.peel&&t-group.split<62){
   const n=Math.hypot(...a.peel)
   move(a,a.peel.map(v=>v/n),specs[a.type].speed*3.2)
   flown.add(a)
  }else delete a.peel
 }
 return flown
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
 // Torpedoes go through shields and run all the way in to the plating.
 round.center=round.to
 const [x,y,z]=round.center
 round.to=platingPoint({...s,x,y,z},round.from,.5*dice(t,i)-.25)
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
 const lead=d/boltSpeed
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
 hit(group,a,b,t,a.hostile?7:16,false,{mount,from})
 if(!group.turretShot||t-group.turretShot.tick>=210){
  group.turretShot={tick:t,mount,enemy:group.ships.indexOf(a.hostile?a:b),fighter:a.hostile?b.i:a.i,hostile:!!a.hostile}
 }
}

// Nobody shoots perfectly. Rounds land in a circle around the lead point that
// widens with range and with how hard the target is turning, so long shots
// mostly streak past and the kills come out of close passes. Escorts that
// guard a ship or stalk a bomber take steadier aim.
function scatter(a,b,t,to,foe=.034){
 const d=range(a,b),i=a.i??a.slot??11
 const jinking=Math.min(1,Math.abs(b.yaw??b.turn??0)/80)
 const wide=(1.5+d*(a.hostile?foe:.028)*(a.reactor?.45:a.screenSide?.7:a.pursuit!=null?.6:a.sworn===t&&a.prey===b.i?.62:1))*(1+.5*jinking)*(1-.35*(a.ace?.skill??(a.pilot?skillOf(a.pilot):0)))*Math.sqrt(dice(t,i))
 const spin=2*Math.PI*dice(t,i,2246822507)
 const x=(to[0]-a.x)/Math.max(1,d),z=(to[2]-a.z)/Math.max(1,d)
 to[0]-=z*wide*Math.cos(spin);to[2]+=x*wide*Math.cos(spin)
 to[1]+=wide*Math.sin(spin)
}

// Guns draw on a bank of capacitors, as in WC2: four or five volleys empty it,
// and it has to recover before the pilot opens fire again. WC2's own pilots
// fire about twice a second, all guns together.
const guns={friend:{damage:16.5},foe:{damage:15},raider:{damage:23}}
// What a full ripple does to the carrier's shields.
const weight={fralthra:15,ralatha:10,ktithrak:15}
const volley=27,cost=22,refill=.34,recovered=66

// A pilot who has just been hit breaks across the line of fire first.
function weave(a,t,v){
 if(!(a.battle?.jink>t))return v
 const [x,y,z]=v,k=a.battle.jinkSide
 return [x*.3-z*k*.95,y+45*k,z*.3+x*k*.95]
}

const armed=(state,t)=>!(state.cool>t)
// One volley down the nose, if the capacitors allow it.
function burst(group,a,b,t,damage,state,pause=volley){
 hit(group,a,b,t,damage)
 const charge=Math.min(100,(state.charge??100)+(t-(state.fired??t))*refill)-cost
 state.fired=t
 state.charge=charge
 // An empty bank waits until it is well charged again.
 state.cool=t+(charge<cost?Math.round((recovered-charge)/refill):pause)
}
// The nose has to be on the target, in elevation as well as in azimuth.
function sighted(a,b,limit=11){
 const d=Math.max(1,range(a,b)),t=d/boltSpeed,p=(a.pitch??0)*rad,h=a.h*rad
 const x=b.x-a.x+b.vx*t,y=b.y-a.y+(b.vy??0)*t,z=b.z-a.z+b.vz*t
 const cos=(x*Math.sin(h)*Math.cos(p)+y*Math.sin(p)-z*Math.cos(h)*Math.cos(p))/Math.max(1,Math.hypot(x,y,z))
 return cos>Math.cos(limit*rad)
}

// Where the guns are: ahead of the cockpit on a fighter, the closest battery
// on a big ship. Friendly fighters still have to move this tick.
function muzzle(a,to,port=0){
 const ports=gunPorts(a)
 if(ports)return ports.sort((p,q)=>separation(p,to)-separation(q,to))[port%Math.min(4,ports.length)]
 const ahead=(a.length??7)*.3,n=nose(a),step=a.hostile?0:1/60
 return point(a).map((v,k)=>v+n[k]*ahead+step*([a.vx,a.vy,a.vz][k]??0))
}
function alongNose(a,from,to,limit=a.hostile?4:6.5){
 const n=nose(a),v=to.map((k,j)=>k-from[j]),d=Math.max(1,Math.hypot(...v))
 const cos=(v[0]*n[0]+v[1]*n[1]+v[2]*n[2])/d
 if(cos>=Math.cos(limit*rad))return
 const side=v.map((k,j)=>k/d-cos*n[j]),size=Math.max(1e-6,Math.hypot(...side))
 for(let j=0;j<3;j++)to[j]=from[j]+d*(Math.cos(limit*rad)*n[j]+Math.sin(limit*rad)*side[j]/size)
}

// Slow enough to watch one run in, and for the batteries to answer.
const torpedoSpeed=190
export function hit(r,a,b,tick,damage,torpedo=false,turret=null,port=0){
 // Record the participants in each sustained exchange, without model or
 // camera references. New volleys can change targets several times a second.
 const enemy=a.hostile?a:b,friend=a.hostile?b:a
 const index=r.ships.indexOf(enemy),last=r.exchange
 // Stay with one raider while it is still in the fight, so that the Director
 // tells its story to the end instead of hopping between targets.
 if(last?.enemy===index)last.live=tick
 const same=last?.enemy===index||!last||!fit(r.ships[last.enemy])||tick-last.live>=150
 if(same&&(!last||tick-last.tick>=180||!fit(r.ships[last.enemy])&&tick-last.tick>=60)){
  r.exchange={tick,live:tick,pass:(last?.pass??-1)+1,enemy:index,fighter:friend.i??null,
   transport:friend.kind==='freighter'?1:friend.kind==='tender'?2:null}
 }
 const guns=torpedo?[['torpedo',0]]:specs[a.hostile?a.type:types[a.type]]?.guns??[['flak',0]]
 let duration=Math.max(5,Math.round(60*range(a,b)/(torpedo?torpedoSpeed:boltSpeed)))
 const lead=[b.x+b.vx*duration/60,b.y+(b.vy??0)*duration/60,b.z+b.vz*duration/60]
 const big=bigHull(b)&&(!torpedo||b.capital)
 // Rounds burst on the plating, not in the middle of the ship.
 const from=turret?.from??muzzle(a,lead,port)
 const to=big?platingPoint({...b,x:lead[0],y:lead[1],z:lead[2]},from,.6*dice(tick,a.i??a.slot??7)-.3):lead
 // Fixed guns fire where the nose points, give or take a few degrees.
 if(!torpedo&&!turret&&!a.capital&&!a.reactor)alongNose(a,from,to)
 if(!torpedo&&!big)scatter(a,b,tick,to,a.hostile&&r.route==null&&a.pursuit==null&&!a.screenSide?.025:.034)
 if(torpedo&&big)duration=Math.max(5,Math.round(60*separation(from,to)/torpedoSpeed))
 const spread=Math.max(1,...guns.map(([,x])=>Math.abs(x)))
 const mounts=turret?[['neutron',-.42],['neutron',.42]]:guns.map(([gun,x])=>[gun,x/spread*(a.length??6)*.36])
 const target=b.hostile?r.ships.indexOf(b):b.reactor?'carrier':b.kind==='freighter'?'freighter':b.kind==='tender'?'tender':'pilot'+b.i
 r.effects.push({born:tick,from,to,enemy:!!a.hostile,torpedo,life:duration,duration,target,
  damage,h:turret?bearing(a,b):a.h,bank:turret?0:Math.round(a.bank??0)||0,mounts})
 if(big)r.effects.at(-1).center=lead
 if(!a.hostile)r.effects.at(-1).by=a.reactor?'carrier':a.i
 if(turret)r.effects.at(-1).turret=turret.mount
 if(torpedo&&b.capital&&a.type===4)r.effects.at(-1).bomber=a.i
 if(b.hostile&&b.run&&a.kind==='fighter')r.effects.at(-1).fromFighter=true
}

function destruction(b,tick,blast){
 return {born:tick,to:point(b),blast,life:96,duration:96,name:b.name,h:b.h,
  drift:[b.vx??0,b.vy??0,b.vz??0].map(v=>+(v*.3).toFixed(3)),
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
const shellSpeed=420

// Every battery on a big ship, in the world.
function gunPorts(a){
 const layout=a.reactor?batteries:kilrathiBatteries[a.type]
 if(!layout)return null
 const c=Math.cos(a.h*rad),b=Math.sin(a.h*rad),scale=a.reactor?1:a.length
 return layout.flatMap(([x,y,z])=>(a.reactor||!x?[x]:[x,-x]).map(x=>
  [a.x+scale*(c*x-b*z),(a.y??0)+scale*y,a.z+scale*(b*x+c*z)]))
}
// One flak shell, fused to burst near a point rather than to hit it. The
// closest batteries that face the target take turns.
function shell(group,a,to,t,n,enemy){
 const ports=gunPorts(a)?.sort((p,q)=>separation(p,to)-separation(q,to))
 const from=ports?ports[n%Math.min(3,ports.length)]:platingPoint(a,to)
 const duration=Math.max(6,Math.round(60*separation(from,to)/shellSpeed))
 group.effects.push({born:t,from,to:to.map(v=>+v.toFixed(2)),shell:true,enemy,life:duration,duration,
  h:Math.atan2(to[0]-from[0],from[2]-to[2])/rad,mounts:[['flak',0]]})
}
const around3=(p,r,t,n)=>{
 const u=2*Math.PI*dice(t,n+3),w=2*dice(t,n+19)-1,k=r*Math.sqrt(1-w*w)
 return [p[0]+k*Math.cos(u),p[1]+r*w,p[2]+k*Math.sin(u)]
}
// WC2's capital ships fill the space around a fighter with flak. A burst only
// scorches what it catches: it wears shields down and never finishes a ship.
const flak={reach:600,every:11,firing:120,cycle:300,blast:20,damage:5}
function flakScreen(group,s,craft){
 const t=s.sectorTick,friends=craft.filter(a=>a.mode==='patrol'&&a.battle&&!a.battle.disabled)
 const foes=group.ships.filter(a=>fit(a)&&!a.capital)
 const guns=group.ships.filter(a=>a.capital&&fit(a)).map(a=>[a,friends,true])
 if(!s.jump&&s.reactor.weapons>=20)guns.push([s,foes,false])
 for(const a of screenGroup(s))if(!a.jump&&!a.gone)guns.push([a,foes,false])
 for(const [n,[a,targets,enemy]] of guns.entries()){
  const phase=(t+n*97)%flak.cycle
  if(phase>=flak.firing||phase%flak.every)continue
  const b=nearest(a,targets),d=b?range(a,b):1e9
  if(d>flak.reach)continue
  const lead=d/shellSpeed
  const p=[b.x+lead*(b.vx??0),b.y+lead*(b.vy??0),b.z+lead*(b.vz??0)]
  shell(group,a,around3(p,9+d*.055*dice(t,n+5),t,n),t,phase/flak.every,enemy)
 }
}
function airburst(group,s,craft,e){
 group.effects.push({born:s.sectorTick,to:e.to,airburst:+(11+7*dice(e.born,5)).toFixed(1),life:46,duration:46})
 const caught=e.enemy?craft.filter(a=>a.mode==='patrol'&&a.battle&&!a.battle.disabled):group.ships.filter(a=>fit(a)&&!a.capital)
 for(const b of caught){
  const d=separation(point(b),e.to)
  if(d>flak.blast)continue
  const pool=b.battle??b,damage=flak.damage*(1-d/flak.blast),absorbed=Math.min(damage,pool.shield)
  pool.shield-=absorbed
  pool.armor=Math.max(1,pool.armor-damage+absorbed)
 }
}
// The heavy guns fire ripples of eight at another big ship.
const ripple={rounds:8,every:7}
function broadside(group,a,b,t,damage,pause){
 const n=(t-(a.salvo??-1e9))/ripple.every
 if(n>=0&&n<ripple.rounds){
  if(Number.isInteger(n))hit(group,a,b,t,damage/ripple.rounds,false,null,n)
 }else if(armed(a,t)){
  a.salvo=t
  a.cool=t+pause
  hit(group,a,b,t,damage/ripple.rounds,false,null,0)
 }
}

// Anti-matter guns punch through the heaviest shields. Concordia carries eight
// single mounts, and her escorts answer with their own. They batter a phase
// shielded hull but leave the end to a torpedo or the Phase-Transit Cannon.
const amg={reach:740,rounds:8,every:9,pause:330,damage:2.2,floor:.35}
function returnFire(r,s){
 if(s.jump)return
 const t=s.sectorTick,foes=r.ships.filter(b=>b.capital&&fit(b)&&!b.base)
 if(!foes.length)return
 const book=r.batteries??={}
 const guns=[[s,'carrier'],...screenGroup(s).filter(a=>!a.jump&&!a.gone).map(a=>[a,a.id??a.name])]
 for(const [n,[a,key]] of guns.entries()){
  const b=nearest(a,foes)
  if(!b||range(a,b)>amg.reach)continue
  const own=book[key]??={at:t+30+n*75}
  const k=(t-own.at)/amg.every
  if(k===0&&a===s){
   if(s.reactor.weapons<(s.reactor.shields<60?75:50)||s.ptc?.phase==='charge'){own.at=t+60;continue}
   s.reactor.weapons-=10
   // With the fighters gone the two big ships are the whole battle.
   const alone=!r.ships.some(a=>fit(a)&&!a.capital)
   if(!(t-r.gunnery?.tick<60*(alone?5:16)))r.gunnery={tick:t,enemy:r.ships.indexOf(b),n:(r.gunnery?.n??-1)+1}
  }
  if(k>=0&&k<amg.rounds&&Number.isInteger(k))heavyRound(r,a,b,t,k)
  if(k>=amg.rounds)own.at=t+amg.pause+Math.round(90*dice(t,n))
 }
}
function heavyRound(r,a,b,t,k){
 const to0=point(b),from=platingPoint(a,to0,.5*dice(t,k)-.25)
 const duration=Math.max(6,Math.round(60*separation(from,to0)/boltSpeed))
 const lead=to0.map((v,j)=>v+[b.vx??0,b.vy??0,b.vz??0][j]*duration/60)
 const to=platingPoint({...b,x:lead[0],y:lead[1],z:lead[2]},from,.6*dice(t,k+7)-.3)
 r.effects.push({born:t,from,to,center:lead,enemy:false,life:duration,duration,target:r.ships.indexOf(b),amg:true,by:'carrier',
  damage:amg.damage,h:Math.atan2(to[0]-from[0],from[2]-to[2])/rad,bank:0,mounts:[['flak',-.8],['flak',.8]]})
}

// Approximate battery locations sampled from the packed hull surfaces,
// in fractions of hull length. Mirror the outboard stations to port.
const kilrathiBatteries={
 dorkathi:[[.145,.106,-.379],[.178,.108,.5],[.391,.019,-.284],[0,-.203,-.468],[0,.235,.086]],
 kamekh:[[0,-.031,-.5],[.16,.104,.399],[.53,-.007,.169],[.295,.23,.165],[.381,-.23,.169]],
 ralatha:[[0,.034,-.499],[.192,.189,.422],[.337,.032,.104],[.198,.2,.181],[0,-.2,.181]],
 fralthra:[[0,-.011,-.491],[0,.003,.498],[.237,.127,.172],[0,.275,.104],[0,-.275,.172]],
 ktithrak:[[.49,-.13,0],[.35,-.13,.35],[.35,-.13,-.35],[0,-.13,.48],[0,-.13,-.48],[.28,.12,.1],[.1,.12,-.28],[0,.36,0]]
}
function pointDefense(s,r){
 const t=s.sectorTick
 // A curtain of flak goes up along the torpedo's track. Only the aimed burst
 // below can stop it.
 for(const e of r.effects.filter(e=>(e.grikath!=null||e.bomber!=null)&&!e.stopped)){
  const n=t-e.born,ship=e.bomber!=null?r.ships[e.target]:s
  if(n<14||n%8||!ship||ship!==s&&(!fit(ship)||!ship.capital)||ship===s&&s.reactor.weapons<8)continue
  const now=track(e,0),wait=Math.round(60*separation(point(ship),now)/(shellSpeed+torpedoSpeed))
  if(wait+4>=e.life)continue
  shell(r,ship,around3(track(e,wait),11+16*dice(t,8),t,2),t,n/8,e.bomber!=null)
 }
 const incoming=r.effects.filter(e=>(e.grikath!=null||e.bomber!=null)&&!e.engaged&&e.life<=e.duration*.6)
  .sort((a,b)=>a.life-b.life)
 for(const e of incoming){
  const enemy=e.bomber!=null
  const ship=enemy?r.ships[e.target]:s
  const battery=enemy?ship:r
  if(!ship||ship.gone||ship.destroyed||ship.doom!=null||battery.flakCool>t)continue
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
  const spread=.85+duration*(enemy?.27:.5)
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

// A ship that has taken its last hit burns and tumbles for a few seconds
// before it blows up, as in WC2, so that there is an end to watch.
export function condemn(b,t,by){
 if(by!=null)b.killer=by
 b.doom=t+(b.capital?170:80+Math.round(45*dice(t,b.slot??1)))
 b.hurtAt=t
 for(const k of ['jink','pursuit','peel','fated'])delete b[k]
}
function burn(group,b,t,emit,id,route){
 const age=t-b.hurtAt,side=(b.slot??0)%2?1:-1
 if(!b.capital){
  // No engines, no control: it coasts on and rolls over, faster and faster.
  b.bank=(b.bank+side*(35+age*2.1)/60)%360
  b.pitch=clamp(b.pitch-side*.22,70)
  b.h=(b.h+side*.35+360)%360
 }else b.bank+=side*.03
 for(const [k,v] of [['x','vx'],['y','vy'],['z','vz']])b[k]+=(b[v]??0)/60
 keepOut(b,around.hulls,b.capital?berthOf(b):3+b.length*.4)
 if(t<b.doom){
  if(!b.capital&&age%3===0){
   const n=nose(b)
   group.effects.push({born:t,to:point(b).map((v,k)=>v-n[k]*b.length*.35+(dice(t,k+3)-.5)*b.length*.3),
    ember:+(b.length*(.45+.5*dice(t,7))).toFixed(2),life:44,duration:44})
  }
  // Fires break out along the hull.
  if(age%(b.capital?16:34)===1){
   const u=dice(t,1)-.5,h=b.h*rad,k=b.capital?.8*u*b.length:0
   group.effects.push({born:t,to:[b.x+k*Math.sin(h)+(b.capital?.12*b.length*(dice(t,2)-.5)*Math.cos(h):0),
    b.y+(b.capital?.1*b.length*dice(t,3):0),b.z-k*Math.cos(h)],
    spark:true,size:b.capital?b.length*.16:b.length*.8,life:20,duration:20})
  }
  return
 }
 delete b.doom
 b.destroyed=b.gone=true
 b.lostAt=t
 group.effects.push(destruction(b,t,b.capital?Math.max(70,b.length*.6):Math.max(16,b.length*2)))
 group.kills++
 if(b.killer!=null)group.credit=(group.credit??[]).concat([[b.killer,b.name.split(' / ')[0]]])
 if(route)route.kills=(route.kills??0)+1
}

// The story that the Director tells: one Kilrathi ship and the pilot it is up
// against, followed from the chase to the end. Kept with the battle, so that
// a saved fight resumes in the same shot.
// A hurt ship that is still flying after `patience` has had its moment: the
// picture goes elsewhere for `rest`, and comes back early only for the kill.
const crippled=.5,standing=150,patience=330,rest=600
const rested=(b,t)=>b.rested!=null&&t-b.rested<rest
const health=b=>(b.shield+b.armor)/(b.full??specs[b.type].shield+specs[b.type].armor)
// The fatal hit on the ship in the Director's story does not take effect until
// its last stand has been on screen for a moment. It is lost all the same.
function spared(group,b,t,by){
 const f=group.focus
 // You decide the end of your own fights.
 if(b.struck)return false
 if(group.ships[f?.enemy]!==b){
  // Its end, just after the picture left it: cut back in time to see it.
  if(!rested(b,t)||b.doom!=null||f&&(f.shot==='last'||f.shot==='doom'))return false
  const ace=by??f?.fighter??null
  group.focus={enemy:group.ships.indexOf(b),fighter:ace,shot:'last',since:t,hold:0,begun:t,seen:t,
   n:(f?.n??-1)+1,side:dice(t,b.i??0)<.5?-1:1,h:Math.round(b.h)}
  delete b.rested
  delete group.aside
  b.fatedBy=by
  b.fated=t+60
  return true
 }
 if(b.fated==null&&by!=null)b.fatedBy=by
 // Cutting to another angle does not buy it more time.
 b.fated??=(b.stand??(f.shot==='last'?f.since:t))+standing
 return t<b.fated
}
function spotlight(group,craft,t){
 const f=group.focus,b=f&&group.ships[f.enemy]
 // The shot that has been following it runs on through the end.
 if(b?.doom!=null){
  if(f.shot!=='doom')Object.assign(f,{was:f.shot,shot:'doom'})
  return
 }
 if(b?.destroyed&&t-b.lostAt<170)return
 const show=(i,fighter,shot,hold,begun)=>{
  group.focus={enemy:i,fighter,shot,since:t,hold,begun,...(group.ships[i]===b&&f.hurt!=null?{hurt:f.hurt}:{}),n:(f?.n??-1)+1,side:dice(t,i)<.5?-1:1,
   h:Math.round(group.ships[i].h)}
  // Look past the ship at whoever is after it.
  if(shot==='last')group.ships[i].stand??=t
  const ace=shot==='last'&&craft[fighter]
  if(ace)group.focus.h=Math.round(bearing(ace,group.ships[i])+group.focus.side*28)
 }
 // A ship on its last legs gets one long shot, from here to the end. The kill
 // itself is never a reason to cut to somebody else.
 const weak=a=>fit(a)&&!a.capital&&health(a)<crippled
 const chasing=a=>nearest(a,craft.filter(p=>p.mode==='patrol'&&!p.battle?.disabled&&(p.intercept||p.battle)&&range(p,a)<480))
 if(f&&b&&weak(b)){
  f.hurt??=t
  if(chasing(b))f.seen=t
 }
 // So has a ship that nobody is fighting.
 const worn=!!f&&fit(b)&&(f.hurt!=null&&t-f.hurt>=patience||f.fighter==null&&t-f.begun>=rest)
 if(worn)b.rested=t
 // Once it has shaken off everybody there is nothing more to wait for.
 if(b&&!worn&&weak(b)&&t-(f.seen??-1e9)<200){
  const p=chasing(b)
  if(f.shot!=='last'&&t-f.since>=45){show(f.enemy,(p??craft[f.fighter])?.i??null,'last',0,f.begun);group.focus.seen=t}
  return
 }
 if(!f||!fit(b)||worn||t-f.since>=80){
  const next=group.ships.filter(a=>a!==b&&weak(a)&&!rested(a,t)&&chasing(a)).sort((a,b)=>health(b)-health(a))[0]
  if(next){show(group.ships.indexOf(next),chasing(next).i,'last',0,t);group.focus.seen=t;return}
 }
 // Nobody else to follow: leave the battle to the Director's other views.
 const away=()=>{delete group.focus;group.aside=t+rest}
 if(group.split==null||t-group.split<62||group.leaving!=null){if(worn)away();return}
 // Leave the chase when the pilot has lost the target.
 const lost=f?.shot==='chase'&&fit(b)&&t-f.since>60&&craft[f.fighter]&&situation(craft[f.fighter],b).facing<.25
 // And leave the pilot once whoever was behind has turned away.
 const shaken=f?.shot==='escape'&&fit(b)&&t-f.since>70&&craft[f.fighter]&&situation(b,craft[f.fighter]).facing<.3
 if(f&&fit(b)&&!lost&&!shaken&&!worn&&t-f.since<f.hold)return
 const hunters=b=>craft.filter(p=>p.mode==='patrol'&&!p.battle?.disabled&&p.intercept&&group.ships[p.battle?.prey]===b)
 let best=null,score=1e9
 for(const a of group.ships)if(fit(a)&&!a.capital&&!rested(a,t)){
  const p=nearest(a,hunters(a)),k=health(a)+(p?range(p,a)/500:1.2)
  if(k<score){score=k;best=a}
 }
 if(!best){
  if(worn)away()
  else delete group.focus
  return
 }
 delete group.aside
 // Stay with the same ship unless a better story turns up.
 const next=f&&!worn&&fit(b)&&!b.capital&&(t-f.begun<900||health(best)>.5*health(b))?b:best
 const i=group.ships.indexOf(next),hunter=nearest(next,hunters(next))
 const pilot=hunter??craft.find(p=>p.i===next.prey&&p.mode==='patrol'&&!p.battle?.disabled&&range(p,next)<700)
 const n=(f?.n??-1)+1
 let shot
 if(!pilot)shot=['foe','wide'][n%2]
 else if(!lost&&situation(pilot,next).facing>.55)shot=['chase','front','chase','wide'][n%4]
 else if(situation(next,pilot).facing>.6)shot=['foe','escape','wide'][n%3]
 else shot=['wide','chase'][n%2]
 // Over the tail, a distant target is only a speck: show the ship itself.
 if(shot==='chase'&&range(pilot,next)>400)shot=['front','foe'][n>>1&1]
 show(i,pilot?.i??null,shot,250+Math.round(110*dice(t,i)),next===b?f.begun:t)
}

// A round has arrived on ship b: shields, armour and what the pilot does next.
function land(group,s,e,b,hull,emit,route){
 const key=e.target
 if(b.run&&!b.run.breaking&&(b.hostile?e.fromFighter:e.enemy))b.run.lock=0
 if(b.hostile&&b.pursuit!=null&&e.cover)b.evadeUntil=s.sectorTick+90
 if(e.screenFire!=null)(group.counterfire??={})[b.i]={enemy:e.screenFire,until:s.sectorTick+90}
 if(b.doom!=null){
  group.effects.push({born:s.sectorTick,to:e.center?e.to:point(b),spark:true,life:8})
  return
 }
 const pool=hull??b.battle??b
 // Which ship, which side, which gun and whether the shield held: drawn as a
 // flare on the shield or as sparks on bare plating.
 const flash={on:key,from:e.from}
 if(!e.torpedo)Object.assign(flash,{shield:(b.reactor?b.reactor.shields:pool.shield)>0,gun:e.missile??e.mounts[0][0]})
 if(e.missile)Object.assign(flash,{burst:true,size:15})
 if(s.stick&&e.by===s.stick.i&&b.hostile){
  b.struck=true;s.stick.landed=s.sectorTick
  if(!e.missile&&!e.torpedo)s.stick.hits=(s.stick.hits??0)+1
 }
 group.effects.push(e.torpedo&&b.capital?{born:s.sectorTick,to:e.to,impact:true,life:84,duration:84,launch:e.born,...flash}:
  {born:s.sectorTick,to:e.center?e.to:point(b),spark:true,life:e.missile?22:8,...e.missile&&{duration:22},...flash})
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
   group.effects.push({born:s.sectorTick,to:e.to,impact:true,life:84,duration:84,from:e.from,launch:e.born,on:key})
   emit('torpedoImpact',s.id,Math.round(b.reactor.shields))
  }
  return
 }
 const absorbed=e.torpedo||e.amg?0:Math.min(e.damage,pool.shield)
 const floor=e.amg&&protectedHull(b)?Math.min(pool.armor,amg.floor*specs[b.type].armor):0
 pool.shield-=absorbed
 pool.armor=Math.max(floor,pool.armor-e.damage+absorbed)
 // A missile alone never takes one of the other pilots out of the fight.
 if(e.missile&&b.battle&&!atStick(s,b))pool.armor=Math.max(pool.armor,6)
 if(!pool.armor&&!b.capital&&b.hostile&&spared(group,b,s.sectorTick,e.by))pool.armor=1
 if(hull&&pool.armor&&!hull.warned){hull.warned=true;emit('transportHit',s.id,b.name)}
 if(pool.armor)return
 if(b.hostile)condemn(b,s.sectorTick,e.by)
 else if(hull){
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

// Ballistic volleys keep their lead solution. A hard turn during flight
// can carry the target clear. Damage and the flash occur on arrival.
// The player's guns are free: each bolt meets whatever is in its way.
function sweep(group,s,e){
 const step=[track(e,1),track(e,0)]
 return group.ships.findIndex(b=>fit(b)&&!b.jump&&(b.capital?within(b,step[1]):closest(step,b)<2.6+b.length*.42))
}
// The ship behind a target key, while it can still be hit.
function shipOf(group,s,craft,key){
 const b=typeof key==='number'?group.ships[key]:typeof key==='string'&&key.startsWith('pilot')?craft[+key.slice(5)]:null
 return b&&(b.hostile?fit(b):b.mode==='patrol'&&b.battle&&!b.battle.disabled)?b:null
}
function flyMissile(group,s,craft,e,emit,route){
 const t=s.sectorTick
 if(e.missile==='FF'&&typeof e.target==='number'&&!shipOf(group,s,craft,e.target)){
  // Friend or Foe looks for the next enemy when it has lost its first.
  const at={x:e.to[0],y:e.to[1],z:e.to[2]},b=nearest(at,group.ships.filter(b=>fit(b)&&!b.capital&&range(b,at)<500))
  e.target=b?group.ships.indexOf(b):null
 }
 const {step,burst}=guide(group,e,t,key=>shipOf(group,s,craft,key))
 const flash=()=>group.effects.push({born:t,to:e.to,spark:true,burst:true,size:13,life:22,duration:22})
 if(burst||--e.life<=0)return flash()
 // Only ships on the other side set it off.
 if(!e.enemy){
  const n=group.ships.findIndex(b=>fit(b)&&!b.jump&&(b.capital?within(b,e.to):closest(step,b)<fuse(b)))
  if(n>=0)return land(group,s,{...e,target:n},group.ships[n],undefined,emit,route)
 }else for(const b of craft){
  if(b.mode==='patrol'&&b.battle&&!b.battle.disabled&&closest(step,b)<fuse(b))
   return land(group,s,{...e,target:'pilot'+b.i},b,undefined,emit,route)
 }
 // It goes up against any hull in the way.
 if(around.hulls.some(o=>range(o.ship,{x:e.to[0],y:e.to[1],z:e.to[2]})<300&&within(o.ship,e.to)))return flash()
 group.effects.push(e)
}
// A named pilot flies a better ship, with better plating and stronger shields.
function decorate(group){
 for(const b of group.ships)if(b.ace&&b.full==null&&!b.capital){
  const k=1+.9*b.ace.skill
  b.shield=Math.round(b.shield*k);b.armor=Math.round(b.armor*k)
  b.full=Math.round((specs[b.type].shield+specs[b.type].armor)*k)
 }
}
export function resolveShots(group,s,craft,emit,route){
 if(!group.done)decorate(group)
 resolveDefense(group,emit,s.id)
 if(!group.done)for(const b of group.ships)if(b.doom!=null)burn(group,b,s.sectorTick,emit,s.id,route)
 const flying=group.effects
 group.effects=[]
 let convoy
 for(const e of flying){
  if(e.stopped){
   group.effects.push({born:s.sectorTick,to:track(e,1),from:e.from,stoppedBlast:true,life:48,defender:e.bomber!=null?e.target:null,source:e.bomber??e.grikath,launch:e.born})
   continue
  }
  if(e.ptc||e.hum){
   if(--e.life>0)group.effects.push(e)
   else if(e.ptc&&!group.done)strikeHome(group,e,s.sectorTick)
   continue
  }
  if(e.missile){if(!group.done)flyMissile(group,s,craft,e,emit,route);continue}
  if(e.free&&!group.done){
   const n=e.life>1?sweep(group,s,e):-1
   if(n>=0){
    const b=group.ships[n],to=track(e,0)
    if(b.capital&&protectedHull(b))group.effects.push({born:s.sectorTick,to,spark:true,life:8,on:n,from:e.from,shield:true,gun:e.mounts[0][0]})
    else land(group,s,{...e,target:n,...b.capital&&{center:to,to}},b,undefined,emit,route)
    continue
   }
  }
  if(--e.life>0){group.effects.push(e);continue}
  if(e.free)continue
  if(e.stray)continue
  if(e.defense){
   if(!e.hit)group.effects.push({born:s.sectorTick,to:e.to,spark:true,life:8})
   continue
  }
  if(e.shell){airburst(group,s,craft,e);continue}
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
  land(group,s,e,b,hull,emit,route)
 }
 if(!group.done){
  for(const b of group.ships)if(fit(b)&&s.sectorTick>=b.fated){
   b.shield=b.armor=0
   condemn(b,s.sectorTick,b.fatedBy)
  }
  // A crippled ship trails fire while it fights on.
  for(const b of group.ships)if(fit(b)&&!b.capital&&health(b)<crippled*.7&&(s.sectorTick+7*(b.slot??0))%7===0){
   const n=nose(b)
   group.effects.push({born:s.sectorTick,to:point(b).map((v,k)=>v-n[k]*b.length*.4),
    ember:+(b.length*(.22+.2*dice(s.sectorTick,b.slot??1))).toFixed(2),life:30,duration:30})
  }
  spotlight(group,craft,s.sectorTick)
 }
 // Paint the kills on the board once the wreck has gone up.
 for(const [by,name] of group.credit??[]){
  const c=craft[by]?.pilot?.career
  if(c)c.kills=(c.kills??0)+1
  ;(group.tally??={})[by]=(group.tally[by]??0)+1
  if(s.stick&&s.stick.i===by)s.stick.kills++
  emit('kill',craft[by]?.id??s.id,name)
 }
 delete group.credit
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
 const capital=group.ships.find(a=>a.capital&&fit(a))
 const fighters=group.ships.filter(a=>!a.capital&&a.type!=='grikath'&&!a.screenSide&&fit(a))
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
  // With an enemy this close an escort fights like anybody else.
  if(!bomber&&!s.strike&&craft.some(p=>ready(p)&&p.mission==='patrol'&&range(p,a)<480))continue
  handled.add(a)
  if(!bomber||a.evadeUntil>t){
   const h=capital.h*rad
   const x=side*(330+60*Math.sin(t/120+j)),z=260+100*Math.cos(t/120+j)
   // Low enough for the other side to come up and fight.
   const station={x:capital.x+x*Math.cos(h)-z*Math.sin(h),
    y:Math.min(capital.y+240,s.strike?1e9:165),z:capital.z+x*Math.sin(h)+z*Math.cos(h)}
   steer(a,station,t,i,false,age,true)
   continue
  }
  arm(bomber)
  a.pursuit=bomber.i
  if(!group.duel)group.duel={enemy:i,bomber:bomber.i,since:previous?.since??t}
  const lead=Math.min(.85,range(a,bomber)/500)
  const aim={x:bomber.x+lead*bomber.vx,y:bomber.y+lead*bomber.vy,z:bomber.z+lead*bomber.vz,vx:bomber.vx,vz:bomber.vz}
  steer(a,aim,t,i,false,age)
  defendBomber(group,bomber,a,t)
  if(armed(a,t)&&range(a,bomber)<450&&sighted(a,bomber,11))burst(group,a,bomber,t,guns.foe.damage,a)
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
  steer(a,{x:pilot.x+look*pilot.vx,y:pilot.y+look*pilot.vy,z:pilot.z+look*pilot.vz,vx:pilot.vx,vz:pilot.vz},t,i,false,age)
  defendBomber(r,pilot,a,t)
  if(!armed(a,t)||range(a,pilot)>470||!sighted(a,pilot,11))continue
  burst(r,a,pilot,t,guns.foe.damage,a)
  r.effects.at(-1).screenFire=i
 }
}

// Wrecks keep burning for a while, and the lens stays to watch.
export const mourned=b=>b.base?800:b.capital?500:180
// Who shot down how many, best first.
const tallyOf=(group,craft)=>Object.entries(group.tally??{}).sort((a,b)=>b[1]-a[1]).map(([by,n])=>(craft[by]?.pilot.callsign??'Concordia')+' '+n).join('  ·  ')
const smoking=(group,t)=>group.ships.some(b=>b.destroyed&&t-b.lostAt<mourned(b))

export function combat(s,craft,emit){
 lookAround(s,craft)
 const t=s.sectorTick,seconds=t/60-arrives,n=Math.floor(seconds/cycle)
 for(const a of craft){
  delete a.intercept;delete a.agile;delete a.spin;delete a.track
  if(a.mode==='bay')delete a.battle
  else if(a.mode==='patrol'&&a.battle&&!a.battle.disabled){
   const max=specs[types[a.type]].shield
   a.battle.shield=Math.min(max,a.battle.shield+max/2100)
  }
 }
 if(s.raid?.spawnTick!=null){
  const r=s.raid
  if(!r.effects.length&&!smoking(r,t)&&(withdrawing(r,raidAge(s,r)-8)||r.kills===r.ships.length))delete s.raid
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
 flakScreen(r,s,craft)
 returnFire(r,s)
 if(r.kills!==kills)emit('combatKill',s.id,r.ships.length-r.kills)
 const wing=craft.filter(a=>!s.strike?.members.includes(a.i)&&a.mode==='patrol'&&a.mission==='patrol'&&!a.fault&&!craft[a.i^1]?.fault&&a.u>1.6&&!routeFor(s,a))
 const live=r.ships.filter(fit)
 // Let the last wreck burn before anybody talks about the score.
 if(r.kills===r.ships.length&&!r.over&&r.kills>1&&r.ships.every(b=>t-(b.lostAt??0)>(b.capital?270:110))){
  r.over=true
  emit('battleOver',s.id,tallyOf(r,craft))
  honour(s,craft,r.tally??{},t)
 }
 if(!live.length)return
 if(!r.warned&&age<25){
  r.warned=true
  emit('raidWarning',s.id)
 }
 const withdraw=withdrawing(r,age)
 const defenders=r.strike?[...wing,...s.strike.members.map(i=>craft[i]).filter(ready)]:wing
 const available=defenders.filter(f=>!f.battle?.disabled)
 const guards=!withdraw&&capitalScreen(s,craft,r,age)
 const close=available.filter(f=>live.some(a=>range(a,f)<1700))
 const duel=sworn(r,s,craft)
 const arrived=withdraw?new Set():arrive(r,live.filter(a=>!a.capital&&a.type!=='grikath'&&!a.screenSide&&!(guards&&guards.has(a))),close.length?close:[s],t)
 for(const [i,a] of r.ships.entries()){
  if(!fit(a)||a.screenSide||guards&&guards.has(a)||arrived.has(a))continue
  const bomber=a.type==='grikath'
  const defender=!a.capital&&!bomber&&prey(a,available,duel,t)
  const b=defender&&range(a,defender)<1050?defender:s
  if(bomber&&!withdraw&&!jumpPose(a,age).gone)bomberPass(r,a,s,i,age,emit)
  else if(!a.capital&&!bomber&&!withdraw)fight(a,b,t,i,r)
  else steer(a,b,t,i,withdraw,age)
  if(jumpPose(a,age).gone||withdraw)continue
  const d=range(a,b)
  if(!r.contact&&Math.hypot(a.x-s.x,a.z-s.z)<=detection(s)){
   r.contact=true;r.contactTick=t
   emit('hostiles',s.id,live.length)
  }
  if(b!==s)defendBomber(r,b,a,t)
  if(a.capital){if(b===s&&d<=740)broadside(r,a,s,t,weight[a.type]??5,250);continue}
  if(!bomber&&b!==s&&r.split!=null&&consider(r,a,b,t,a.type,a,'pilot'+b.i))continue
  if(bomber||!armed(a,t)||d>450||a.off||!sighted(a,b,b===s?14:11))continue
  if(b===s)burst(r,a,s,t,1.2,a)
  else if(b.battle)burst(r,a,b,t,guns.raider.damage,a)
 }
 const pursuers=[]
 for(const a of wing){
  const state=arm(a)
  if(state.disabled||withdraw||atStick(s,a))continue
  // The captain's own opponents are left to the captain and the wingman.
  const yours=b=>duel?.set.includes(b)&&(a.i===(duel.you.i^1)?s.stick.order==='free'&&duel.set[0]===b&&duel.set.length>1:true)
  const targets=live.filter(b=>!jumpPose(b,age).gone&&(!protectedHull(b)||state.torps)&&!yours(b))
  const inbound=targets.filter(b=>b.run&&!b.run.breaking&&range(b,s)<1450)
  const response=r.counterfire?.[a.i]
  const attacker=response?.until>t?r.ships[response.enemy]:null
  const b=wingTarget(s,a,r,targets)??(attacker&&fit(attacker)?attacker:null)??nearest(s,inbound)??quarry(r,a,targets.filter(b=>!b.capital),craft)??nearest(a,targets)
  if(!b||r.pilot==null&&range(b,s)>1450||range(a,b)>1600)continue
  const d=range(a,b),lead=Math.min(.9,d/480)
  defendBomber(r,b,a,t)
  if(b.run&&b.run.torps)pursuers.push({pilot:a,bomber:b})
  if(b.run&&r.interceptor?.tick!==t)r.interceptor={pilot:a.i,enemy:r.ships.indexOf(b),tick:t}
  if(b.capital||b.run)a.intercept=weave(a,t,point(b).map((v,i)=>v-point(a)[i]+lead*([b.vx,b.vy,b.vz][i]-[s.vx,0,s.vz][i])))
  else engage(r,a,b,t,s,craft)
  if(state.limp===t)emit('limping',a.id)
  if(!b.capital&&r.split!=null&&consider(r,a,b,t,types[a.type],state,r.ships.indexOf(b),a.i))continue
  if(!armed(state,t)||d>480||!sighted(a,b,temperOf(a.pilot).aim))continue
  const torp=b.capital&&state.torps>0
  if(torp){
   state.torps--
   hit(r,a,b,t,450,true)
   state.cool=t+240
  }else burst(r,a,b,t,guns.friend.damage*(b.run?1.25:1),state)
 }
 if(r.screenFight||live.some(a=>a.screenSide))coverGrikaths(s,r,live,pursuers,age,withdraw)
 const target=nearest(s,live.filter(a=>!jumpPose(a,age).gone&&!protectedHull(a)))
 if(target&&range(s,target)<620&&s.reactor.weapons>=45&&!(r.cool>t)){
  s.reactor.weapons-=8
  hit(r,s,target,t,30)
  r.cool=t+54
 }

}
// Pick a target and stay with it. An enemy on the wingman's tail comes first,
// and two pilots take two targets while there are enough to go round.
function quarry(group,a,targets,craft){
 const {guard,share}=temperOf(a.pilot),mate=craft[a.i^1],state=arm(a),mateHas=mate.battle?.prey
 const rescue=mate.mode==='patrol'&&(targets.find(b=>b.prey===mate.i&&range(b,mate)<330*guard&&situation(b,mate).event===5)??
  (mate.battle?.limp!=null&&nearest(mate,targets.filter(b=>b.prey===mate.i&&range(b,mate)<800*guard))))
 const had=group.ships[state.prey]
 const cost=b=>range(a,b)*(mateHas!=null&&group.ships[mateHas]===b?share:1)
 const b=rescue||(had&&targets.includes(had)&&range(a,had)<750?had:targets.reduce((p,q)=>!p||cost(q)<cost(p)?q:p,null))
 if(b)state.prey=group.ships.indexOf(b);else delete state.prey
 return b??undefined
}
// The same for a Kilrathi pilot, who turns on whoever gets on its tail.
// With the captain at the stick, the two closest cats want that scalp.
function sworn(group,s,craft){
 const you=s.stick&&craft[s.stick.i]
 if(!you||!atStick(s,you)||you.battle?.disabled)return null
 const reach=a=>range(a,you)-(a.prey===you.i?350:0)
 return {you,set:group.ships.filter(a=>fit(a)&&!a.capital&&!a.run&&a.type!=='grikath'&&range(a,you)<1100).sort((p,q)=>reach(p)-reach(q)).slice(0,2)}
}
function prey(a,pilots,duel,t){
 const tail=pilots.find(p=>range(p,a)<330&&situation(p,a).event===5)
 if(!tail&&duel?.set.includes(a)&&pilots.includes(duel.you)){a.prey=duel.you.i;a.sworn=t;return duel.you}
 const had=pilots.find(p=>p.i===a.prey)
 const b=tail??(had&&range(a,had)<750?had:nearest(a,pilots))
 if(b)a.prey=b.i;else delete a.prey
 return b
}
const limp=(a,state,spec,t)=>{
 const {quit}=temperOf(a.pilot)
 if(state.limp!=null&&(state.shield>spec.shield*.75||t-state.limp>60*45))delete state.limp
 else if(state.limp==null&&a.type!==4&&state.shield<spec.shield*.15*quit&&state.armor<spec.armor*Math.min(.9,.62*quit))state.limp=t
 return state.limp!=null
}
// Your own pilots think the same way. The pair flies in together, the wingman
// on the leader's quarter, and splits when the enemy is close.
function engage(group,a,b,t,s,craft,pace=1){
 const state=arm(a),spec=specs[types[a.type]],leader=craft[a.i^1]
 const dodging=counter(group,a,t,types[a.type],state,'pilot'+a.i)
 const near=group.ships.some(e=>fit(e)&&!e.capital&&range(e,a)<560)
 let v,speed
 if(limp(a,state,spec,t)){
  // Too badly hurt to fight on: burn for home and the wingman, weaving, until
  // the shields are back. The wingman goes for whoever follows.
  const foe=nearest(a,group.ships.filter(e=>fit(e)&&!e.capital))??b
  const unit=p=>{const d=Math.max(1,range(a,p));return [(p.x-a.x)/d,(p.y-a.y)/d,(p.z-a.z)/d]}
  const away=unit(foe),home=unit(leader.mode==='patrol'&&!leader.battle?.disabled&&range(a,leader)>150?leader:s)
  const sway=Math.sin(t/23+a.i),rise=Math.sin(t/31+a.i*2)
  v=away.map((k,i)=>-k+.55*home[i]);v=[v[0]-away[2]*.7*sway,v[1]+.45*rise,v[2]+away[0]*.7*sway]
  const n=Math.max(.1,Math.hypot(...v));v=v.map(k=>k/n*spec.speed*3.4)
 }else if(group.split==null&&!near){
  if(a.i%2&&leader.mode==='patrol'&&leader.intercept&&range(a,leader)<900)
   v=keepStation(a,leader,1)
  else{
   const d=range(a,b)
   v=[b.x-a.x,b.y-a.y,b.z-a.z].map(k=>k/Math.max(1,d)*spec.speed*(d>1000?2.6:1.75))
  }
 }else{
  const mind=state.mind??={}
  const thought=think(mind,a,b,t,a.i,types[a.type],{temper:temperOf(a.pilot),skill:skillOf(a.pilot),hurt:state.jink>t||dodging,health:(state.shield+state.armor)/(spec.shield+spec.armor)})
  speed=thought.speed*pace
  a.spin=mind.spin
  a.track=thought.track
  v=thought.want.map(k=>k*speed)
 }
 a.agile=agility(spec,Math.hypot(...v),skillOf(a.pilot))
 a.intercept=[v[0]-s.vx,v[1],v[2]-s.vz]
}
export function arm(a){
 const spec=specs[types[a.type]]
 return a.battle??={shield:spec.shield,armor:spec.armor,cool:0,torps:a.type===4?4:a.type===1?2:0}
}

function deploy(group,targets,t,route,flight){
 group.start=t
 group.route=route.start
 group.escort=route.task==='supply'
 group.ships.forEach((a,i)=>{
  if(a.base)return
  const b=targets[i%2],angle=(flight[i%2].h+(i%2?-1:1)*(group.escort?30+i*16:48+i*7))*rad
  const reach=a.capital?850:group.escort?760:880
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
  if(!group.done&&group.system===s.system){pointDefense(s,group);flakScreen(group,s,craft)}
  if(group.system!==s.system||group.done&&!group.effects.length&&!smoking(group,t)){
   delete s.skirmish
   group=null
  }else if(group.done)return
  else if(group.leaving!=null){
   // Beaten survivors run for it before they drop off the scopes.
   const gone=t-group.leaving>=runaway
   for(const [i,a] of group.ships.entries())if(fit(a)){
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
   const [x,z]=waypoints(s,r)[r.leg]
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
 // The Broadswords fight on when their escort flight has to break off.
 const strikers=group.strike&&s.strike?s.strike.members.map(i=>craft[i]).filter(a=>a.mode==='patrol'&&ready(a)&&!arm(a).disabled):[]
 if(!active&&!group.escort&&!strikers.length){delete s.skirmish;return}
 const defenders=active?flight.filter(a=>a.mode==='patrol'&&!a.fault&&!arm(a).disabled):[]
 const targets=group.escort?traffic(s).slice(1,3):[...defenders,...strikers]
 const age=(t-group.start)/60
 if(!targets.length||group.escort&&convoyStage(s).stage!=='transit'){
  group.done=true
  for(const a of group.ships)a.gone=true
  if(active)r.fighting=false
  return
 }
 const guards=capitalScreen(s,craft,group,age+24)
 const arrived=arrive(group,group.ships.filter(a=>fit(a)&&!a.capital&&!guards.has(a)),targets,t)
 const duel=sworn(group,s,craft)
 for(const [i,a] of group.ships.entries()){
  if(!fit(a)||guards.has(a)||arrived.has(a))continue
  // Somebody on its tail draws an attacker off the transports for a while.
  const chaser=group.escort&&!a.capital&&a.jink>t-150&&nearest(a,defenders)
  const b=chaser&&range(a,chaser)<380?chaser:group.escort||a.capital?targets[i%targets.length]:prey(a,targets,duel,t)
  if(a.capital)steer(a,b,t,i,false,age+24)
  else fight(a,b,t,i,group)
  if(!group.escort)defendBomber(group,b,a,t)
  if(a.capital){if(!b.battle&&range(a,b)<=740)broadside(group,a,b,t,13,250);continue}
  if(b.battle&&group.split!=null&&!b.battle.disabled&&consider(group,a,b,t,a.type,a,'pilot'+b.i))continue
  if(!armed(a,t)||range(a,b)>420||a.off||!sighted(a,b,b.battle?11:14))continue
  // With no fighters to worry about they press home every run.
  if(!b.battle)burst(group,a,b,t,defenders.length?5:18,a)
  else if(!b.battle.disabled)burst(group,a,b,t,guns.foe.damage,a)
 }
 for(const a of defenders){
  const home=group.escort?targets[a.i%2]:a
  const available=group.ships.filter(e=>fit(e)&&(!protectedHull(e)||a.battle.torps))
  const targetsInRange=available.filter(e=>range(a,e)<=540)
  const threat=group.escort&&nearest(home,targetsInRange.filter(e=>e.victim===a.i%2))
  if(atStick(s,a))continue
  const b=wingTarget(s,a,group,available)||threat||(group.escort?nearest(home,targetsInRange)||nearest(home,available):quarry(group,a,available.filter(e=>!e.capital),craft)??nearest(home,available))
  if(!b||a.battle.disabled)continue
  const d=range(a,b)
  const lead=Math.min(.65,d/460)
  const chase=[b.x-a.x+lead*(b.vx-s.vx),b.y-a.y+lead*b.vy,b.z-a.z+lead*(b.vz-s.vz)]
  // Turn out to intercept, then break back towards the escorted hull
  // before the pursuit can draw the flight away from the convoy.
  if(group.escort&&(range(a,home)>420||range(b,home)>480)){
   if(range(a,home)>250||b.capital){
    // Cover the hull until the attackers come round again.
    const v=[home.x-a.x,home.y+40-a.y,home.z-a.z],k=Math.min(.5,95/Math.max(1,Math.hypot(...v)))
    a.intercept=[v[0]*k+home.vx-s.vx,v[1]*k,v[2]*k+home.vz-s.vz]
    a.agile=agility(specs[types[a.type]],80)
   }
  }else if(b.capital||b.run)a.intercept=weave(a,t,chase)
  else engage(group,a,b,t,s,craft)
  if(a.battle.limp===t)emit('limping',a.id)
  defendBomber(group,b,a,t)
  const torp=b.capital&&a.battle.torps>0
  if(!b.capital&&group.split!=null&&consider(group,a,b,t,types[a.type],a.battle,group.ships.indexOf(b),a.i))continue
  if(!armed(a.battle,t)||d>(torp?480:420)||!sighted(a,b,torp?22:temperOf(a.pilot).aim))continue
  if(torp){
   a.battle.torps--
   hit(group,a,b,t,450,true)
   a.battle.cool=t+240
  }else burst(group,a,b,t,guns.friend.damage*3,a.battle)
 }
 if(group.kills===group.ships.length||!group.strike&&age>=(group.escort?65:58)){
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
export function clearLane(a,b,others){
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
 const live=group.ships.filter(fit)
 const target=live.find(a=>a.capital)
 if(!target)return
 const members=s.strike.members.map(i=>craft[i]).filter(a=>ready(a)&&a.mission==='patrol')
 const bombers=members.filter(a=>a.type===4)
 const cover=members.filter(a=>a.type!==4)
 const attackers=live.filter(a=>a.pursuit!=null)
 const assigned=new Set()
 for(const a of members){
  if(atStick(s,a))continue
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
   if(b===threat&&armed(state,t)&&d<470&&sighted(a,b,11)){
    burst(group,a,b,t,guns.friend.damage,state)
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
