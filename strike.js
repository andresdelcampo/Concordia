import {pair,ready} from './patrol.js'
import {routeFor} from './missions.js'
import {crewFlight} from './command-watch.js'
import {history} from './storage.js'
import {detection} from './reactor.js'
import {raidAge,withdrawing} from './warband.js'

// A temporary deck assignment exchanges real serial numbers with the hold.
// Leave the selected loadout and every other flight's posts intact.
function exchange(s,a,index){
 const frame=s.ops.hold[index]
 s.ops.hold[index]=a.frame
 a.frame.location='hold'
 a.frame.status='Stored'
 a.frame=frame
 a.type=frame.type
 frame.location='stand/'+a.stand
 frame.status='Ready'
 a.pilot.assignment=frame.id
 history(a.pilot,{tick:s.sectorTick,assigned:frame.id})
}

// Can Broadswords follow if this flight finds a capital ship?
export function bombersReady(s,craft){
 const idle=pair=>pair.every(a=>ready(a)&&!a.deck.prep&&a.mission==='recover'&&!a.stowed&&a.frame.condition>=80)
 const teams=[0,1,2].map(n=>pair(craft,n)).filter(idle)
 return !s.strike&&teams.length>1&&(teams.some(t=>t.some(a=>a.type===4))||
  s.ops.loadout==='standard'&&s.ops.hold.filter(f=>f.type===4&&f.condition>=80).length>1)
}
// Only a Broadsword carries a tractor beam. One comes up from the hold for the
// lead when the flight has none. Without a team, says whether one can be had.
export function borrowBomber(s,craft,team){
 const index=s.ops.hold.findIndex(f=>f.type===4&&f.condition>=80)
 if(team==null)return index>=0||craft.some(a=>a.type===4&&ready(a)&&a.frame.condition>=80)
 const flight=pair(craft,team)
 if(index<0||flight.some(a=>a.type===4))return
 flight[0].stowed=flight[0].frame.id
 exchange(s,flight[0],index)
}
const strikeGroup=s=>[s.skirmish,s.raid].find(g=>g?.strike&&!g.done)
export function coordinateStrike(s,craft,assign,emit){
 const t=s.sectorTick
 for(const a of craft)if(a.stowed&&ready(a)&&!a.deck.prep&&a.mission==='recover'){
  exchange(s,a,s.ops.hold.findIndex(f=>f.id===a.stowed))
  delete a.stowed
 }
 const active=s.strike
 if(active){
  const g=strikeGroup(s)
  const bombers=active.bombers.map(i=>craft[i])
  if(!s.jump&&g&&t-active.start<100*60&&g.ships.some(a=>a.capital&&!a.gone)&&
     (g.effects.some(e=>e.bomber!=null)||
      bombers.some(a=>a.mission==='patrol'&&!a.fault&&!a.battle?.disabled&&(a.battle?.torps??4)>0)))return
  for(const i of active.launched)assign(craft[i],'recover')
  for(const i of active.members)delete craft[i].run
  if(g){delete g.strike;g.strikeEnded=true}
  delete s.strike
  return
 }
 if(s.jump||s.ops.incident||s.ops.move)return
 const g=[s.skirmish,s.raid].find(g=>g&&!g.done&&!g.strikeEnded&&
  (g===s.skirmish||!withdrawing(g,raidAge(s,g)))&&g.ships.some(a=>a.capital&&!a.gone&&
   (a.local||g.spawnTick!=null||Math.hypot(a.x-s.x,a.z-s.z)<=detection(s))))
 if(!g)return
 const idle=a=>ready(a)&&!a.deck.prep&&a.mission==='recover'&&a.frame.id!==s.command?.repair
 const teams=[0,1,2].map(n=>pair(craft,n)).filter(team=>team.every(a=>!routeFor(s,a)&&
  (idle(a)||a.mission==='patrol'&&!a.fault&&!a.battle?.disabled&&a.mode!=='away'&&a.frame)))
 let flights=teams.filter(team=>team.some(a=>a.type===4)).slice(0,2)
 const borrow=!flights.length&&s.ops.loadout==='standard'
 if(borrow){
  const idlePair=teams.findLast(team=>team.every(idle))
  if(!idlePair||s.ops.hold.filter(f=>f.type===4&&f.condition>=80).length<2)return
  flights=[idlePair]
 }
 if(!flights.length)return
 if(flights.length===1){
  const cover=teams.find(team=>team!==flights[0]&&team.every(a=>a.mission==='patrol'))??
   teams.find(team=>team!==flights[0])
  if(!cover)return
  flights.push(cover)
 }
 for(const team of flights)if(team.every(idle)&&!crewFlight(s,craft,[team[0].i>>1],t,'defense'))return
 if(borrow)for(const a of flights[0]){
  a.stowed=a.frame.id
  exchange(s,a,s.ops.hold.findIndex(f=>f.type===4&&f.condition>=80))
 }
 const members=flights.flat(),launched=members.filter(idle)
 for(const a of launched)assign(a,'patrol')
 g.strike=true
 s.strike={start:t,members:members.map(a=>a.i),launched:launched.map(a=>a.i),
  bombers:members.filter(a=>a.type===4).map(a=>a.i)}
 emit('scramble',s.id)
}
// Reinforce the carrier only. Never pull a patrol off a nav or convoy route.
export function coordinateIntercept(s,craft,assign,emit){
 const raid=s.raid
 const inbound=raid&&!s.jump&&!withdrawing(raid,raidAge(s,raid))&&
  raid.ships.some(a=>a.type==='grikath'&&!a.gone&&a.run?.torps!==0)
 if(s.interceptors!=null&&(!inbound||!raid.scrambled)){
  for(const a of pair(craft,s.interceptors))assign(a,'recover')
  delete s.interceptors
 }
 if(!inbound||raid.scrambled||s.watch||s.ops.incident||s.ops.move)return
 if(craft.some(a=>a.type!==4&&a.mission==='patrol'&&!a.battle?.disabled&&!a.fault&&
   !routeFor(s,a)&&!s.strike?.members.includes(a.i)))return
 for(const team of [0,1,2]){
  const flight=pair(craft,team)
  if(!flight.every(a=>a.type!==4&&a.mission==='recover'&&ready(a)&&!a.deck.prep&&
     !routeFor(s,a)&&a.frame.id!==s.command?.repair))continue
  if(!crewFlight(s,craft,[team],s.sectorTick,'defense'))continue
  for(const a of flight)assign(a,'patrol')
  raid.scrambled=true
  s.interceptors=team
  emit('interceptBombers',flight[0].id)
  break
 }
}
