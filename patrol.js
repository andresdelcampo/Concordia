import {preflight,launchEnd} from './deck.js'
// Pair numbers are stable across save/load and independent of world array order.
export const pairOf=a=>Math.floor(a.i/2)
export const names=['Alpha','Bravo','Gold']
export const pair=(craft,n)=>craft.filter(a=>pairOf(a)===n)
export const ready=a=>a.mode==='bay'&&!!a.frame&&!a.fault&&!a.turnaround&&a.pilot.available
export const pilotFor=a=>({id:a.home+'/pilot/'+(a.i+1),available:a.mode==='bay',sorties:a.sorties})
export const watchTicks=36*60

export function startWatch(s,craft){
 if(s.model!==1||s.watch||![0,1,2].some(n=>pair(craft,n).every(a=>a.mode!=='away'))||craft.some(a=>a.mission==='patrol'))return false
 s.watch={active:null,relief:null,next:0,due:0,rotations:0}
 return true
}

export function recallPair(s,craft,n,order){
 const w=s.watch
 if(!w||n==null||(n!==w.active&&n!==w.relief))return false
 for(const a of pair(craft,n))order(a,'recover')
 if(w.active===n)w.active=null
 else w.relief=null
 return true
}

export function directWatch(s,craft,tick,order,emit,staff){
 const w=s.watch
 if(!w)return
 // No relief for the pair that the captain is flying with.
 if(s.stick&&w.active===s.stick.i>>1){w.due=Math.max(w.due,tick+300);return}
 if(w.relief!==null){
  const incoming=pair(craft,w.relief)
  if(incoming.some(a=>a.mode!=='patrol'||a.u<5))return
  if(w.active!==null){
   for(const a of pair(craft,w.active))order(a,'recover')
   w.rotations++
  }
  w.active=w.relief;w.relief=null;w.due=tick+watchTicks
  emit('onStation',incoming[0].id)
 }
 if(w.active!==null&&tick<w.due)return
 for(let offset=0;offset<3;offset++){
  const n=(w.next+offset)%3,team=pair(craft,n)
  if(n===w.active||!team.every(ready)||team.some(a=>a.frame.id===s.command?.repair))continue
  if(staff&&!staff(s,craft,[n],tick,'defense'))continue
  w.relief=n;w.next=(n+1)%3
  for(const a of team){
   a.formationStart=(tick+preflight)/60+launchEnd+5
   order(a,'patrol')
  }
  return
 }
}
