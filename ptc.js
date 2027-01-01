
// The Phase-Transit Cannon. It forms the keel of the Confederation class and
// fires along it, so the whole ship has to be turned on the target. One bolt
// goes straight through phase shields and kills any ship it meets. It empties
// the weapon reserve on the way, which leaves point defence without power, and
// it has never been reliable.
const rad=Math.PI/180,hz=60,wrap=h=>(h%360+360)%360
export const reach=3000,least=60,charge=14*hz,recharge=95*hz,repair=150*hz
export const fit=a=>!a.gone&&!a.destroyed&&a.doom==null
// Where the bore ends, in deck coordinates.
const bore=[0,-10,-216]
export const muzzle=s=>{
 const c=Math.cos(s.h*rad),b=Math.sin(s.h*rad),[x,y,z]=bore
 return [s.x+c*x-b*z,(s.y??0)+y,s.z+b*x+c*z]
}
const groups=s=>[['skirmish',s.skirmish],['raid',s.raid]].filter(([,g])=>g&&!g.done&&g.system===s.system)
const range=(a,b)=>Math.hypot(a.x-b.x,(a.y??0)-(b.y??0),a.z-b.z)
// The biggest ship in range is worth the shot most.
export function mark(s){
 return groups(s).flatMap(([g,group])=>group.ships.map((b,n)=>({g,n,group,b})))
  .filter(({b})=>b.capital&&fit(b)&&!b.jump&&range(s,b)<reach).sort((p,q)=>q.b.length-p.b.length||range(s,p.b)-range(s,q.b))[0]
}
export const aimed=s=>{
 const k=s.ptc?.target,group=k&&groups(s).find(([g])=>g===k.g)?.[1],b=group?.ships[k.n]
 return b&&b.name===k.name&&fit(b)&&range(s,b)<reach*1.2?{group,b}:null
}
export const cannonName=b=>b.name.split(' / ')[0].replace('Kilrathi ','').replace(/ \d+$/,'')

// Why the captain cannot have the cannon right now, or an empty string.
export function hold(s,tick=s.sectorTick??0){
 const p=s.ptc
 if(s.jump)return 'The jump drive has the reactor.'
 if(p?.phase==='charge')return ''
 if(p?.ready>tick)return (p.fault?'Resonance coils burnt out. ':'Coils cooling. ')+Math.ceil((p.ready-tick)/hz)+' seconds.'
 if(!mark(s))return 'No capital ship in range.'
 if(s.reactor.weapons<least)return 'Weapon reserve at '+Math.floor(s.reactor.weapons)+' percent. The cannon needs '+least+'.'
 return ''
}
export function aimCannon(s,by,tick=s.sectorTick??0){
 if(hold(s,tick)||s.ptc?.phase==='charge')return null
 const {g,n,b}=mark(s)
 s.ptc={phase:'charge',since:tick,charge:0,by,target:{g,n,name:b.name},back:{order:s.order,target:s.target},shots:s.ptc?.shots??0}
 s.target=null;s.ptc.set=s.order
 return b
}
export function release(s,ready,fault){
 const p=s.ptc
 if(p.back){s.order=p.back.order;s.target=p.back.target}
 s.ptc={phase:'idle',ready,shots:p.shots}
 if(fault)s.ptc.fault=true
}
export function standDown(s,tick=s.sectorTick??0){
 if(s.ptc?.phase!=='charge')return false
 release(s,tick+10*hz)
 return true
}
// 0 to 1 while it charges.
export const charged=s=>s.ptc?.phase==='charge'?Math.min(1,s.ptc.charge/charge):0

// Without orders, the officers keep the cannon for the moment when nothing else
// is left: no bombers on the way and the shields going.
export function lastResort(s,tick){
 if(s.ptc?.phase==='charge'||s.strike||tick%120||!s.fleet?.active)return false
 return s.reactor.shields<45&&!hold(s,tick)
}
// A saved cannon that makes no sense is simply cold.
export function checkCannon(s,tick){
 const p=s.ptc
 if(p===undefined)return
 const number=v=>Number.isFinite(v)&&v>=0
 const sound=p&&number(p.shots)&&(p.phase==='idle'?number(p.ready)&&p.ready<=tick+repair:
  p.phase==='charge'&&number(p.charge)&&p.charge<=charge&&number(p.since)&&p.since<=tick&&number(p.back?.order)&&
  p.back.order<360&&(p.back.target===null||number(p.back.target)&&p.back.target<3)&&typeof p.target?.name==='string')
 if(!sound)delete s.ptc
}
