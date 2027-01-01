import {priorities,priorityHints,detection} from './reactor.js'
// Interactive bridge terminals. Each officer's console draws one working
// screen; the captain clicks its own glass. Controls are drawn into the
// canvas and registered as hit boxes in logical (768 wide) coordinates.
import {charted,systems,systemOf,followsJump,airborne} from './systems.js'
import {kps,types} from './campaign.js'
import {driveLimit,overheated,wrap} from './flight.js'
import {range} from './sim.js'
import {panel,communications,cyan,green,amber,caution,alarm,clock,deg,meters,speed,phase,unit,distance} from './displays.js'
import {callsign} from './instruments.js'
import {hold,charged} from './ptc.js'
import {fronts} from './war.js'

export const consoleTitles=['CONN / HELM','NAV / JUMP','COMM / ALS','FLIGHT OPS','ENGINEERING','COMMAND','TACTICAL']
export const consolePalettes=[cyan,cyan,green,cyan,amber,cyan,cyan]

// Buttons look like lit console keys. A disabled key stays visible but dark.
function keys(c,p,ui,i){
 const hits=ui?(ui.hits[i]=[]):[]
 const hover=ui?.hover?.i===i?ui.hover:null
 const k={button,zone,hover,hint:''}
 // Pointing at a key explains it on the terminal's status line.
 function button(x,y,w,h,label,act,{on=false,off=false,size=15,color=p.ink,hint=''}={}){
  const hot=hover&&hover.x>=x&&hover.x<=x+w&&hover.y>=y&&hover.y<=y+h
  if(hot&&hint)k.hint=(off?'UNAVAILABLE  /  ':'')+hint
  const lit=hot&&!off
  p.box(x,y,w,h,on?color+'6a':lit?color+'38':p.grid)
  c.strokeStyle=off?p.dim+'55':on?p.white:color;c.lineWidth=lit||on?2:1.2
  c.strokeRect(x+.5,y+.5,w-1,h-1)
  p.text(x+w/2,y+h/2+size*.36,label,size,off?p.dim+'99':on||lit?p.white:color,w-8,'center')
  if(!off&&act)hits.push({x,y,w,h,act,label})
 }
 // A click anywhere in a region; act receives logical coordinates.
 function zone(x,y,w,h,act,hint=''){
  hits.push({x,y,w,h,act,zone:true})
  if(hint&&hover&&hover.x>=x&&hover.x<=x+w&&hover.y>=y&&hover.y<=y+h&&!k.hint)k.hint=hint
 }
 return k
}
const lines=(text,width)=>{
 const out=[];let row=''
 for(const word of String(text).split(/\s+/)){
  if(row&&(row+' '+word).length>width){out.push(row);row=word}else row=row?row+' '+word:word
 }
 if(row)out.push(row)
 return out
}

function helm(c,p,s,ui,k){
 const {box,text,right,meter,dim,ink,white}=p,{button,zone}=k
 // Heading tape: click a bearing to order it.
 for(let j=-7;j<=7;j++){
  const x=384+47*j-(s.h%5)*9.4
  box(x,46,2,13,ink)
  text(x-14,79,deg(Math.floor(s.h/5)*5+j*5),15,dim,38)
  if(j<7)for(let k=1;k<5;k++)box(x+k*9.4,46,1,6,dim)
 }
 box(382,40,4,22,white)
 const ordered=384+(wrap(s.order-s.h+180)-180)*47/5
 if(ordered>40&&ordered<728){c.fillStyle=caution;c.beginPath();c.moveTo(ordered,62);c.lineTo(ordered-7,72);c.lineTo(ordered+7,72);c.fill()}
 zone(40,38,688,48,x=>ui.do.heading(wrap(s.h+(x-384)*5/47)),'Click a bearing on the tape to steer to it')
 const limit=kps(driveLimit(s))
 const block=(x,name,value,label,set)=>{
  text(x,110,name,15,dim);text(x,142,value,28,white,224)
  text(x,164,label,14,dim);right(x+222,164,set,16,ink)
 }
 block(16,'COURSE',deg(s.h),'ORDER',deg(s.order))
 ;[-10,-1,1,10].forEach((d,j)=>button(16+j*57,174,52,28,(d>0?'+':'−')+Math.abs(d)+'°',()=>ui.do.heading(wrap(s.order+d)),{off:!!s.jump,hint:'Turn the ordered course '+Math.abs(d)+'° '+(d>0?'to starboard':'to port')}))
 block(268,'SPEED',speed(s)+' KPS','SET / LIMIT '+limit,kps(s.speed)+' KPS')
 ;[-5,-1,1,5].forEach((d,j)=>button(268+j*57,174,52,28,(d>0?'+':'−')+Math.abs(d),()=>ui.do.speed(Math.max(0,Math.min(48,s.speed+d/2.083))),{off:!!s.jump,hint:(d>0?'Raise':'Lower')+' the set speed by '+Math.abs(d)+' KPS'}))
 text(520,110,'NAV APPROACH',15,dim)
 systemOf(s).nav.forEach((_,j)=>button(520+j*77,120,72,32,'NAV '+(j+1),()=>ui.do.navigate(j),{on:s.target===j,off:!!s.jump,hint:'Steer to Nav '+(j+1)+' and brake on arrival'}))
 button(520,174,108,28,'MANUAL',()=>ui.do.heading(s.order),{on:s.target==null,off:!!s.jump,hint:'Drop the nav approach and hold the ordered course'})
 button(634,174,118,28,'ALL STOP',()=>ui.do.speed(0),{off:!!s.jump||!s.speed,color:caution,hint:'Bring the carrier to a stop'})
 text(16,243,'DRIVE',15,dim);meter(84,232,360,s.power[0]/6,ink,24)
 right(750,243,s.speed>driveLimit(s)?'DRIVE LIMITED':s.target==null?'MANUAL COURSE':'AUTO / NAV '+(s.target+1),17,caution)
}

function jumps(c,p,s,craft,ui,k){
 const {box,text,right,dim,ink,white}=p,{button}=k
 const X=12,Y=42,W=372,H=220
 box(X,Y,W,H,'#020c15')
 for(let i=1;i<=40;i++)box(X+(i*61.8%100)*W/100,Y+(i*i*3.72%100)*H/100,1.5,1.5,'#badcff66')
 const at=i=>[X+systems[i].x*W/100,Y+systems[i].y*H/100]
 const from=s.system??0,target=s.jump?s.jump.to:ui.star
 if(target!=null&&target!==from){
  const [a,b]=at(from),[u,v]=at(target)
  c.setLineDash([6,5]);c.strokeStyle=caution;c.lineWidth=1.6;c.beginPath();c.moveTo(a,b);c.lineTo(u,v);c.stroke();c.setLineDash([])
 }
 systems.forEach((sys,i)=>{
  if(!charted(s,i))return
  const [x,y]=at(i),here=i===from,picked=i===target
  const out=craft.filter(a=>a.away?.system===i).length
  c.fillStyle='#'+sys.sun.toString(16).padStart(6,'0');c.beginPath();c.arc(x,y,here?6:5,0,Math.PI*2);c.fill()
  if(here||picked){c.strokeStyle=here?white:caution;c.lineWidth=1.5;c.beginPath();c.arc(x,y,11,0,Math.PI*2);c.stroke()}
  text(x,y+25,sys.name+(out?' · '+out+' OUT':''),13,here?white:picked?caution:out?alarm:ink,120,'center')
  if(!here&&!s.jump)k.zone(x-44,y-14,88,48,()=>{ui.star=i},'Plot a jump to '+sys.name)
 })
 const to=systems[target]
 text(398,62,'ROUTE',15,dim)
 text(398,88,systemOf(s).name+(to&&target!==from?'  →  '+to.name:''),19,white,356)
 const plotted=to&&target!==from,ready=plotted&&!s.jump
 const outNow=craft.filter(airborne).length,waiting=craft.filter(a=>a.away?.system===target).length
 text(398,115,plotted?(to.station?.name??'No station'):'Select a star on the chart',16,ink,356)
 box(398,130,356,1)
 text(398,155,'FIGHTERS OUT',14,dim)
 right(754,155,String(outNow),17,outNow?caution:white)
 text(398,179,'AWAITING RECOVERY AT DESTINATION',14,dim)
 right(754,179,plotted?String(waiting):'-',17,waiting?caution:white)
 const status=s.jump?.phase==='jump'?'Jump in progress':s.jump?.phase==='charge'?'Charging · '+Math.floor(s.reactor.jump)+'%':s.jump?'Recalling wings':
  outNow?'Jump now leaves '+craft.filter(a=>airborne(a)&&!followsJump(a)).length+' behind.':'No local flights to recall.'
 text(398,201,status,15,s.jump||outNow?caution:ink,356)
 if(['recall','charge'].includes(s.jump?.phase))button(398,212,356,34,'CANCEL JUMP',()=>ui.do.jump(null,'cancel'),{color:caution,hint:'Stay in this system; recovery continues'})
 else{
  button(398,212,196,34,'RECALL FIRST & JUMP',()=>ui.do.jump(target,'recall'),{off:!ready,hint:'Recall every fighter, then jump once all are aboard'})
  button(600,212,154,34,'JUMP NOW',()=>ui.do.jump(target,'now'),{off:!ready,color:caution,hint:'Jump at once; fighters still out stay behind'})
 }
}

function comms(c,p,s,craft,t,ui,k){
 const {box,text,right,dim,white}=p,{button}=k
 communications(c,p,s,craft,t)
 // Replace the event list with the officer's controls and the command log.
 box(232,166,536,100,p.bg)
 const b=s.command,waiting=b?.distress?.status==='waiting'
 if(waiting){
  button(241,172,250,32,'DIVERT FLIGHT',()=>ui.do.captain('escort'),{color:caution,hint:'Send a flight to escort the ship in distress'})
  button(501,172,250,32,'RELAY CALL',()=>ui.do.captain('relay'),{color:caution,hint:'Pass the call to the fleet; no fighters leave'})
 }else button(241,172,510,32,'SITUATION REPORT',()=>ui.do.captain('report'),{hint:'Edmond reports the system, fighters ready and current activity'})
 if(waiting){
  lines(ui.call?.()??'',58).slice(0,2).forEach((l,j)=>text(241,228+j*22,l,15,caution,510))
  return
 }
 ;(b?.log??[]).slice(-2).reverse().forEach((e,j)=>{
  const y=228+j*22
  text(241,y,clock(e.tick/60),13,dim,80)
  text(316,y,e.by+'  /  '+e.text,14,j?dim:white,436)
 })
}

function flightOps(c,p,s,craft,ui,k){
 const {box,text,right,dim,ink,white}=p,{button}=k
 const cols=[12,102,212,350]
 ;['UNIT','PILOT','STATE','RANGE'].forEach((h,j)=>text(cols[j],58,h,13,dim))
 box(12,64,450,1)
 craft.forEach((a,j)=>{
  const y=84+j*21,color=a.fault?alarm:a.mode==='bay'?ink:white
  text(cols[0],y,unit(a)+' '+(types[a.type]??'').slice(0,3),14,color,88)
  text(cols[1],y,a.pilot.callsign,14,color,106)
  text(cols[2],y,phase(a),14,color,134)
  right(462,y,a.mode==='bay'?a.frame?'BAY':'LIFT':a.away?systemOf(a.away).name:meters(distance(a,s)),14,color,110)
 })
 box(474,44,1,160)
 ui.flights.forEach((f,n)=>{
  const y=48+n*52
  text(484,y+16,f.name,15,white,110);text(484,y+36,f.state,12,f.up?caution:dim,124)
  button(600,y,76,22,f.order.textContent.toUpperCase(),()=>f.order.click(),{off:f.order.disabled,on:f.up,color:f.up?caution:ink,hint:f.up?'Recall '+f.name+' to the carrier':'Launch '+f.name+' to patrol near Concordia'})
  button(680,y,76,22,'PATROL',()=>f.nav.click(),{off:f.nav.style.visibility==='hidden',hint:'Send '+f.name+' through Nav 1, 2 and 3, then home'})
  const station=systemOf(s).station
  button(600,y+24,76,21,'TO STATION',()=>ui.do.roundTrip('station',n),{size:12,off:!f.canVisit||!station,
   hint:station?'Fly '+f.name+' to '+station.name+' and back':'No station in this system'})
  button(680,y+24,76,21,'TO CRUISER',()=>ui.do.roundTrip('gettysburg',n),{size:12,off:!f.canVisit||ui.el('visitGettysburg').disabled,
   hint:'Fly '+f.name+' to Gettysburg and back while the cruiser is in system'})
 })
 const el=ui.el
 const defense=el('watch').classList.contains('on')
 const wing=[['launch','LAUNCH WING','Launch every ready flight at once; they patrol until recalled'],
  ['recallAll','RECALL WING','Call every flight back to the carrier'],
  ['watch',null,defense?'End the rotation and recall everyone':'Angel keeps one pair on station and launches its relief on time']]
 const slot=752/wing.length
 wing.forEach(([id,label,hint],j)=>{
  const b=el(id)
  button(12+j*slot,208,slot-6,28,(label??b.textContent).toUpperCase(),()=>b.click(),{off:b.disabled,on:b.classList.contains('on'),hint})
 })
 const lo=el('loadout'),order=ui.wingOrder()
 button(12,240,232,24,'LOADOUT  ›  '+(lo.selectedOptions[0]?.textContent.split(' ·')[0]??'').toUpperCase(),()=>ui.do.loadout(),
  {off:lo.disabled,hint:'Switch the air wing plan; all pilots must be aboard and ready'})
 // One wing-order control: pick the order with the arrows, transmit with the inner key.
 c.strokeStyle=p.dim;c.lineWidth=1.2;c.strokeRect(250.5,238.5,372,27)
 button(253,241,24,22,'‹',()=>ui.do.cycleOrder(-1),{size:14,hint:'Previous wing order'})
 text(282,257,'ORDER',11,dim)
 text(412,258,order.toUpperCase(),14,white,190,'center')
 button(509,241,24,22,'›',()=>ui.do.cycleOrder(1),{size:14,hint:'Next wing order'})
 button(538,241,82,22,'SEND ▸',()=>ui.do.sendOrder(),{off:!!s.jump,color:caution,size:13,hint:'Transmit “'+order+'” to the flights that are out'})
 button(628,240,128,24,'BRIEFING',()=>ui.do.briefing(),{hint:'Open Angel’s pilot briefing room'})
}

function engineering(c,p,s,craft,ui,k){
 const {box,text,right,meter,dim,ink,white}=p,{button}=k
 ;['DRIVE','DECK','SENSORS','CORE °C'].forEach((label,j)=>{
  const y=66+j*35,f=j===3?s.heat/100:s.power[j]/6
  text(15,y,label,16,dim)
  if(j<3){
   button(100,y-20,30,26,'−',()=>ui.do.power(j,-1),{off:s.power[j]<=1,hint:'Take a power bar from '+label.toLowerCase()})
   button(358,y-20,30,26,'+',()=>ui.do.power(j,1),{off:s.power[j]>=6,hint:'Give '+label.toLowerCase()+' a bar from the largest other system'})
  }
  meter(138,y-14,j===3?250:212,f,j===3&&overheated(s)?alarm:ink,24,14)
  right(462,y,j===3?s.heat.toFixed(1):s.power[j]+' / 6',17,white)
 })
 box(476,45,1,207)
 const r=s.reactor
 ;[['MAX KPS / SCAN',kps(driveLimit(s))+' / '+meters(range(s))],['DETECTION',meters(detection(s))],
   ['SHIELDS',Math.floor(r.shields)+'%'],['WEAPONS',Math.floor(r.weapons)+'%'],['JUMP',Math.floor(r.jump)+'%']].forEach(([key,v],j)=>{
  text(490,62+j*24,key,15,dim);right(752,62+j*24,v,17,white)
 })
 priorities.forEach((v,i)=>button(14+i*92,187,88,29,v.toUpperCase(),()=>ui.do.priority(v),{
  on:r.priority===v,size:14,hint:priorityHints[i]}))
 const auto=!!s.command?.autoPower
 const loading=s.ptc?.phase==='charge',why=hold(s)
 button(624,184,128,32,loading?'STAND DOWN '+Math.floor(charged(s)*100)+'%':'FIRE CANNON',()=>ui.do.captain('cannon'),{on:loading,off:!loading&&!!why,color:caution,size:13,
  hint:loading?'Stop charging the Phase-Transit Cannon and give the helm back':'Phase-Transit Cannon (Shift+X)  ·  '+(why||'one shot kills any ship; empties the weapon reserve')})
 button(490,184,128,32,auto?'TAKE POWER':'DELEGATE',()=>ui.do.captain('power'),{on:auto,hint:auto?'Take back manual control of the reactor':'Let Iqbal manage heat, reserves and power distribution'})
 text(15,246,overheated(s)?'LIMIT / THRUST 65% / CHARGE 50%':auto?s.command.staff.engineering.intent.toUpperCase():'MANUAL / '+r.priority.toUpperCase(),17,overheated(s)?alarm:ink,450)
 right(752,246,r.debris?'DEBRIS INBOUND × '+r.debris:s.ops.incident?.component??'NO FAULT REPORT',15,ink,265)
}

function command(c,p,s,craft,ui,k){
 const {box,text,right,dim,ink,white}=p,{button}=k
 const m=ui.mission()
 text(14,60,m.mode,15,dim,450)
 lines(m.text,46).slice(0,3).forEach((l,j)=>text(14,86+j*22,l,17,white,450))
 const line=s.war&&fronts(s,(s.sectorTick??0))[s.system]
 box(14,152,450,1)
 text(14,174,'COMMAND LOG',14,dim)
 if(line)right(464,174,line.control.toUpperCase()+' '+line.hold+'%',14,line.threat||line.hold<30?alarm:line.hold<55?caution:ink)
 const orders=(s.command?.log??[]).filter(e=>e.role==='executive'||e.role==='fleet').slice(-3).reverse()
 if(!orders.length)text(14,198,'Awaiting orders',15,ink)
 orders.forEach((e,j)=>text(14,198+j*22,clock(e.tick/60)+'  '+e.text,14,j?dim:ink,450))
 box(476,45,1,207)
 const f=ui.fleet(),b=s.command
 button(490,46,264,28,f.label,()=>ui.do.fleet(),{off:f.off,on:f.active,color:caution,
  hint:f.active?'Take the conn back from 14th Fleet automation':'Hand helm, flights and jumps to the 14th Fleet relief campaign'})
 button(490,79,264,28,b?.meet?'RENDEZVOUS ORDERED':'CONVOY RENDEZVOUS',()=>ui.do.captain('meet'),{on:!!b?.meet,hint:'Intercept the convoy and hold 370 m off it'})
 button(490,112,264,28,'CONTINUOUS PATROL',()=>ui.do.captain('patrol'),{hint:'Angel rotates pairs on station until told otherwise'})
 button(490,145,264,28,b?.prepare?'JUMP PREP ORDERED':'RECALL & PREPARE JUMP',()=>ui.do.captain('prepare'),{on:!!b?.prepare,hint:'Recall the wing and ready the ship to jump'})
 button(490,178,264,28,'READY TO DEPART?',()=>ui.do.captain('delay'),{hint:'Shaw names anything stopping the ship from leaving'})
 button(490,211,129,28,'FLEET BOARD',()=>ui.do.fleetBoard(),{hint:'14th Fleet routes, deliveries and standing orders'})
 button(625,211,129,28,'CREW REPORTS',()=>ui.do.crew(),{hint:'Crew files and officer reports'})
}

// Desk consoles, in watch order. ui carries hit boxes, hover and actions.
export function terminal(c,i,s,craft,wing,t,ui){
 const officer=wing?s.ops.officers[i]:null
 const scale=c.canvas.width/768
 c.setTransform(scale,0,0,scale,0,0)
 panel(c,768,300,consolePalettes[i],p=>{
  p.heading(consoleTitles[i],clock(t))
  if(officer)p.text(393,21,officer.rank+' '+officer.name,16,p.dim,245)
  const k=keys(c,p,ui,i)
  if(!ui){p.footer('CVS-65','',p.white);return}
  switch(i){
   case 0:helm(c,p,s,ui,k);break
   case 1:jumps(c,p,s,craft,ui,k);break
   case 2:comms(c,p,s,craft,t,ui,k);break
   case 3:flightOps(c,p,s,craft,ui,k);break
   case 4:engineering(c,p,s,craft,ui,k);break
   case 5:command(c,p,s,craft,ui,k)
  }
  const note=k.hint||ui.refusal?.()
  if(note){
   p.box(9,268,750,1,p.dim)
   p.text(11,291,note,15,caution,746)
  }else p.footer('CVS-65   /   '+systemOf(s).name.toUpperCase(),officer?.task??'',s.ops.incident&&i>=2?caution:p.white)
 })
}

// The wall board: the tactical chart with nav approach keys.
export function tactical(c,s,craft,t,ui){
 const scale=c.canvas.width/768
 c.setTransform(scale,0,0,scale,0,0)
 panel(c,768,512,cyan,p=>{
  const {box,text,right,dim,ink,white}=p
  p.heading('TACTICAL  /  '+systemOf(s).name.toUpperCase(),'CVS-65   /   '+clock(t),42,22)
  const k=keys(c,p,ui,6),{button,zone}=k
  const X=14,Y=52,S=420
  box(X,Y,S,S,'#020c15')
  const chart=ui?.chart?.()
  if(chart)c.drawImage(chart,X,Y,S,S)
  c.strokeStyle=p.dim;c.lineWidth=1;c.strokeRect(X+.5,Y+.5,S-1,S-1)
  if(ui)zone(X,Y,S,S,(x,y)=>ui.do.chart((x-X)/S,(y-Y)/S),'Click a point to steer toward it, or a nav diamond to approach it')
  text(452,76,'NAV POINTS',15,dim)
  const scan=ui?.surveys?.()??[]
  systemOf(s).nav.forEach(([x,z],j)=>{
   const y=88+j*44,pct=Math.floor((scan[j]??0)*100)
   text(452,y+19,'NAV '+(j+1),17,s.target===j?caution:white,80)
   text(452,y+37,meters(Math.hypot(x-s.x,z-s.z))+'  ·  '+pct+'%',13,pct===100?'#6affe1':dim,150)
   if(ui)button(616,y+4,138,34,s.target===j?'APPROACHING':'APPROACH',()=>ui.do.navigate(j),{on:s.target===j,off:!!s.jump,hint:'Steer to Nav '+(j+1)+' and brake on arrival'})
  })
  box(452,226,302,1)
  text(452,250,'CONTACTS',15,dim)
  const contacts=ui?.contacts?.()??[]
  contacts.slice(0,6).forEach((a,j)=>{
   const y=276+j*26
   text(452,y,a.name,15,a.kind==='hostile'?'#ff8b23':a.kind==='contact'?caution:a.kind==='escort'?'#bdcad6':'#76e2bc',190)
   right(754,y,meters(Math.hypot(a.x-s.x,a.z-s.z)),15,white,100)
  })
  if(ui){
   text(452,437,'ROUND TRIP  /  READY PAIR',14,dim)
   const station=systemOf(s).station
   button(452,446,146,28,station?.name.replace(' Station','').toUpperCase()??'STATION',()=>ui.do.roundTrip('station'),
    {off:!station||!ui.flights.some(f=>f.canVisit),hint:'Visit local station and return (M)'})
   button(604,446,150,28,'GETTYSBURG',()=>ui.do.roundTrip('gettysburg'),
    {off:ui.el('visitGettysburg').disabled,hint:'Visit cruiser and return (Shift+M)'})
  }
  text(14,494,'HDG '+deg(s.h)+'   ORDER '+deg(s.order)+'   '+speed(s)+' KPS',16,white,420)
  right(754,494,k.hint||'CLICK CHART TO STEER',14,k.hint?caution:dim,300)
 })
}
