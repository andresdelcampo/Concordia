import {Vector3,MathUtils} from 'three'
import {traffic} from './traffic.js'
import {names} from './patrol.js'
import {hulls,keepOut} from './avoid.js'
import {raidAge,withdrawing} from './warband.js'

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

function batteryShot(ship,burst,stopped,{raw:shot}){
 if(burst){
  const muzzle=new Vector3().fromArray(burst.from),end=new Vector3().fromArray(burst.to)
  const axis=end.clone().sub(muzzle).normalize()
  const side=new Vector3().crossVectors(axis,up).normalize()
  const p=muzzle.clone().lerp(end,1-burst.life/burst.duration)
  const eye=p.clone().addScaledVector(axis,-19).addScaledVector(side,11).addScaledVector(up,muzzle.y<ship.y?-10:10)
  if(ship.hostile){
   // Look across the line of fire, keeping the firing hull behind the flak.
   eye.copy(p).addScaledVector(axis,39).addScaledVector(side,42).addScaledVector(up,16)
  }
  shot(eye,p.lerp(end,.08),49)
 }else{
  const center=new Vector3().fromArray(stopped.to)
  const axis=center.clone().sub(point(ship)).normalize()
  const side=new Vector3().crossVectors(axis,up).normalize()
  const eye=center.clone().addScaledVector(axis,70).addScaledVector(side,28).addScaledVector(up,19)
  shot(eye,center,41)
 }
}

function grikathShot(s,craft,group,aspect,shot){
 const incoming=group.effects.find(e=>e.grikath!=null)
 const impact=group.effects.findLast(e=>e.impact)
 const burst=group.effects.find(e=>e.defense&&!e.enemy)
 const stopped=group.effects.findLast(e=>e.stoppedBlast&&e.defender==null)
 const cut=(title,focus=-1)=>({combat:true,attacker:'grikath',focus,escort:'Carrier defense  ·  '+title})
 if((burst||stopped)&&!impact){
  batteryShot(s,burst,stopped,shot)
  return cut(burst?'Concordia point defense':'Torpedo destroyed')
 }
 if(impact||incoming){
  const e=impact??incoming
  const end=new Vector3().fromArray(e.to),from=new Vector3().fromArray(e.from)
  const axis=from.clone().sub(end).normalize(),side=new Vector3().crossVectors(axis,up).normalize()
  if(impact){
   shot(end.clone().addScaledVector(axis,135).addScaledVector(side,95).addScaledVector(up,65),end,47)
   return cut('Torpedo impact')
  }
  const p=from.lerp(end,1-e.life/e.duration)
  shot(p.clone().addScaledVector(axis,42).addScaledVector(side,15).addScaledVector(up,12),p.lerp(end,.06),46)
  return cut('Incoming torpedo')
 }
 if(withdrawing(group,raidAge(s,group)))return
 const bombers=group.ships.filter(a=>a.run&&!a.gone&&distance(a,s)<1450)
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
 const torpedo=group.effects.find(e=>e.bomber!=null)
 if(torpedo){
  const a=craft[torpedo.bomber],h=torpedo.h*Math.PI/180
  const p=new Vector3().fromArray(torpedo.from).lerp(new Vector3().fromArray(torpedo.to),1-torpedo.life/torpedo.duration)
  const eye=p.clone().add(new Vector3(15*Math.cos(h)-26*Math.sin(h),8,15*Math.sin(h)+26*Math.cos(h)))
  shot(eye,p.lerp(point(group.ships[torpedo.target]),.08),45)
  return cut(a,'Torpedo away')
 }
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
 // Fights now wind around the big ships, so keep the lens outside every hull.
 // Turret shots sit close to the plating on purpose and skip this.
 let field
 const shot=(eye,target,fov)=>{
  field??=hulls(s)
  keepOut(eye,field,4,1e4)
  raw(eye,target,fov)
 }
 shot.raw=raw
 if(s.jump?.phase==='jump')return
 const t=s.sectorTick
 for(const group of [s.skirmish,s.raid]){
  if(!group||group.system!==s.system)continue
  const burst=group.effects.find(e=>e.defense&&e.enemy)
  const stopped=group.effects.findLast(e=>e.stoppedBlast&&e.defender!=null)
  const action=burst??stopped
  if(!action)continue
  const ship=group.ships[action.defender]
  if(ship.gone)continue
  batteryShot(ship,burst,stopped,shot)
  const title=burst?'Kilrathi point defense':'Broadsword torpedo destroyed'
  return {combat:true,strike:true,focus:action.source,escort:title+'  ·  '+ship.name.split(' / ')[0]}
 }
 for(const group of [s.skirmish,s.raid]){
  const fire=group?.turretShot
  if(!fire||group.system!==s.system||group.done||t-fire.tick>=78)continue
  if(group.effects.some(e=>e.impact||e.blast||e.torpedo||e.defense||e.stoppedBlast))continue
  const enemy=group.ships[fire.enemy],pilot=craft[fire.fighter]
  if(enemy.gone||enemy.destroyed||pilot.mode!=='patrol'||pilot.battle?.disabled)continue
  const [gunner,target]=fire.hostile?[enemy,pilot]:[pilot,enemy]
  frame(gunner,target,gunner.length??7,fire.mount==='port'?-1:1,aspect,shot)
  const name=fire.hostile?'Grikath':'Broadsword'
  return {combat:true,turret:true,focus:pilot.i,escort:name+' '+fire.mount+' turret  ·  Defensive fire'}
 }
 if(s.raid?.system===s.system&&s.raid.ships.some(a=>a.run)){
  const urgent=s.raid.effects.some(e=>e.impact||e.stoppedBlast||e.grikath!=null)
  if(urgent||!s.raid.effects.some(e=>e.blast||e.bomber!=null)){
   const defense=grikathShot(s,craft,s.raid,aspect,shot)
   if(defense)return defense
  }
 }
 for(const group of [s.skirmish,s.raid]){
  if(!group||group.system!==s.system)continue
  const mission=group===s.skirmish
  const salvo=group.exchange,elapsed=salvo?(t-salvo.tick)/60:Infinity
  const blast=group.effects.findLast(e=>e.blast)
  const live=group.ships.filter(a=>!a.gone)
  if(!live.length&&!blast)continue
  if(group.strike&&(!blast||group.effects.some(e=>e.bomber!=null))){
   const attack=strikeShot(s,craft,group,aspect,shot)
   if(attack)return attack
   if(s.strike?.bombers.some(i=>craft[i].mode==='launch'))return
  }
  if(!mission){
   if(withdrawing(group,raidAge(s,group))&&!blast)continue
   if(group.pilot==null&&elapsed>3&&!blast&&!live.some(a=>distance(a,s)<1250))continue
  }
  const route=mission?s.routes?.find(r=>r.start===group.route):null
  const victim=group.escort?traffic(s):null
  const selected=group.ships[salvo?.enemy]??(!mission&&live.length?nearest(live,craft[group.pilot]??s):group.ships[0])
  const enemy=!selected.gone?selected:nearest(live,selected)
  // If the attack shifts to the other flank, cut to that escort. A pan
  // across both transports would spend the shot looking at empty space.
  const impact=blast&&new Vector3().fromArray(blast.to)
  const flank=enemy?.victim??(impact&&group.ships.find(a=>distance(a,impact)<1)?.victim)
  const changeSide=group.escort&&flank!=null&&flank!==selected.victim
  const target=changeSide?(enemy??new Vector3().fromArray(blast.to)):aim(group,live,selected,blast)
  const team=route?.team
  const pilots=craft.filter(a=>a.mode==='patrol'&&(mission?team===(a.i>>1):a.intercept))
  const firing=craft[salvo?.fighter??group.pilot]
  const pilot=pilots.find(a=>a.i%2===flank)??(firing?.mode==='patrol'?firing:pilots[0])
  const transport=victim?.[(flank??selected.victim??0)+1]
  const friend=pilot??transport??s
  const start=mission?group.start:group.spawnTick??group.contactTick??salvo?.tick??t
  const age=(t-start)/60
  const caption=group.escort?'Convoy defense':mission?'Nav '+((route?.leg??group.nav-1)+1)+' intercept':'Carrier defense'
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
  }else if(enemy&&((!mission&&!salvo)||salvo?.pass%2===1)&&(friend!==s||distance(enemy,s)>310)){
   frame(enemy,friend,enemy.length,-1,aspect,shot)
  }else{
   frame(friend,target,friend===s?280:friend===transport?125:8,1,aspect,shot)
  }
  return cut
 }
}
