import {systems,systemOf} from './systems.js'
import {encounters,specs} from './wc2-data.js'
import {note} from './command-watch.js'
import {raidAge,withdrawing} from './warband.js'

// The war for the Enigma Sector around Concordia's own fights. Every system has
// a front. Its hold is the share of it the Confederation controls, in percent.
// Fights, deliveries and strikes move it, and the Kilrathi push back elsewhere.
// Sources: Origin's Wing Commander Bible and the WC2 mission data.
const hull={5:'Sartha',6:'Drakhri',7:'Jalkehi',8:'Grikath',13:'Dorkathi',16:'Kamekh',20:'Ralatha',21:'Fralthra',9:'Strakha',10:'Bloodfang',22:'K’tithrak Mang'}
const baseId=22,fortress=specs.ktithrak.armor
const capital=id=>id>=13
const at=(mission,nav)=>encounters.findIndex(e=>e[0]===mission&&e[1]===nav)
// WC2 places these fights too, but not in the table of ordinary encounters.
export const extra=[
 [11,3,[9,9,9]],
 [35,1,[22,10,7,7,7]]
]
export const recordAt=i=>encounters[i]??extra[i-encounters.length]
export const stealthRecord=encounters.length,finalRecord=encounters.length+1
export const recordOf=op=>recordAt(op.record)

// A Strakha shows up when it opens fire.
export const cloaked=g=>g?.ships[0]?.type==='strakha'&&g.split==null&&!g.effects.length

// Where the sector stands on 2665.112, and why each system matters. ops are the
// decisive missions of that system's WC2 series, by mission slot and nav slot.
export const theater=[
 {hold:62,world:'Confederation backwater',stake:'The Kilrathi followed Concordia here. Lose Gwynedd and the road to Ghorah Khar is cut.',
  ops:[['strike',6,2]]},
 {hold:52,world:'Niven Colony',stake:'The Kilrathi cross Niven to reach Ghorah Khar. Their jump traces will show where they strike next.',
  ops:[['survey']]},
 {hold:50,world:'Rebel Kilrathi world',stake:'Ghorah Khar left the Empire for the Confederation. Prince Thrakhath means to make an example of it.',
  ops:[['strike',14,2],['defend',15,0]]},
 {hold:22,world:'Kilrathi-occupied',stake:'The Empire holds Heaven’s Gate and its starbase. Liberation starts with the ships that guard it.',
  ops:[['strike',20,1]]},
 {hold:72,world:'Gateway to Vega Sector',stake:'Pembroke is the way from Enigma to Vega Sector, and to the home worlds beyond.',
  ops:[['strike',16,2],['strike',18,4]]},
 {hold:42,world:'Contested system',stake:'The Empire is landing troops in Tesla. Stop them before they dig in.',
  ops:[['strike',25,3],['strike',27,1]]},
 {hold:0,world:'Kilrathi sector headquarters',stake:'Prince Thrakhath runs the war for Enigma from this starbase. Destroy it and the sector is free.',
  ops:[['strike',32,1],['strike',35,1]]}
]
const hostile=i=>!!systems[i].hostile
const plan=([task,mission,nav])=>task==='survey'?{task,tries:0}:{task,record:mission===35?finalRecord:at(mission,nav),nav:Math.min(3,Math.max(1,nav))-1,tries:0}
export const offensiveEvery=12*3600,offensiveLasts=16*3600
export const openingDay=112
// A pilot adrift has eight minutes of life support. A Broadsword needs eight
// seconds on the tractor beam to bring one in.
export const lifeSupport=8*3600,reelTicks=480

// Named pilots of the Enigma campaign, with the ship and system WC2 gives them.
export const aces={
 rakti:{name:'Rakti Blooddrinker',type:'sartha',system:3,skill:.75},
 kur:{name:'Kur Human-Killer',type:'grikath',system:2,skill:.85},
 khasra:{name:'Khasra Redclaw',type:'jalkehi',system:5,skill:.95},
 // The prince always gets away.
 thrakhath:{name:'Prince Thrakhath',type:'bloodfang',system:6,skill:1,escapes:true}
}
const aceLeave=20*3600,aceRest=12*3600

export function newWar(tick=0){
 return {days:0,serial:0,due:tick+offensiveEvery,visit:{served:false,fought:false},pilots:{},found:false,won:false,withdrawn:0,base:{armor:fortress},
  fronts:theater.map(t=>({hold:t.hold,alert:1,ops:t.ops.map(plan),threat:null}))}
}
export const front=(s,i=s.system)=>s.war?.fronts[i]
export const stardate=s=>{
 const day=openingDay-1+(s.war?.days??0)
 return (2665+Math.floor(day/365))+'.'+String(day%365+1).padStart(3,'0')
}
export const control=hold=>hold<30?'Kilrathi-held':hold<55?'Contested':hold<80?'Confederation line':'Secure'
export const tide=s=>{const own=s.war.fronts.filter((_,i)=>!hostile(i));return Math.round(own.reduce((n,f)=>n+f.hold,0)/own.length)}
export const controlOf=(s,i)=>hostile(i)?s.war.won?'Liberated':'Imperial headquarters':control(s.war.fronts[i].hold)
export const currentOp=s=>front(s)?.ops[0]
const shift=(f,n)=>{f.hold=Math.max(0,Math.min(100,f.hold+n))}
const count=(n,name)=>n+' '+name+(n>1&&!/i$|a$|h$/.test(name)?'s':'')
// '1 Fralthra and 5 Sartha'. Kilrathi class names take no plural.
export function composition(ids){
 const kinds=[...new Set(ids)].sort((a,b)=>b-a).map(id=>count(ids.filter(x=>x===id).length,hull[id]))
 return kinds.length>1?kinds.slice(0,-1).join(', ')+' and '+kinds.at(-1):kinds[0]
}
const flagshipOf=op=>hull[Math.max(...recordOf(op)[2])]
export const transports=op=>op.task==='strike'&&!recordOf(op)[2].some(id=>id>13)
export function opTitle(op){
 return op.task==='rescue'?'Search and rescue':op.road?'Ralatha pursuit':op.record===finalRecord?'Starbase assault':op.task==='survey'?'Jump trace patrol':op.task==='defend'?op.sweep?'Fighter sweep':'Station defense':transports(op)?'Transport intercept':flagshipOf(op)+' strike'
}
export function opOrder(s,op){
 const where='Nav '+((op.nav??0)+1)
 return op.task==='rescue'?'Bring home the pilot adrift at '+where+' before the Kilrathi get there':
  op.road?'Shadow the Ralatha past all three nav points to its jump':op.record===finalRecord?'Destroy K’tithrak Mang':op.task==='survey'?'Sweep all three nav points for Kilrathi jump traces':
  op.sweep?'Clear '+where+' of '+composition(recordOf(op)[2]):op.task==='defend'?'Hold '+systemOf(s).station.name+' against '+composition(recordOf(op)[2]):
  transports(op)?'Stop the troop transports at '+where+' before they rejoin their convoy':
  'Destroy the '+flagshipOf(op)+' at '+where
}
// Where there is no station to hold, the same fight is a sweep of a nav point.
export const atStation=(s,op)=>op.task==='defend'&&!!systemOf(s).station
// Thrakhath leads the first wave against the starbase defenders himself. Once
// shot down he does not wait for the others. From the third wave on the defenders
// are running out of fighters.
export const rosterOf=(s,op)=>{
 const ids=recordOf(op)[2].filter(id=>id!==10||!s.war.pilots.thrakhath?.downs)
 return op.record===finalRecord&&currentOp(s)?.tries>1?ids.slice(0,-1):ids
}
function briefing(s,op){
 if(op.task==='rescue')return 'We have a distress beacon at Nav '+(op.nav+1)+'. The Kilrathi can hear it too. The Broadsword makes the pickup with its tractor beam.'
 if(op.road)return 'A Ralatha is running for home. Do not destroy it. Follow it to the jump and bring back the coordinates.'
 if(op.record===finalRecord)return 'This is K’tithrak Mang. Thrakhath will come out to meet us himself. Every torpedo we have goes into that starbase.'
 if(op.task==='survey')return 'A strike fleet passed through here. Sweep the nav points and find its jump traces.'
 if(op.sweep)return 'Kilrathi fighters hold Nav '+(op.nav+1)+'. No capital ships with them. Go and take it back.'
 if(op.task==='defend')return systemOf(s).station.name+' is under attack. If they win the space around it, the Grikath come next.'
 if(transports(op))return 'Dorkathi with troops aboard, away from their destroyers. They carry no phase shields. Clear the escorts, then take them.'
 const name=flagshipOf(op)
 return name==='Kamekh'?'A Kamekh leads the task force at Nav '+(op.nav+1)+'. Find it, clear its fighters and hold them off the Broadswords.':
  'Guns will not touch a '+name+'’s phase shields. Find it, clear the fighters and let the Broadswords through.'
}
export const opBrief=briefing

export function strikePoint(s,r){
 if(atStation(s,r)){
  // Meet them short of the station, clear of its docking arms.
  const {x,z}=systemOf(s).station,[nx,nz]=systemOf(s).nav[0],d=Math.hypot(nx-x,nz-z)||1
  return [x+720*(nx-x)/d,z+720*(nz-z)/d]
 }
 return systemOf(s).nav[r.nav]
}

// How much a raid brings depends on what the Kilrathi know. Scouts that get
// home give away the carrier's position, and the next wave brings bombers or
// capital ships. With nobody left to report, they send scouts again.
const tier=([, ,ids])=>ids.some(id=>id===8||id>13)?1:0
export function raidPool(s,pool){
 const alert=front(s)?.alert??1
 if(alert===1)return pool
 const fit=pool.filter(e=>alert?tier(e):!tier(e))
 return fit.length?fit:pool
}
// Put a named pilot, or one of the Drakhai, at the head of a formation.
export function cast(s,group){
 if(!s.war)return group
 const ships=group.ships.filter(a=>!a.screenSide)
 const flying=[s.raid,s.skirmish].map(named).find(a=>a&&!a.destroyed&&!a.gone)?.ace.id
 for(const [id,ace] of Object.entries(aces)){
  const p=s.war.pilots[id]
  if(s.system!==ace.system||id===flying||p?.dead||p?.back>(s.sectorTick??0))continue
  const a=ships.find(a=>a.type===ace.type)
  if(!a)continue
  a.ace={name:ace.name,skill:ace.skill,id}
  if(hostile(s.system))break
  return group
 }
 // The Imperial Guard flies close cover for a cruiser.
 if(ships.some(a=>a.type==='fralthra'||hostile(s.system)))for(const a of ships.filter(a=>!a.capital).slice(0,hostile(s.system)?4:2))a.ace??={name:'Drakhai',skill:.55}
 return group
}
export const named=group=>group?.ships.find(a=>a.ace?.id)

export const voiced=(s,tick,role,text,voice='',by,channel)=>note(s,tick,role,text,by,channel,undefined,voice)
const log=(s,tick,by,message,system=s.system)=>{
 const entries=s.fleet?.log
 if(!entries)return
 entries.push({tick,by,message,system})
 if(entries.length>60)entries.shift()
}
const change=(s,i,n)=>{
 if(hostile(i))return 'Starbase hull '+Math.ceil(100*s.war.base.armor/fortress)+'%'
 const f=front(s,i),before=f.hold
 shift(f,n)
 return systems[i].name+' '+before+' → '+f.hold+'%'
}
// A beacon is what is left of somebody's patrol. Nobody is left behind in
// passing: it comes before the supplies, and it does not wait.
function beacon(s,tick){
 const w=s.war,n=w.jumps=(w.jumps??0)+1,f=front(s)
 if(f.threat||hostile(s.system)||n!==1&&dice(n*7+s.system)>.3)return
 const op=pick(s,s.system,n+17,'rescue')
 if(op)f.ops.unshift({...op,until:tick+lifeSupport})
}
export const adrift=s=>{const op=currentOp(s);return op?.task==='rescue'?op:null}
// Where the pilot is, and how far the tractor beam has brought them in.
export function castaway(s){
 const op=adrift(s)
 if(!op||s.jump)return null
 const r=s.routes?.find(r=>r.task==='rescue'&&r.system===s.system)
 if(r?.leg||r?.cold||!r?.scan&&s.sectorTick>op.until)return null
 const [x,z]=systemOf(s).nav[op.nav]
 return {x,y:40,z,reel:r?.scan?r.scan/reelTicks:0,team:r?.scan?r.team:null}
}
// Somebody else can get there when Concordia cannot.
export function relayRescue(s,tick,cruiser){
 front(s).ops.shift()
 voiced(s,tick,'communications',cruiser+' is closer to that beacon. They will make the pickup.')
 log(s,tick,'Park','Rescue passed to '+cruiser)
}
const number=n=>['None','One','Two','Three','Four','Five','Six','Seven','Eight'][n]??n

function settleRaid(s,r,tick,emit){
 r.settled=true
 const f=front(s),left=r.ships.filter(a=>!a.destroyed).length,sunk=r.ships.filter(a=>a.capital&&a.destroyed).length
 if(!left){
  // After a quiet spell they send scouts first, then they are back in strength.
  f.alert=f.alert>1?f.alert-1:1-f.alert
  log(s,tick,'Angel','Raid destroyed. Nobody left to report our position · '+change(s,s.system,2+4*sunk))
 }else{
  f.alert=Math.min(3,f.alert+1)
  log(s,tick,'Angel',number(left)+' got away with our position · '+change(s,s.system,4*sunk-Math.min(3,left)))
 }
 emit('raidOver',s.id,left)
}
// Follow a fight to its end, and keep what the mission needs to know.
export function watchWar(s,tick,emit){
 if(!s.war)return
 const r=s.raid
 if(s.fleet?.active&&r&&!r.settled&&r.system===s.system&&r.contact&&r.spawnTick==null&&(r.kills===r.ships.length||withdrawing(r,raidAge(s,r))))settleRaid(s,r,tick,emit)
 for(const g of [s.raid,s.skirmish]){
  if(!g||g.system!==s.system)continue
  const a=named(g)
  if(!a)continue
  if(!g.aceSeen&&(g===s.skirmish||g.contact)){
   g.aceSeen=true
   const p=s.war.pilots[a.ace.id]??={met:0,downs:0}
   p.met++
   // Whoever gets home needs a rest and a repaired fighter.
   p.back=tick+aceRest
   voiced(s,tick,'flight',p.downs?a.ace.name+' survived. Finish it this time.':'That is '+a.ace.name+'. Nobody takes him alone.')
   emit('aceSighted',s.id,a.ace.name)
  }
  if(a.destroyed&&!g.aceDown){
   g.aceDown=true
   const p=s.war.pilots[a.ace.id]??={met:1,downs:0}
   p.downs++
   if(p.downs>1&&!aces[a.ace.id].escapes)p.dead=true
   else p.back=tick+aceLeave
   log(s,tick,'Angel',a.ace.name+(p.dead?' is dead · ':' shot down, may have ejected · ')+change(s,s.system,p.dead?8:5))
   emit('aceDown',s.id,a.ace.name)
  }
 }
 const ghosts=s.skirmish
 if(ghosts&&!ghosts.told&&(ghosts.done||ghosts.leaving!=null)&&ghosts.ships[0].type==='strakha'){
  ghosts.told=true
  voiced(s,tick,'flight','They came out of nowhere. Nothing on the scopes until they fired.','',s.routes?.find(r=>r.start===ghosts.route)?.pilots[0],'Flight')
  voiced(s,tick,'fleet','There are no stealth fighters. I suggest you have those flight recorders checked.','',undefined,'14th Fleet')
 }
 const sar=s.routes?.find(r=>r.task==='rescue'&&!r.reason)
 if(sar&&!sar.leg&&!sar.scan&&!sar.cold&&tick>(adrift(s)?.until??0))sar.cold=true
 const g=s.skirmish,route=g&&s.routes?.find(r=>r.start===g.route)
 if(route){
  route.prizes=g.ships.filter(a=>a.capital).length
  route.sunk=g.ships.filter(a=>a.capital&&a.destroyed).length
  route.foes=g.ships.length
  const fort=g.ships.find(a=>a.base)
  if(fort)s.war.base.armor=fort.armor
 }
}
// A mission counts by what it set out to do, not by coming home.
export function verdict(r){
 if(r.task==='strike')return r.sunk&&r.sunk===r.prizes?'Complete':r.record===finalRecord?'Starbase holds':'Target escaped'
 if(r.task==='defend')return (r.kills??0)*2>=(r.foes??0)?'Complete':'Driven off'
 if(r.task==='rescue')return r.cold?'Too late':'Complete'
 return 'Complete'
}

export const achieved=r=>r.reason==='Complete'||r.task==='strike'&&!!r.sunk&&r.sunk===r.prizes
// A flight out on a strike would meet a raid on the way. Let it play out first.
export const stageRaid=s=>!!s.raid&&!s.raid.settled&&raidAge(s,s.raid)>0&&!withdrawing(s.raid,raidAge(s,s.raid))&&s.raid.ships.some(a=>!a.destroyed)
export function muster(s,tick){s.war.due=Math.max(s.war.due,tick+offensiveEvery/2)}

const gains={identify:2,supply:6,survey:4,strike:14,defend:12,rescue:5}
// Credit a finished fleet assignment. Returns true when it closed an operation.
export function settleFlight(s,r,tick,emit){
 const f=s.war.fronts[r.system],success=achieved(r),op=f.ops[0]
 const assignment=r.assignment
 if(success){
  log(s,tick,'Tolwyn',(r.title??'Mission')+' complete · '+change(s,r.system,gains[assignment]??2),r.system)
  if(op?.task===assignment&&(assignment!=='survey'||r.op)){
   f.ops.shift()
   if(op.threat)f.threat=null
   if(op.road)s.war.found=true
   if(op.record===finalRecord)victory(s,tick)
   if(assignment==='survey')f.alert=1
   if(op.task==='rescue')s.war.rescued=(s.war.rescued??0)+1
   voiced(s,tick,'fleet',won(s,op),'',undefined,'14th Fleet')
   emit('opWon',s.id,opTitle(op))
   return true
  }
  return false
 }
 if(r.loss)log(s,tick,'Tolwyn','Transport lost · '+change(s,r.system,-6),r.system)
 // The next flight takes up the trail where this one left it.
 if(op?.task===assignment&&assignment==='survey')op.reached=Math.min(2,r.leg)
 if(op?.task!==assignment||!['Target escaped','Driven off','Combat damage','Starbase holds','Too late','Emergency','Fuel reserve'].filter(x=>op?.task==='rescue'||x!=='Emergency'&&x!=='Fuel reserve').includes(r.reason))return false
 // A starbase takes more than one wave.
 const last=op.record===finalRecord?4:2
 if(++op.tries<last&&!r.cold){
  log(s,tick,'Tolwyn',opTitle(op)+(last>2?' · Wave '+(op.tries+1)+' ordered · ':' failed. Second attempt ordered · ')+change(s,r.system,-3),r.system)
  return false
 }
 if(op.task!=='rescue')f.alert=Math.min(3,f.alert+1)
 // Headquarters can wait for another day. Everything else is lost for good.
 if(hostile(r.system)){op.tries=0;s.war.withdrawn=4;change(s,0,-4)}
 else if(op.road)op.tries=0
 else{f.ops.shift();f.threat=null}
 log(s,tick,'Tolwyn',opTitle(op)+' failed · '+change(s,r.system,op.task==='rescue'?-3:-9),r.system)
 voiced(s,tick,'fleet',lost(s,op),'',undefined,'14th Fleet')
 emit('opLost',s.id,opTitle(op))
 return true
}
function won(s,op){
 const name=systemOf(s).name
 if(op.task==='rescue')return 'Well done. One of ours is home tonight.'
 if(op.road)return 'We have the coordinates. K’tithrak Mang. All hands, prepare for the final assault.'
 if(op.record===finalRecord)return 'K’tithrak Mang is gone. Enigma Sector is free. Well done, Concordia.'
 if(op.task==='survey')return 'Good work. Those traces point to Ghorah Khar.'
 if(op.sweep)return 'Nav '+(op.nav+1)+' is ours again. '+name+' owes you one.'
 if(op.task==='defend')return systemOf(s).station.name+' is still ours.'+(s.system===2?' The rebels will not forget it.':' Good flying.')
 if(transports(op))return 'Those troops will never land in '+name+'. Well done.'
 return 'The '+flagshipOf(op)+' is destroyed. '+(hostile(s.system)?'The way to the starbase is open.':name+' can breathe again.')
}
function lost(s,op){
 const name=systemOf(s).name
 if(hostile(s.system))return 'Break off. We are too deep in enemy space to stay. We will be back.'
 if(op.task==='rescue')return 'The beacon has gone silent. Write it down as missing in action.'
 if(op.road)return 'We lost the trail. Keep looking.'
 if(op.sweep)return 'The Kilrathi still hold Nav '+(op.nav+1)+'. We will have to come back.'
 if(op.task==='defend')return 'The Kilrathi own the space around '+systemOf(s).station.name+'. We will have to come back.'
 if(transports(op))return 'The transports got through. Expect Kilrathi troops in '+name+'.'
 return 'The '+flagshipOf(op)+' got away. We cannot afford many more like that.'
}

// The way to headquarters opens once most of the sector holds.
const reach=66
export function road(s){
 const w=s.war
 if(w.won||w.withdrawn||tide(s)<reach)return null
 if(w.found)return 6
 front(s).ops.unshift({task:'survey',road:true,tries:0})
 return s.system
}
function victory(s,tick){
 const w=s.war
 w.won=true;w.base.armor=0
 for(const [i,f] of w.fronts.entries()){
  f.threat=null;f.ops=f.ops.filter(o=>!o.threat)
  if(!hostile(i))f.hold=Math.min(100,f.hold+15)
 }
 log(s,tick,'Tolwyn','K’tithrak Mang destroyed · Enigma Sector '+tide(s)+'% under Confederation control')
}
// K'tithrak Mang keeps its scars between assaults.
export function starbase(s){
 const w=s.war,at=systemOf(s).base
 if(!at||!w||w.won)return null
 return {type:'ktithrak',kind:'starbase',length:640,capital:true,base:true,hostile:true,local:true,canJump:false,
  name:'K’tithrak Mang',tag:'KM',...at,h:0,vx:0,vy:0,vz:0,pitch:0,bank:0,shield:0,armor:w.base.armor,cool:0}
}

// While Concordia fights in one system, the Kilrathi move in another.
const dice=n=>{const x=Math.imul(n^0x9e3779b9,0x5bd1e995);return ((x^x>>>15)>>>0)/4294967296}
function pick(s,system,n,task){
 // Not the fight this system saw last.
 const pool=encounters.map((e,k)=>k).filter(k=>k!==s.war.fronts[system].last&&(()=>{
  const [mission,,ids]=encounters[k]
  if(!seriesOf[system].includes(mission>>2))return false
  if(task==='rescue')return ids.length>=2&&ids.length<=3&&ids.every(id=>id<8)
  return task==='strike'?ids.some(capital)&&ids.filter(id=>id>13).length<2:!ids.some(capital)&&ids.length>=3&&ids.length<=5
 })())
 if(!pool.length)return null
 const record=pool[Math.floor(dice(n+31)*pool.length)]
 return {task,record,nav:Math.min(3,Math.max(1,encounters[record][1]))-1,tries:0,...task==='defend'&&!systems[system].station&&{sweep:true}}
}
// Strikes and fighter battles take turns, as far as the WC2 records allow.
function battle(s,system,n){
 const order=dice(n+77)<.4?['defend','strike']:['strike','defend']
 const op=pick(s,system,n,order[0])??pick(s,system,n,order[1])
 if(op)s.war.fronts[system].last=op.record
 return op
}
function offensive(s,tick,emit){
 const w=s.war,n=++w.serial
 w.due=tick+offensiveEvery*(w.won?2:1)
 const open=w.fronts.map((f,i)=>i).filter(i=>!hostile(i)&&i!==s.system&&i!==s.fleet?.next&&!w.fronts[i].threat)
 if(!open.length)return
 // They press where the line is weakest, and always at Ghorah Khar.
 const weight=i=>110-w.fronts[i].hold+(i===2?45:0)
 let roll=dice(n)*open.reduce((sum,i)=>sum+weight(i),0),target=open.at(-1)
 for(const i of open)if((roll-=weight(i))<0){target=i;break}
 const f=w.fronts[target],op=battle(s,target,n)
 if(!op)return
 op.threat=true
 const {record}=op
 f.threat={since:tick,due:tick+offensiveLasts}
 f.ops.unshift(op)
 log(s,tick,'Edmond','Kilrathi offensive in '+systems[target].name+' · '+composition(encounters[record][2]),target)
 emit('offensive',s.id,target)
}
export const seriesOf=[[1,12],[2],[3,9],[5],[4,10],[6,11],[8,9]]
// Lose enough ground and the Empire stops probing: it comes for the carrier,
// with bombers and capital ships from the start, until the line holds again.
const dire=30,steady=40
function turnOfTide(s,tick,emit){
 const w=s.war,t=tide(s)
 if(!w.dire&&t<dire){
  w.dire=true
  front(s).alert=Math.max(2,front(s).alert)
  voiced(s,tick,'fleet','We are losing Enigma. Thrakhath will send everything he has at you now, Concordia. Hold the line.','',undefined,'14th Fleet')
  log(s,tick,'Tolwyn','Sector at '+t+'% · Expect attacks in strength on Concordia')
  emit('sectorFalling',s.id,t)
 }else if(w.dire&&t>=steady){
  w.dire=false
  voiced(s,tick,'fleet','The line is holding. You bought us this sector back, Concordia.','',undefined,'14th Fleet')
  log(s,tick,'Tolwyn','Sector at '+t+'% · The line holds')
  emit('sectorHolds',s.id,t)
 }
}
export function runWar(s,tick,emit){
 const w=s.war
 if(!w||!s.fleet?.active||s.jump)return
 for(const [i,f] of w.fronts.entries())if(f.threat&&tick>=f.threat.due&&i!==s.system){
  f.threat=null
  const at=f.ops.findIndex(o=>o.threat)
  if(at>=0)f.ops.splice(at,1)
  log(s,tick,'Edmond','No help reached '+systems[i].name+' · '+change(s,i,-16),i)
  emit('frontLost',s.id,i)
 }
 if(tick>=w.due)offensive(s,tick,emit)
 turnOfTide(s,tick,emit)
}
// Systems under attack come first, the most urgent ahead of the rest.
export function urgent(s){
 return s.war.fronts.map((f,i)=>[i,f.threat?.due]).filter(([i,due])=>due!=null&&i!==s.system).sort((a,b)=>a[1]-b[1])[0]?.[0]
}
export function jumped(s){
 const w=s.war
 if(!w)return
 w.days+=4+(w.days*3+s.system)%5
 // A jump shakes off whoever was tracking the carrier.
 for(const f of w.fronts)f.alert=w.dire?2:1
 for(const f of w.fronts)f.ops=f.ops.filter(o=>o.task!=='rescue')
 w.visit={served:hostile(s.system),fought:false}
 if(w.withdrawn)w.withdrawn--
 const f=front(s)
 // Coming back to a front that is not secure, there is always a target.
 if(!f.ops.length&&f.hold<80&&!hostile(s.system)){
  const op=battle(s,s.system,++w.serial)
  if(op)f.ops.push(op)
 }
 beacon(s,s.sectorTick??0)
}
export function validateWar(s){
 const w=s.war
 if(w&&!w.base)Object.assign(w,{found:false,won:false,withdrawn:0,base:{armor:fortress}})
 const whole=n=>Number.isSafeInteger(n)&&n>=0
 if(w===undefined)return
 if(w?.base?.armor>fortress)w.base.armor=fortress
 if(!w||![w.days,w.serial,w.due].every(whole)||![w.withdrawn,w.base?.armor].every(whole)||![w.found,w.won].every(v=>typeof v==='boolean')||!w.pilots||![w.visit?.served,w.visit?.fought].every(v=>typeof v==='boolean')||Object.entries(w.pilots).some(([id,p])=>!aces[id]||!whole(p?.met)||!whole(p.downs)||p.back!==undefined&&!whole(p.back))||
  !Array.isArray(w.fronts)||w.fronts.length!==systems.length||w.fronts.some(f=>!whole(f?.hold)||f.hold>100||f.last!==undefined&&!whole(f.last)||!whole(f.alert)||f.alert>3||!Array.isArray(f.ops)||f.ops.length>6||
   f.threat!==null&&![f.threat?.since,f.threat?.due].every(whole)||
   f.ops.some(o=>!['strike','defend','survey','rescue'].includes(o?.task)||(o.task==='rescue')!==(o.until!==undefined)||o.until!==undefined&&!whole(o.until)||o.reached!==undefined&&![0,1,2].includes(o.reached)||o.sweep!==undefined&&o.sweep!==true||!whole(o.tries)||o.task!=='survey'&&(!recordAt(o.record)||![0,1,2].includes(o.nav)))))throw Error('Invalid war')
}

// The state of every front, for the campaign display.
export const fronts=(s,tick)=>systems.map(({name},i)=>{
 const f=front(s,i),op=f.ops[0],left=f.threat?Math.max(0,Math.ceil((f.threat.due-tick)/3600)):0
 return {name,hold:f.hold,control:controlOf(s,i),threat:!!f.threat,
  next:op?opTitle(op)+(f.threat?i===s.system?' · Under attack':' · '+left+' min left':''):'Holding'}
})

// Title cards for the war: why this fight, and what it changed.
export function warCard(s,{type,relay}){
 if(!s.war)return null
 const f=front(s)
 if(type==='beacon')return ['Distress beacon','Confederation pilot adrift at Nav '+(relay+1)+' · Life support is running out']
 if(type==='sectorFalling')return ['Enigma is falling','Sector '+relay+'% · The Kilrathi are coming for Concordia']
 if(type==='sectorHolds')return ['The line holds','Sector '+relay+'% · Enigma is back in the fight']
 if(type==='campaign')return ['The war for Enigma','Hold six systems · Find the Kilrathi headquarters · Destroy it']
 if(type==='arrival'&&hostile(s.system)&&!s.war.won)return ['K’tithrak Mang','Stardate '+stardate(s)+' · Behind enemy lines']
 if(type==='arrival')return [systemOf(s).name+' System','Stardate '+stardate(s)+' · '+theater[s.system].world+' · '+control(f.hold)]
 if(type==='raidOver')return relay?[number(relay)+' got away','They know where Concordia is · '+(f.alert>1?'expect bombers or capital ships':'expect another wave')]:
  ['Position secure','Nobody left to report where Concordia is']
 if(type==='aceSighted'){
  const p=Object.entries(aces).map(([id,a])=>a.name===relay&&s.war.pilots[id]).find(Boolean)
  return [relay,p?.met>1?'Back in the cockpit · encounter '+p.met:'Kilrathi ace · '+aceNote(relay)]
 }
 if(type==='aceDown')return [relay+' is down',Object.entries(aces).some(([id,a])=>a.name===relay&&s.war.pilots[id]?.dead)?'The Empire has lost one of its best':aces.thrakhath.name===relay?'The prince ejected · the Empire will come back for him':'No body, no wreck to check · he may have ejected']
 if(type==='opWon'&&relay==='Starbase assault')return ['K’tithrak Mang is destroyed','Enigma Sector is free · Stardate '+stardate(s)]
 if(type==='opWon'&&relay==='Ralatha pursuit')return ['Jump point found','The coordinates of K’tithrak Mang · Kilrathi sector headquarters']
 if(type==='opWon'&&hostile(s.system))return [relay+' · Success','The way to the starbase is open']
 if(type==='opLost'&&hostile(s.system))return ['Assault repelled','Starbase hull '+Math.ceil(100*s.war.base.armor/fortress)+'% · Concordia withdraws']
 if(type==='opWon'&&relay==='Search and rescue')return ['Pilot recovered',(s.war.rescued===1?'First rescue':s.war.rescued+' rescued')+' · Back aboard Concordia']
 if(type==='opLost'&&relay==='Search and rescue')return ['Beacon silent','Missing in action']
 if(type==='opWon')return [relay+' · Success',systemOf(s).name+' · '+control(f.hold)+' · '+f.hold+'%']
 if(type==='opLost')return [relay+' · Failed',systemOf(s).name+' · '+control(f.hold)+' · '+f.hold+'%']
 if(type==='offensive')return ['Kilrathi offensive',systems[relay].name+' under attack · '+composition(recordOf(front(s,relay).ops.find(o=>o.threat))[2])]
 if(type==='frontLost')return [systems[relay].name+' · Ground lost','No help arrived · '+control(front(s,relay).hold)+' · '+front(s,relay).hold+'%']
 return null
}
const aceNote=name=>({'Rakti Blooddrinker':'flies a Sartha over Heaven’s Gate','Kur Human-Killer':'flies a Grikath against Ghorah Khar','Khasra Redclaw':'of the royal clan Kiranka','Prince Thrakhath':'heir to the throne of Kilrah, in his Bloodfang'})[name]
