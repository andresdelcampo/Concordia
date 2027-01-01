export const priorities=['Balanced','Shields','Weapons','Jump','Cooling']
export const priorityHints=[
 'Normal recharge for all reserves',
 'Double shield regeneration, halve other charging',
 'Double point defence recharge, halve other charging',
 'Double jump charging, halve other charging',
 'Lower target temperature by 25°C, halve all charging'
]
export const reactor=()=>({priority:'Balanced',shields:100,weapons:100,jump:100,debris:0,next:0})
export const detection=s=>400*s.power[2]
export function checkReactor(s){
 if(s.reactor===undefined)s.reactor=reactor()
 const r=s.reactor
 if(!r||!priorities.includes(r.priority)||!['shields','weapons','jump'].every(k=>Number.isFinite(r[k])&&r[k]>=0&&r[k]<=100)||
    !Number.isInteger(r.debris)||r.debris<0||r.debris>7||!Number.isInteger(r.next)||r.next<0||r.next>180||
    !!r.debris!==!!r.next)throw Error('Invalid reactor')
}

// A jump collapses part of the shield envelope. Point defence clears
// fragments in the wake, with three seconds between intercepts.
export function arrival(s){
 const r=s.reactor
 r.jump=0
 r.shields=Math.max(0,r.shields-35)
 r.debris=7
 r.next=180
}

export function load(s,active,dt,emit){
 const r=s.reactor,[drive,deck,sensors]=s.power
 const rate=name=>r.priority==='Balanced'?1:r.priority===name?2:.5
 const charging=r.jump<100
 const temp=20+drive*10+(drive===6?8:0)+deck*(active||s.ops.incident?4:1)+sensors*2+
  (charging?6:0)+(r.priority==='Cooling'?-25:0)
 s.heat+=(temp-s.heat)*dt/24
 const supply=(s.heat>85 ? .5 : 1)*dt
 r.shields=Math.min(100,r.shields+rate('Shields')*sensors*.65*supply)
 r.weapons=Math.min(100,r.weapons+rate('Weapons')*deck*1.6*supply)
 r.jump=Math.min(100,r.jump+rate('Jump')*drive*supply)
 if(!r.debris||--r.next)return
 if(--r.debris)r.next=180
 if(r.weapons>=30){
  r.weapons-=30
  emit('intercept',s.id)
 }else{
  const breach=r.shields<40
  r.shields=Math.max(0,r.shields-40)
  if(breach)s.heat=Math.max(98,s.heat)
  emit(breach?'breach':'impact',s.id)
 }
}

// Latch cooling until there is headroom for another sustained load.
export function planPower(s,craft,scanning){
 const r=s.reactor
 if(s.ptc?.phase==='charge')return [[5,3,2],'Weapons','Feeding the Phase-Transit Cannon']
 if(s.heat>=82||r.priority==='Cooling'&&s.heat>68)return [[2,4,4],'Cooling','Cooling reactor']
 if(r.debris&&r.shields<35)return [[2,3,5],'Shields','Restoring shields']
 if(r.debris)return [[2,5,3],'Weapons','Intercepting debris']
 if(s.ops.incident)return [[2,6,2],'Balanced','Powering emergency service']
 if(craft.some(a=>a.mode==='return'||a.mode==='land'||a.deck.prep))return [[3,5,2],'Balanced','Supporting flight deck']
 if(r.jump<100&&(s.jump||s.command.prepare||s.fleet?.next!=null))return [[5,2,3],'Jump','Charging jump drive']
 if(r.shields<75)return [[2,3,5],'Shields','Restoring shields']
 if(scanning)return [[3,1,6],'Balanced','Surveying nav point']
 if(s.command.meet||s.target!=null||s.speed>32)return [[5,2,3],'Balanced','Powering transit']
 return [[4,3,3],'Balanced','Balancing reactor']
}
