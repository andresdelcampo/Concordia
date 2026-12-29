import {jumpTime,jumpAt} from './traffic.js'
import {detection} from './reactor.js'
import {encounters,specs} from './wc2-data.js'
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
 ralatha:{name:'Ralatha',kind:'destroyer',length:394.2*scale,capital:true},
 fralthra:{name:'Fralthra',kind:'cruiser',length:612*scale,capital:true}
}
export const arrives=20,stays=340,cycle=400
const byId=Object.fromEntries(Object.keys(kilrathi).map(k=>[specs[k].id,k]))
// Use each system's own campaign series. Pembroke borrows Novaya Kiev.
const series=[[1,12],[2],[3,9],[5],[4,10],[6,11]]
const pools=series.map(list=>encounters.filter(([m])=>list.includes(m>>2)))
export const warbands=encounters.map(([, ,ids])=>ids.map(id=>byId[id]))
export const raidAge=(s,r)=>r.spawnTick==null?s.sectorTick/60-arrives-r.n*cycle:24+((s.sectorTick??0)-r.spawnTick)/60

// Temporary Shift+K encounter. Park distant scheduled contacts in the same
// per-system record used by a departing carrier until the test wave clears.
export function spawnKilrathi(s,tick){
 const r=s.raid
 if(s.jump||s.skirmish&&!s.skirmish.done||r?.spawnTick!=null||r?.effects.length||
    r?.ships.some(a=>!a.gone&&Math.hypot(a.x-s.x,a.z-s.z)<1500))return false
 if(r)s.raids.records[s.system]=r
 const [mission,nav,ids]=encounters[0]
 s.raid=formation(s,0,mission,nav,ids,850)
 s.raid.spawnTick=tick
 return true
}

export function warband(s){
 const local=s.skirmish?.ships??[]
 if(!s.raid||s.raid.system!==s.system)return local
 const age=raidAge(s,s.raid)
 return local.concat(s.raid.ships.map(a=>jumpPose(a,age)))
}
export const raiders=s=>warband(s).filter(a=>!a.gone)
export const detectedRaiders=s=>raiders(s).filter(a=>a.local||Math.hypot(a.x-s.x,a.z-s.z)<=detection(s))

export function spawnRaid(s,n){
 const pool=pools[s.system], [mission,nav,ids]=pool[n%pool.length]
 return formation(s,n,mission,nav,ids)
}

// Use fighter-only records for local interceptions. Keep a quiet point
// where the opening patrol did, and use the same series for convoy strikes.
export function missionGroup(s,r){
 const escort=r.task==='supply'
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
 return group
}

function formation(s,n,mission,nav,ids,fighterRange=6300){
 const count={},angle=(s.h+12*(n%2?1:-1))*Math.PI/180
 const ships=ids.map((id,i)=>{
  const type=byId[id],{name,kind,length,capital=false}=kilrathi[type]
  const num=count[type]=(count[type]??0)+1
  const side=(i-(ids.length-1)/2)*(capital?190:65)
  const ahead=capital?3600:fighterRange
  const {shield,armor}=specs[type]
  return {type,kind,length,capital,hostile:true,canJump:capital||type==='grikath',
   name:'Kilrathi '+name+' '+num,tag:name[0]+num,
   x:s.x+ahead*Math.sin(angle)+side*Math.cos(angle),y:capital?285:120+i*22,
   z:s.z-ahead*Math.cos(angle)+side*Math.sin(angle),h:(s.h+180)%360,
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
