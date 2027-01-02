import {Vector3,MathUtils} from 'three'
import {traffic} from './traffic.js'
import {names} from './patrol.js'
import {hulls,keepOut} from './avoid.js'
import {raidAge,withdrawing} from './warband.js'
import {mourned} from './combat.js'
import {aimed,muzzle,charged,cannonName} from './ptc.js'

const span=a=>a.length??120
// What the fight is about, for the caption.
function titleOf(s,group){
 const route=group===s.skirmish?s.routes?.find(r=>r.start===group.route):null
 return group.escort?'Convoy defense':group!==s.skirmish?'Carrier defense':
  route?.nav!=null?route.title:'Nav '+((route?.leg??group.nav-1)+1)+' intercept'
}

const point=a=>new Vector3(a.x,a.y,a.z)
const up=new Vector3(0,1,0)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const nearest=(ships,to)=>ships.reduce((best,a)=>!best||distance(a,to)<distance(best,to)?a:best,null)

// Pan off each wreck during its flash. Build the handoff backwards so
// consecutive kills can overlap without dropping a half-finished pan.
function aim(group,live,selected,blast){
 const close=selected??group.ships[0]
 if(!close.gone)return close
 const next=nearest(live,close)
 const target=next?point(next):new Vector3().fromArray(blast.to)
 for(const e of group.effects.slice().reverse()){
  if(!e.blast)continue
  const p=new Vector3().fromArray(e.to)
  if(p.distanceTo(close)>450)continue
  target.lerp(p,MathUtils.smoothstep(e.life,0,e.duration??42))
 }
 return target
}

// The foreground ship sits below and to one side of the line of fire.
// Pull up and out as the two ships merge rather than whipping round at
// point blank range. Larger subjects need enough clearance for the hull.
function frame(front,back,size,side,aspect,shot){
 const a=point(front),b=point(back),axis=b.clone().sub(a)
 const range=axis.length(),close=1-MathUtils.smoothstep(range,35,155)
 const length=Math.max(15,size*2.35)*Math.max(1,1.15/aspect)
 const course=(front.h??0)*Math.PI/180
 const forward=new Vector3(Math.sin(course),0,-Math.cos(course))
 const right=new Vector3().crossVectors(forward,up)
 const eye=a.clone().addScaledVector(axis.normalize(),-length*(1-close))
 const flank=new Vector3().crossVectors(axis,up).normalize()
 eye.addScaledVector(flank,side*length*.31*(1-close))
 eye.addScaledVector(right,side*close*(length+50))
 eye.y+=length*.19+close*(length*.42+45)
 const target=a.clone().lerp(b,.5)
 const fov=40+close*17
 // Bisect the two sight lines for long shots. A world-space midpoint
 // would put the near ship on the edge of the frame.
 if(range>1){
  // When the flight crosses the lens, back away from the midpoint
  // until both sight lines fit the narrower dimension of the frame.
  const half=Math.tan(fov*Math.PI/360)*Math.min(1,aspect)*.78
  const away=eye.clone().sub(target)
  if(away.lengthSq()<1)away.copy(up)
  // Solve the angle between the end points for the minimum eye distance.
  const k=away.clone().normalize().cross(axis).length()/Math.tan(2*Math.atan(half))
  const safe=range*.5*(k+Math.sqrt(1+k*k))
  if(away.length()<safe)eye.copy(target).add(away.setLength(safe))
  const one=a.clone().sub(eye).normalize(),two=b.clone().sub(eye).normalize()
  target.copy(eye).add(one).add(two)
 }
 shot(eye,target,fov)
}

// One torpedo is followed from the rail to its end. Nothing here is saved: it
// describes the screen, not the battle.
const memories=new WeakMap()
function recall(s){
 const t=s.sectorTick
 let m=memories.get(s)
 if(!m||t<m.tick||t-m.tick>180||m.system!==s.system)memories.set(s,m={tick:t,system:s.system})
 m.tick=t
 return m
}

// The way a ship points, a moment ago: the lens swings after the ship, so a
// turn shows on screen.
function facing(a,lag=.2){
 const h=(a.h-(a.yaw??a.turn??0)*lag)*Math.PI/180,p=(a.pitch??0)*.85*Math.PI/180
 return new Vector3(Math.sin(h)*Math.cos(p),Math.sin(p),-Math.cos(h)*Math.cos(p))
}
const long=a=>a.length??(a.type===4?9:7.5)
// Third person: over the tail of the ship that is shooting, with its guns and
// its target ahead.
function chaseShot(a,b,shot,side){
 const ahead=facing(a),l=long(a),c=point(a)
 const eye=c.clone().addScaledVector(ahead,-(l*(a.length?2.2:1.75)+3)).addScaledVector(up,l*.55+1)
 const to=point(b).sub(c).normalize(),k=MathUtils.smoothstep(to.dot(facing(a,0)),-.15,.6)
 const look=ahead.clone().lerp(to,.52*k).normalize()
 eye.addScaledVector(new Vector3().crossVectors(ahead,up),side*l*.22)
 shot(eye,c.addScaledVector(up,l*.3).addScaledVector(look,60),
  // The lens closes in a little on a target further ahead.
  54-12*k*MathUtils.smoothstep(point(a).distanceTo(point(b)),120,420))
}
// Ahead of the ship that is being chased, looking back at the pursuer.
function frontShot(a,b,shot,side){
 const ahead=facing(a,.12),l=long(a),c=point(a)
 const eye=c.clone().addScaledVector(ahead,l*2.6+7).addScaledVector(up,l*.35+1)
  .addScaledVector(new Vector3().crossVectors(ahead,up),side*(l*1.2+3))
 const back=point(b).sub(eye).normalize(),near=c.clone().sub(eye).normalize()
 const seen=MathUtils.smoothstep(back.dot(near),.3,.9)
 shot(eye,eye.clone().add(near.lerp(back,.42*seen).multiplyScalar(40)),52)
}
// From well off to the side, travelling with the pair, so that the whole
// manoeuvre can be read.
function wideShot(a,b,f,t,aspect,shot){
 const p=point(a),q=point(b),gap=p.distanceTo(q),d=Math.min(140,gap)
 // Keep the nearer ship readable when the other one is far off.
 const mid=p.clone().lerp(q,Math.min(.5,70/Math.max(1,gap)))
 const h=(f.h+f.side*(95+5*(t-f.since)/60))*Math.PI/180
 const out=Math.max(40,d*.9*Math.max(1,1.4/aspect)+12)
 shot(mid.clone().add(new Vector3(Math.sin(h),.3,-Math.cos(h)).multiplyScalar(out)),mid,45)
}
// One continuous shot of a ship's last stand: travel with it at a steady
// bearing while it twists and turns, with its pursuer beyond it, and stay
// through the last hit, the fire and the explosion.
// Level, from underneath with a wide lens, or from above with a long one:
// bearing drift, height, distance and lens, in turn.
const stands=[[5,.24,1,44],[7,-.3,.8,56],[-4,.62,1.5,31]]
function lastShot(f,b,blast,ace,t,aspect,shot){
 const age=(t-f.since)/60,after=blast?(blast.duration-blast.life)/60:0
 const drift=blast?.drift?new Vector3().fromArray(blast.drift):new Vector3()
 const v=new Vector3(b.vx??0,b.vy??0,b.vz??0)
 const c=blast?new Vector3().fromArray(blast.to).addScaledVector(drift,after):point(b)
 const [drifts,height,reach,fov]=stands[(f.n??0)%3]
 const h=(f.h+f.side*drifts*age)*Math.PI/180
 const size=reach*(long(b)*3.1+15)*Math.max(1,1.3/aspect)*(1.25-.25*MathUtils.smoothstep(age,0,2.2)+.75*(1-Math.exp(-after*1.6)))
 const eye=c.clone().add(new Vector3(Math.sin(h),height,-Math.cos(h)).multiplyScalar(size))
 // The wreck brakes as it breaks up. Let the lens run on a little.
 if(blast)eye.addScaledVector(v.sub(drift),.3*(1-Math.exp(-after/.3)))
 const look=c.clone()
 if(ace){
  const hold=b.hurtAt!=null?1-MathUtils.smoothstep(t-b.hurtAt,0,70):1
  const to=point(ace).sub(eye).normalize(),out=c.clone().sub(eye).normalize()
  look.addScaledVector(to.clone().sub(out),size*.26*hold*MathUtils.smoothstep(to.dot(out),-.2,.5))
 }
 shot(eye,look,fov)
}
// Alongside a dying ship until it goes up, then ease away on its old course.
export function doomShot(b,blast,t,side,aspect,shot){
 const v=new Vector3(b.vx??0,b.vy??0,b.vz??0),age=(t-b.hurtAt)/60
 const after=blast?(blast.duration-blast.life)/60:0
 const c=blast?new Vector3().fromArray(blast.to):point(b)
 const drift=blast?.drift?new Vector3().fromArray(blast.drift):v
 const wreck=blast?c.clone().addScaledVector(drift,after):c
 const course=Math.atan2(v.x,-v.z)+side*(48+(b.base?2:9)*age)*Math.PI/180
 const size=b.capital?b.length*1.45:long(b)*3.6+19
 const eye=c.clone().add(new Vector3(Math.sin(course),.26,-Math.cos(course)).multiplyScalar(
  // A starbase tears itself apart for a minute: stand off and let it.
  b.base?1020*(1+.012*Math.min(age,20)):size*Math.max(1,1.3/aspect)*(1+.05*age+(b.capital?.35*(1-Math.exp(-after*1.6))+.06*after:.75*(1-Math.exp(-after*1.6))))))
 if(blast)eye.addScaledVector(drift,after).addScaledVector(v.sub(drift),.3*(1-Math.exp(-after/.3)))
 shot(eye,wreck,42)
}

// Ride behind one torpedo until it hits or is shot down, then ease back and
// hold on the result. The bomber and any flak pass through the same shot.
const linger=92
function torpedoShot(m,s,craft,t,{raw:shot}){
 let run=m.torpedo
 if(run&&run.end!=null&&t-run.end>=linger||run&&!run.group.effects)run=m.torpedo=null
 if(!run)for(const group of [s.skirmish,s.raid]){
  if(group?.system!==s.system)continue
  const round=group.effects.find(e=>e.torpedo&&e.life>Math.max(45,e.duration*.55))
  if(!round)continue
  run=m.torpedo={round,group}
  break
 }
 if(!run)return
 const {round,group}=run
 if(run.end==null&&!group.effects.includes(round)){
  const over=group.effects.find(e=>e.launch===round.born&&(e.stoppedBlast||e.impact))
  // Nothing to see: the target is gone, or it slipped the torpedo.
  if(!over){m.torpedo=null;return}
  run.end=over.born
  run.stopped=!!over.stoppedBlast
  run.at=over.to
 }
 const from=new Vector3().fromArray(round.from),to=new Vector3().fromArray(round.to)
 const axis=to.clone().sub(from).normalize(),side=new Vector3().crossVectors(axis,up).normalize()
 const flown=round.duration-round.life
 const p=run.end!=null?new Vector3().fromArray(run.at):from.lerp(to,flown/round.duration)
 const clear=1-MathUtils.smoothstep(flown,6,42)
 const back=run.end==null?0:MathUtils.smoothstep(t-run.end,0,24)
 const eye=p.clone().addScaledVector(axis,-8.5-6*clear-(run.stopped?62:105)*back)
  .addScaledVector(side,1.1+10*clear+16*back).addScaledVector(up,2.9+4*clear+12*back)
 // The torpedo rides low in the frame with its target just above it.
 const ahead=(1-clear)*(1-back)
 const aim=p.clone().addScaledVector(axis,26*ahead).addScaledVector(up,-1.3*ahead)
 shot(eye,aim,50)
 const flak=group.effects.some(e=>e.defense&&e.launch===round.born)
 if(round.enemy){
  const title=run.end==null?flak?'Concordia point defense':'Incoming torpedo':run.stopped?'Torpedo destroyed':'Torpedo impact'
  return {combat:true,attacker:'grikath',torpedo:true,focus:-1,escort:'Carrier defense  ·  '+title}
 }
 const title=run.end==null?flak?'Kilrathi point defense':'Torpedo away':run.stopped?'Broadsword torpedo destroyed':'Torpedo hit'
 const pilot=round.bomber??group.pilot??-1
 return {combat:true,strike:true,torpedo:true,focus:pilot,escort:title+'  ·  '+group.ships[round.target].name.split(' / ')[0]}
}

// The winners come home down the deck: first with them, the ship growing ahead,
// then from the roof of the bridge as they roll past overhead.
// Two big ships trading heavy fire, from over Concordia's far shoulder.
const gunnery=230
function gunneryShot(s,groups,t,shot){
 for(const group of groups){
  const g=group.gunnery,b=group.ships[g?.enemy],age=t-g?.tick
  if(!b||!(age<gunnery)||b.gone||b.destroyed)continue
  // Every other time from behind the enemy, with the rounds going in.
  const back=g.n%2===1,[p,q]=back?[b,s]:[s,b]
  const from=new Vector3(p.x,p.y??0,p.z),to=new Vector3(q.x,q.y??0,q.z),line=to.clone().sub(from).setY(0).normalize()
  const across=new Vector3(-line.z,0,line.x),nose=new Vector3(Math.sin(p.h*Math.PI/180),0,-Math.cos(p.h*Math.PI/180)),k=back?Math.max(.45,b.length/435):1
  // Stand toward the stern, so that the deck leads the eye to the enemy.
  const side=across.dot(nose)>0?-1:1,u=age/gunnery
  const eye=from.clone().addScaledVector(line,-190*k).addScaledVector(across,side*(185-50*u)*k)
  eye.y+=(105-18*u)*k
  shot(eye,from.clone().lerp(to,.55),50)
  return {combat:true,focus:-1,gunnery:true,escort:titleOf(s,group)+'  ·  Trading fire with '+b.name.split(' / ')[0]}
 }
}
function flypastShot(s,craft,{raw}){
 const f=s.flypast,a=craft[f.lead],b=craft[f.lead^1],ahead=facing(s,0),right=new Vector3().crossVectors(ahead,up)
 const local=(x,y,z)=>point(s).addScaledVector(right,x).addScaledVector(up,y).addScaledVector(ahead,-z)
 const z=-point(a).sub(point(s)).dot(ahead),cut={focus:a.i,combat:true,flypast:true,escort:names[a.i>>1]+' flight  ·  Flyby'}
 if(z<-520){
  const mid=point(a),back=facing(a,.1)
  raw(mid.clone().addScaledVector(back,-19).addScaledVector(up,5.5).addScaledVector(right,-5),mid.clone().addScaledVector(right,1).addScaledVector(back,60),40)
  return cut
 }
 const eye=local(-30,52,96),mid=point(a).lerp(point(b),.4)
 // Hold the line of the deck in the picture until they are nearly overhead.
 const near=MathUtils.smoothstep(z,-330,-60)
 raw(eye,mid.lerp(local(0,30,-150),.3*(1-near)),44)
 return cut
}

// The Phase-Transit Cannon: the ship swings onto her target, the battle goes
// on while it charges, then the bow lights up and the lens goes with the bolt.
function cannonShot(s,groups,aspect,{raw},shot){
 const cut=(title,b)=>({combat:true,strike:true,cannon:true,focus:-1,escort:'Phase-Transit Cannon  ·  '+title+'  ·  '+cannonName(b)})
 for(const group of groups){
  const e=group.effects.find(e=>e.ptc)
  if(!e)continue
  const from=new Vector3().fromArray(e.from),to=new Vector3().fromArray(e.to),b=group.ships[e.target]
  const axis=to.clone().sub(from),flown=e.duration-e.life,k=flown/e.duration,length=axis.length()
  axis.normalize()
  const side=new Vector3().crossVectors(axis,up).normalize(),p=from.clone().addScaledVector(axis,length*k)
  if(flown<16){
   // Stand off the bow for the muzzle blast.
   const eye=from.clone().addScaledVector(axis,120).addScaledVector(side,95).addScaledVector(up,-24)
   shot(eye,from.clone().addScaledVector(axis,18),58)
  }else{
   // Fall behind near the end, with room for what is coming.
   const late=MathUtils.smoothstep(k,.55,1),back=Math.min(70+b.length*1.5*late,length*k+60)
   raw(p.clone().addScaledVector(axis,-back).addScaledVector(side,22+b.length*.35*late).addScaledVector(up,14+b.length*.2*late),
    p.clone().addScaledVector(axis,90),50)
  }
  return cut('Fired',b)
 }
 const aim=aimed(s),u=charged(s)
 if(!aim||!u&&s.sectorTick-s.ptc.since>300)return
 const bow=new Vector3().fromArray(muzzle(s)),to=point(aim.b),axis=to.clone().sub(bow).normalize(),side=new Vector3().crossVectors(axis,up).normalize()
 if(u<.24){
  // Over the stern: the long deck comes round onto the enemy.
  const eye=point(s).addScaledVector(facing(s,0),-330).addScaledVector(new Vector3().crossVectors(facing(s,0),up),70).addScaledVector(up,118)
  shot(eye,eye.clone().add(point(s).addScaledVector(facing(s,0),190).sub(eye).normalize().lerp(to.clone().sub(eye).normalize(),.45)),48)
  return cut('Coming onto target',aim.b)
 }
 if(u<.66)return
 const close=MathUtils.smoothstep(u,.66,1),ahead=facing(s,0)
 const eye=bow.clone().addScaledVector(ahead,185-75*close).addScaledVector(new Vector3().crossVectors(ahead,up),105-40*close).addScaledVector(up,-34+10*close)
 shot(eye,bow.clone().addScaledVector(ahead,10),46)
 return cut('Charging '+Math.floor(u*100)+'%',aim.b)
}

// Now and then a whole missile's flight, WC2's F8 view: just behind the motor,
// the target ahead, through the chaff and into the burst.
function missileShot(m,groups,craft,t,aspect,shot){
 let run=m.missile
 if(run&&(run.end!=null&&t-run.end>=46||!run.group.effects))run=m.missile=null
 const aimAt=(group,key)=>typeof key==='number'?group.ships[key]:typeof key==='string'&&key.startsWith('pilot')?craft[+key.slice(5)]:null
 if(!run)for(const group of groups){
  // Only one that has a fair chance: guided, with its target ahead.
  const e=group.effects.find(e=>{
   const b=e.missile&&e.missile!=='DF'&&e.life>e.duration*.8&&e.born%5<3&&aimAt(group,e.target)
   if(!b||b.gone||b.doom!=null)return false
   const to=point(b).sub(new Vector3().fromArray(e.to)),d=to.length()
   return d>90&&d<520&&to.dot(new Vector3().fromArray(e.v).normalize())>.8*d
  })
  if(!e)continue
  run=m.missile={e,group,at:null,end:null};break
 }
 if(!run)return
 const {e,group}=run,b=aimAt(group,e.target),way=new Vector3().fromArray(e.v).normalize()
 if(run.end==null&&!group.effects.includes(e)){
  const over=group.effects.find(o=>o.burst&&t-o.born<4&&new Vector3().fromArray(o.to).distanceTo(new Vector3().fromArray(e.to))<45)
  if(!over){m.missile=null;return}
  run.end=t;run.at=over.to
 }
 // It has overshot and will not get round again in time.
 if(run.end==null&&b){
  const to=point(b).sub(new Vector3().fromArray(e.to))
  run.wide=to.normalize().dot(way)<.1?(run.wide??t):null
  if(run.wide!=null&&t-run.wide>30){m.missile=null;return}
 }
 const p=new Vector3().fromArray(run.at??e.to),side=new Vector3().crossVectors(way,up).normalize()
 const flown=e.duration-e.life,near=MathUtils.smoothstep(flown,4,40),after=run.end==null?0:MathUtils.smoothstep(t-run.end,0,30)
 const eye=p.clone().addScaledVector(way,-(20-4*near)-26*after).addScaledVector(side,(run.e.born%2?1:-1)*(7-2.5*near)+6*after).addScaledVector(up,4.6-.8*near+5*after)
 const look=p.clone().addScaledVector(way,20)
 // Keep the quarry in the picture while the missile curves after it.
 if(b&&!after){
  const to=point(b).sub(eye),d=to.length(),k=MathUtils.smoothstep(to.normalize().dot(way),.2,.8)
  look.copy(eye).add(p.clone().addScaledVector(way,8).sub(eye).normalize().lerp(to,.5*k).multiplyScalar(Math.max(20,d*.5)))
 }else if(after)look.copy(p)
 shot(eye,look,52)
 const who=b?.hostile?b.name.split(' / ')[0]:b?.pilot?.callsign??'target'
 return {combat:true,missile:true,group,focus:-1,escort:e.enemy?'Missile inbound  ·  '+who:(craft[e.by]?.pilot.callsign??'Flight')+'  ·  Missile away  ·  '+who}
}

function grikathShot(s,craft,group,aspect,shot){
 const cut=(title,focus=-1)=>({combat:true,attacker:'grikath',focus,escort:'Carrier defense  ·  '+title})
 if(withdrawing(group,raidAge(s,group)))return
 const bombers=group.ships.filter(a=>a.run&&!a.gone&&a.doom==null&&distance(a,s)<1450)
 const bomber=nearest(bombers.filter(a=>!a.run.breaking),s)??nearest(bombers,s)
 if(!bomber)return
 // Follow the fighter being driven off even after it drops the bomber
 // as its target. Torpedo flight and point defense still take precedence.
 const response=craft.find(a=>{
  const fire=group.counterfire?.[a.i]
  return fire?.until>s.sectorTick&&a.mode==='patrol'&&!group.ships[fire.enemy].gone
 })
 if(response){
  const guard=group.ships[group.counterfire[response.i].enemy]
  frame(response,guard,9,1,aspect,shot)
  return cut(names[response.i>>1]+' turning on '+guard.name.split(' / ')[0],response.i)
 }
 const fight=group.screenFight
 if(fight){
  const guard=group.ships[fight.escort],victim=craft[fight.pilot]
  const phase=(s.sectorTick-fight.since)%360
  if(!guard.gone&&victim.mode==='patrol'&&phase<120){
   frame(guard,victim,guard.length,-1,aspect,shot)
   return cut(guard.name+' covering Grikath',victim.i)
  }
  if(phase<240){
   frame(victim,group.ships[fight.bomber],9,1,aspect,shot)
   return cut(names[victim.i>>1]+' intercepting Grikath',victim.i)
  }
 }
 const intercept=group.interceptor
 const pilot=craft[intercept?.pilot]
 if(pilot&&intercept.tick===s.sectorTick&&(bomber.run.lock<60||bomber.run.breaking)){
  frame(pilot,group.ships[intercept.enemy],9,1,aspect,shot)
  return cut(names[pilot.i>>1]+' intercepting Grikath',pilot.i)
 }
 frame(bomber,s,bomber.length,-1,aspect,shot)
 return cut(bomber.run.breaking?'Grikath breakaway':bomber.run.lock?
  'Grikath lock '+Math.min(100,Math.floor(bomber.run.lock*100/90))+'%':'Grikath attack run')
}

function strikeShot(s,craft,group,aspect,shot){
 const target=group.ships.find(a=>a.capital&&!a.gone)
 if(!target||!s.strike)return
 const cut=(a,title)=>({focus:a.i,combat:true,strike:true,escort:title+'  ·  '+target.name.split(' / ')[0]})
 const bombers=s.strike.bombers.map(i=>craft[i]).filter(a=>a.mission==='patrol')
 const duel=group.duel
 if(duel){
  const enemy=group.ships[duel.enemy],bomber=craft[duel.bomber],cover=craft[duel.escort]
  const phase=(s.sectorTick-duel.since)%420
  if(phase<120){
   frame(enemy,bomber,enemy.length,-1,aspect,shot)
   return cut(bomber,enemy.name.split(' / ')[0]+' intercepting Broadsword')
  }
  if(cover&&phase<240){
   frame(cover,enemy,9,1,aspect,shot)
   return cut(cover,names[cover.i>>1]+' covering Broadsword')
  }
 }
 const active=bombers.find(a=>a.mode==='launch')
 if(active){
  // Let the normal deck sequence handle taxi and catapult clearance.
  return
 }
 const flying=bombers.filter(a=>a.mode==='patrol'&&!a.battle?.disabled)
 const a=flying.sort((a,b)=>(b.run?.lock??0)-(a.run?.lock??0)||
  Number(!!a.run?.breaking)-Number(!!b.run?.breaking)||distance(a,target)-distance(b,target))[0]
 if(!a)return
 if(a.run?.breaking){
  const h=a.h*Math.PI/180,center=point(a)
  shot(center.clone().add(new Vector3(23*Math.cos(h),8,23*Math.sin(h))),center,42)
  return cut(a,'Broadsword breakaway')
 }
 const escort=s.strike.members.map(i=>craft[i]).find(f=>f.type!==4&&f.mode==='patrol'&&distance(f,a)<240)
 if(escort&&!a.run?.lock&&Math.floor((s.sectorTick-s.strike.start)/180)%3===1){
  frame(escort,a,9,1,aspect,shot)
  return cut(escort,'Fighter escort')
 }
 frame(a,target,12,1,aspect,shot)
 return cut(a,a.run?.lock?'Torpedo lock '+Math.min(100,Math.floor(a.run.lock*100/90))+'%':'Broadsword attack run')
}

// All timing comes from the fixed-tick encounter, so a pause, a reload or
// switching away from Director cannot reset the cut or consume a sim event.
export function combatShot(s,craft,aspect,raw){
 if(s.jump?.phase==='jump')return
 const m=recall(s),t=s.sectorTick
 // Fights now wind around the big ships, so keep the lens outside every hull.
 // The torpedo camera flies right up to the plating and skips this.
 let field
 const shot=(eye,target,fov)=>{
  field??=hulls(s)
  keepOut(eye,field,4,1e4)
  raw(eye,target,fov)
 }
 shot.raw=raw
 const groups=[s.skirmish,s.raid].filter(g=>g?.system===s.system)
 // The last stand of the ship in the story comes first, once a torpedo has run its
 // course.
 const ending=()=>{
  for(const group of groups){
   // A big ship going down is the event of the battle.
   const giant=group.ships.find(a=>a.capital&&(a.doom!=null||a.destroyed&&t-a.lostAt<mourned(a)))
   const f=giant?{shot:'doom',side:1}:group.focus,b=giant??group.ships[f?.enemy]
   const last=f?.shot==='last'||f?.shot==='doom'&&f.was==='last'
   if(!b||f.shot!=='doom'&&!last||f.shot==='doom'&&b.doom==null&&!b.destroyed)continue
   if(b.destroyed&&!(t-b.lostAt<mourned(b)))continue
   const blast=b.destroyed?{to:[b.x,b.y,b.z],drift:[b.vx??0,b.vy??0,b.vz??0].map(v=>v*.3),duration:t-b.lostAt,life:0}:null
   const ace=craft[f.fighter]?.mode==='patrol'?craft[f.fighter]:null
   if(last)lastShot(f,b,blast,ace,t,aspect,shot)
   else doomShot(b,blast,t,f.side,aspect,shot)
   const caption=titleOf(s,group)
   return {combat:true,focus:-1,escort:caption+'  ·  '+b.name.split(' / ')[0]+(blast?' destroyed':b.doom!=null?' hit':''),shot:last?'last':'doom',
    ...blast?{destruction:true}:b.doom!=null?{dying:true}:{}}
  }
 }
 if(s.flypast?.stage==='run')return flypastShot(s,craft,shot)
 const cannon=s.ptc&&cannonShot(s,groups,aspect,shot,shot)
 if(cannon)return cannon
 const riding=m.torpedo&&torpedoShot(m,s,craft,t,shot)
 if(riding)return riding
 const last=ending()
 if(last)return last
 const ride=torpedoShot(m,s,craft,t,shot)
 if(ride)return ride
 const missile=missileShot(m,groups,craft,t,aspect,shot)
 if(missile){missile.escort=titleOf(s,missile.group)+'  ·  '+missile.escort;delete missile.group;return missile}
 for(const group of [s.skirmish,s.raid]){
  const fire=group?.turretShot
  if(!fire||group.system!==s.system||group.done||t-fire.tick>=78)continue
  const enemy=group.ships[fire.enemy],pilot=craft[fire.fighter]
  if(enemy.gone||enemy.destroyed||enemy.doom!=null||pilot.mode!=='patrol'||pilot.battle?.disabled)continue
  const [gunner,target]=fire.hostile?[enemy,pilot]:[pilot,enemy]
  frame(gunner,target,gunner.length??7,fire.mount==='port'?-1:1,aspect,shot)
  const name=fire.hostile?'Grikath':'Broadsword'
  return {combat:true,turret:true,focus:pilot.i,escort:name+' '+fire.mount+' turret  ·  Defensive fire'}
 }
 if(!groups.some(g=>g.duel)){
  const guns=gunneryShot(s,groups,t,shot)
  if(guns)return guns
 }
 if(s.raid?.system===s.system&&s.raid.ships.some(a=>a.run)){
  const defense=grikathShot(s,craft,s.raid,aspect,shot)
  if(defense)return defense
 }
 for(const group of [s.skirmish,s.raid]){
  if(!group||group.system!==s.system)continue
  const mission=group===s.skirmish
  const salvo=group.exchange,elapsed=salvo?(t-salvo.tick)/60:Infinity
  // A lost transport takes over the picture.
  const blast=group.effects.findLast(e=>e.blast>=70&&!group.ships.some(a=>a.name===e.name))
  const wreck=blast??group.effects.findLast(e=>e.blast)
  const live=group.ships.filter(a=>!a.gone)
  if(!live.length&&!wreck)continue
  if(group.strike&&!blast){
   const attack=strikeShot(s,craft,group,aspect,shot)
   if(attack)return attack
   if(s.strike?.bombers.some(i=>craft[i].mode==='launch'))return
  }
  if(!mission){
   if(withdrawing(group,raidAge(s,group))&&!wreck)continue
   if(group.pilot==null&&elapsed>3&&!wreck&&!live.some(a=>distance(a,s)<1250))continue
  }
  // A lone survivor has been on screen long enough.
  if(group.aside>t&&!wreck)continue
  const route=mission?s.routes?.find(r=>r.start===group.route):null
  const victim=group.escort?traffic(s):null
  const selected=group.ships[salvo?.enemy]??(!mission&&live.length?nearest(live,craft[group.pilot]??s):group.ships[0])
  const enemy=!selected.gone?selected:nearest(live,selected)
  // If the attack shifts to the other flank, cut to that escort. A pan
  // across both transports would spend the shot looking at empty space.
  const impact=wreck&&new Vector3().fromArray(wreck.to)
  const flank=enemy?.victim??(impact&&group.ships.find(a=>distance(a,impact)<1)?.victim)
  const changeSide=group.escort&&flank!=null&&flank!==selected.victim
  const target=changeSide?(enemy??new Vector3().fromArray(wreck.to)):aim(group,live,selected,wreck)
  const team=route?.team
  const pilots=craft.filter(a=>a.mode==='patrol'&&(mission?team===(a.i>>1):a.intercept))
  const firing=craft[salvo?.fighter??group.pilot]
  const pilot=pilots.find(a=>a.i%2===flank)??(firing?.mode==='patrol'?firing:pilots[0])
  const transport=victim?.[(flank??selected.victim??0)+1]
  const friend=pilot??transport??s
  const start=mission?group.start:group.spawnTick??group.contactTick??salvo?.tick??t
  const age=(t-start)/60
  const caption=titleOf(s,group)
  const subject=pilot?names[pilot.i>>1]+' flight':transport?.name??'TCS Concordia'
  const cut={combat:true,escort:caption+'  ·  '+subject,focus:pilot?.i??-1}
  // Stay at the kill site through the flash and breakup, even when
  // another fighter takes over as the current target.
  if(blast?.name){
   const u=1-blast.life/blast.duration
   const h=blast.h*Math.PI/180+1.12+.32*u
   const eye=new Vector3(Math.sin(h),.34,-Math.cos(h))
   shot(eye.multiplyScalar((1.96+u*.88)*blast.blast).add(impact),impact,43)
   return {...cut,destruction:true,escort:caption+'  ·  '+blast.name.split(' / ')[0]+' destroyed'}
  }
  // The wing comes in as one formation: look back at all of it from ahead of
  // the leader, then join your own flight on its way to meet it.
  const fighters=live.filter(a=>!a.capital&&a.type!=='grikath'&&a.doom==null),leader=fighters[0]
  const wing=fighters.filter(a=>distance(a,leader)<320)
  if((group.split==null||t-group.split<66)&&leader&&wing.length>1&&!(group.spawnTick!=null&&live.some(a=>a.capital)&&age<1.6)&&distance(leader,s)<2600){
   const met=pilot&&distance(pilot,leader)<1500
   // Keep the shot that was running when the wing breaks up.
   const since=((group.split??t)-start)/60-2.6
   if(met&&since>0&&Math.floor(since/3.2)%2===0){
    chaseShot(pilot,leader,shot,1)
    return cut
   }
   const mid=wing.reduce((c,a)=>c.add(point(a)),new Vector3()).divideScalar(wing.length)
   const width=Math.max(...wing.map(a=>point(a).distanceTo(mid)))
   const h=leader.h*Math.PI/180+.62+.05*age,out=(width*1.9+leader.length*2.4+10)*Math.max(1,1.4/aspect)
   shot(mid.clone().add(new Vector3(Math.sin(h)*out,out*.24,-Math.cos(h)*out)),mid,42)
   cut.escort=caption+'  ·  '+leader.name.split(' / ')[0].replace(/ \d+$/,'')+' wing'
   cut.attacker=leader.type
   return cut
  }
  // Then the story of one fight.
  const f=group.focus,foe=group.ships[f?.enemy]
  if(foe&&!foe.gone&&f.shot!=='doom'&&f.shot!=='last'){
   const ace=craft[f.fighter]?.mode==='patrol'?craft[f.fighter]:null
   const other=ace??transport??s
   const who=ace?names[ace.i>>1]+' flight':foe.name.split(' / ')[0]
   const kind=!ace&&f.shot!=='wide'?'foe':f.shot
   cut.focus=ace?.i??-1
   cut.escort=caption+'  ·  '+(kind==='foe'||kind==='front'?foe.name.split(' / ')[0]:who)
   if(kind==='chase')chaseShot(ace,foe,shot,f.side)
   else if(kind==='foe')chaseShot(foe,other,shot,f.side)
   else if(kind==='front')frontShot(foe,ace,shot,f.side)
   else if(kind==='escape')frontShot(ace,foe,shot,f.side)
   else wideShot(foe,other,f,t,aspect,shot)
   cut.shot=kind
   return cut
  }
  // Show the actual attacker on approach, before changing to the
  // attack axis. At weapons range a fighter can be just a few pixels.
  const reveal=group.escort?age-1.6:age
  const flagship=group.spawnTick!=null&&live.find(a=>a.capital)
  if(flagship&&age<1.6){
   frame(flagship,friend,flagship.length,-1,aspect,shot)
   cut.escort=caption+'  ·  '+flagship.name.split(' / ')[0]
   cut.attacker=flagship.type
  }else if(enemy&&!enemy.capital&&reveal>=0&&reveal<2.6){
   const h=enemy.h*Math.PI/180+.85+.35*reveal
   const center=point(enemy)
   const eye=new Vector3(Math.sin(h),.34,-Math.cos(h))
   shot(eye.multiplyScalar(enemy.length*2.15).add(center),center,37)
   cut.escort=caption+'  ·  '+enemy.name.split(' / ')[0]
   cut.attacker=enemy.type
  }else if(transport&&!transport.gone&&age<1.6){
   frame(transport,target,125,1,aspect,shot)
  }else if(enemy&&!enemy.capital&&friend===s&&salvo&&salvo.pass%4!==3){
   // Raiders are specks beside the carrier. Fly with the one under fire and
   // keep Concordia behind it, with a wide view now and then.
   frame(enemy,s,enemy.length,-1,aspect,shot)
  }else if(enemy&&((!mission&&!salvo)||salvo?.pass%2===1)&&(friend!==s||distance(enemy,s)>310)){
   frame(enemy,friend,enemy.length,-1,aspect,shot)
  }else{
   frame(friend,target,friend===s?280:friend===transport?125:8,1,aspect,shot)
  }
  return cut
 }
}
