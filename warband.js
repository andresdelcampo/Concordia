import {jumpTime,jumpAt} from './traffic.js'
import {detection} from './reactor.js'
import {encounters,specs} from './wc2-data.js'
import {cast,raidPool,recordAt,starbase,stealthRecord} from './war.js'
// Lengths from the Wing Commander II playguide, at Concordia's scale: 855 m is
// 434 units. A fighter's length runs nose to tail, not across the wings.
const scale=434/855
export const kilrathi={
 sartha:{name:'Sartha',kind:'light fighter',length:8.3*scale},
 drakhri:{name:'Drakhri',kind:'medium fighter',length:11.7*scale},
 jalkehi:{name:'Jalkehi',kind:'heavy fighter',length:25.2*scale},
 grikath:{name:'Grikath',kind:'heavy fighter',length:17.7*scale},
 dorkathi:{name:'Dorkathi',kind:'transport',length:95*scale,capital:true},
 kamekh:{name:'Kamekh',kind:'corvette',length:135*scale,capital:true},
 strakha:{name:'Strakha',kind:'stealth fighter',length:10.5*scale,elite:true},
 bloodfang:{name:'Bloodfang',kind:'heavy fighter',length:17*scale,elite:true},
 ktithrak:{name:'K’tithrak Mang',kind:'starbase',length:640,capital:true,base:true,elite:true},
 ralatha:{name:'Ralatha',kind:'destroyer',length:394.2*scale,capital:true},
 fralthra:{name:'Fralthra',kind:'cruiser',length:612*scale,capital:true}
}
export const arrives=20,stays=340,cycle=400
const byId=Object.fromEntries(Object.keys(kilrathi).map(k=>[specs[k].id,k]))
// Use each system's own campaign series. Pembroke borrows Novaya Kiev.
const series=[[1,12],[2],[3,9],[5],[4,10],[6,11],[8,9]]
const pools=series.map(list=>encounters.filter(([m])=>list.includes(m>>2)))
export const warbands=encounters.map(([, ,ids])=>ids.map(id=>byId[id]))
export function withdrawing(r,age){
 if(r.strike)return false
 if(r.spawnTick==null)return age>150
 // Shortcut raids start at age 24. Give the scramble time to intercept a return pass.
 return age>24+(r.ships.some(a=>a.capital||a.type==='grikath')?85:70)
}
export const raidAge=(s,r)=>r.spawnTick==null?s.sectorTick/60-arrives-r.n*cycle:24+((s.sectorTick??0)-r.spawnTick)/60

// Shift+K samples whole encounter records. Repeated compositions across
// campaign missions get one turn, with fighter and capital groups interleaved.
const unique=encounters.filter(([, ,ids],i)=>encounters.findIndex(e=>e[2].join()===ids.join())===i)
const heavy=record=>record[2].some(id=>kilrathi[byId[id]].capital)
const fighters=unique.filter(e=>!heavy(e)),capitals=unique.filter(heavy)
const rotation=Array.from({length:Math.max(fighters.length,capitals.length)},(_,i)=>
 [fighters[i],capitals[i]]).flat().filter(Boolean)

export function shortcutGroup(s,tick,origin){
 const index=s.spawnIndex??0
 const [mission,nav,ids]=rotation[index]
 s.spawnIndex=(index+1)%rotation.length
 const group=formation(s,0,mission,nav,ids,origin)
 group.spawnTick=tick
 return group
}

export function warband(s){
 const fort=starbase(s)
 // A Strakha shows up when it opens fire.
 const local=(s.skirmish?.ships??[]).map(a=>a.type==='strakha'&&s.skirmish.split==null&&!s.skirmish.effects.length?{...a,gone:true}:a)
  .filter(a=>!a.base||!a.gone||a.destroyed)
 if(fort&&!local.some(a=>a.base))local.push(fort)
 if(!s.raid||s.raid.system!==s.system)return local
 const age=raidAge(s,s.raid)
 return local.concat(s.raid.ships.map(a=>jumpPose(a,age)))
}
export const raiders=s=>warband(s).filter(a=>!a.gone)
export const detectedRaiders=s=>raiders(s).filter(a=>a.local||Math.hypot(a.x-s.x,a.z-s.z)<=detection(s))

export function spawnRaid(s,n){
 const pool=raidPool(s,pools[s.system]), [mission,nav,ids]=pool[n%pool.length]
 return cast(s,withBomberCover(s,formation(s,n,mission,nav,ids)))
}

// The WC2 bomber records have no fighter wing. For a carrier attack,
// detach a local pair from another nav in the same mission slot.
export function withBomberCover(s,group){
 const bombers=group.ships.filter(a=>a.type==='grikath')
 if(!bombers.length)return group
 const id=encounters.filter(([m])=>m===group.mission).flatMap(e=>e[2])
  .find(id=>byId[id]!=='grikath'&&!kilrathi[byId[id]].capital)
 if(id==null)return group
 const pair=formation(s,group.n,group.mission,group.nav,[id,id]).ships
 for(const [i,a] of pair.entries()){
  const lead=bombers[i%bombers.length],h=lead.h*Math.PI/180
  const side=i?1:-1
  a.screenSide=side
  a.x=lead.x+side*110*Math.cos(h)+90*Math.sin(h)
  a.y=lead.y+40
  a.z=lead.z+side*110*Math.sin(h)-90*Math.cos(h)
  a.h=lead.h
  group.ships.push(a)
 }
 return group
}

// Use fighter-only records for local interceptions. Keep a quiet point
// where the opening patrol did, and use the same series for convoy strikes.
export function missionGroup(s,r){
 const escort=r.task==='supply'
 if(r.nav!=null){
  // The prince leads the first wave himself. He does not wait for the others.
  const [mission,nav,all]=recordAt(r.record),ids=s.war.pilots.thrakhath?.downs?all.filter(id=>byId[id]!=='bloodfang'):all
  const group=cast(s,formation(s,0,mission,nav,ids))
  for(const a of group.ships)a.local=true
  return group
 }
 // Something nobody has on their scopes waits at the end of the Niven patrol.
 if(r.op&&s.system===1&&r.leg===2){
  const group=formation(s,0,...recordAt(stealthRecord))
  for(const a of group.ships)a.local=true
  return group
 }
 const records=pools[s.system].filter(([, ,ids])=>ids[0]<=8&&ids.length>=2&&ids.length<=4)
 const matching=records.filter(([,nav])=>nav===r.leg+1)
 if(!escort&&!matching.length&&r.leg!==0)return
 if(!escort&&s.system===0&&r.leg===1)return
 const pool=escort||!matching.length?records:matching
 const [mission,nav,ids]=pool[(escort?s.fleet.ports[s.system].deliveries:0)%pool.length]
 const group=formation(s,0,mission,nav,ids)
 for(const a of group.ships){
  a.name+=' / '+(escort?'Convoy':'Nav '+(r.leg+1))
  a.local=true
 }
 return cast(s,group)
}

function formation(s,n,mission,nav,ids,origin){
 const center=origin??s
 const capitals=ids.filter(id=>kilrathi[byId[id]].capital).length
 const count={},angle=(center.h+12*(n%2?1:-1))*Math.PI/180
 const ships=ids.map((id,i)=>{
  const type=byId[id],{name,kind,length,capital=false}=kilrathi[type]
  const num=count[type]=(count[type]??0)+1
  const side=origin&&capital?(i-(capitals-1)/2)*380:(i-(ids.length-1)/2)*(capital?190:65)
  const approach=origin?(capital?1020:origin===s?850:900):capital?3600:6300
  const ahead=approach+(type==='grikath'?(num-1)*180:0)
  const {shield,armor}=specs[type]
  if(kilrathi[type].base)return starbase(s)
  return {type,kind,length,capital,hostile:true,canJump:capital||type==='grikath',
   name:'Kilrathi '+name+' '+num,tag:name[0]+num,
   x:center.x+ahead*Math.sin(angle)+side*Math.cos(angle),y:(origin?.y??0)+(capital?285:120+i*22),
   z:center.z-ahead*Math.cos(angle)+side*Math.sin(angle),h:(center.h+180)%360,
   vx:0,vy:0,vz:0,pitch:0,bank:0,shield,armor,cool:0}
 })
 return {system:s.system,n,mission,nav,ships,effects:[],kills:0}
}

// Apply the jump displacement to a render copy so it never feeds into steering.
export function jumpPose(a,age){
 if(!a.canJump||a.destroyed)return a
 const entering=age<2*jumpTime
 if(!entering&&age<stays-2*jumpTime)return a
 const pose={...a}
 jumpAt(pose,entering?age/jumpTime-1:(age-stays)/jumpTime+1,a.length,entering)
 return pose
}
