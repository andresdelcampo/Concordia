import {systemOf} from './systems.js'
import {kps,types,localTraffic} from './campaign.js'
import {als,driveLimit,overheated,rad,wrap} from './flight.js'
import {range,radarScale} from './sim.js'
import {detectedRaiders} from './warband.js'
import {deckTask,runway} from './deck.js'
import {travelTicks,legTicks} from './storage.js'
import {destinationOf} from './missions.js'
import {callsign,profile,portrait,traffic,feed,line,circle} from './instruments.js'

// Common glass, in logical pixels. Keep the matrix fixed to the physical
// canvas so scaled cockpit windows don't produce moving interference bands.
const green=['#73ffad','#57bd89','#174333','#03140f','#deffeb']
const cyan=['#65ddff','#61a8c9','#16394e','#03111d','#dff7ff']
const amber=['#ffc768','#d79d5a','#503720','#160f07','#fff3d4']
const caution='#ffc05a',alarm='#ff6556'
const plotted=(s,craft)=>[...localTraffic(s,craft),...detectedRaiders(s)]
const clock=t=>new Date(t*1000).toISOString().slice(11,19)
const deg=h=>String(Math.round(wrap(h))%360).padStart(3,'0')+'°'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const bearing=(a,b)=>wrap(Math.atan2(b.x-a.x,a.z-b.z)/rad)
const meters=n=>Math.round(n)+' M'
const velocity=(a,s)=>kps(Math.hypot(a.vx-s.vx,a.vy,a.vz-s.vz))
const unit=a=>callsign(a).replace(/^(.)\w+ /,'$1')
const speed=s=>kps(Math.hypot(s.vx,s.vz))
const percent=n=>Math.round(n)+'%'
const phase=a=>a.deck.wave?'HOLD':a.final?'FINAL':deckTask(a)
function closing(a,target,dist){
 if(!dist)return 0
 const dot=(a.vx-(target.vx??0))*(target.x-a.x)+
  (a.vy-(target.vy??0))*(target.y-a.y)+(a.vz-(target.vz??0))*(target.z-a.z)
 return kps(dot/dist)
}
const matrices=new WeakMap()
function panel(c,W,H,palette,draw){
 const [ink,dim,grid,bg,white]=palette
 c.save()
 c.beginPath();c.rect(0,0,W,H);c.clip()
 function box(x,y,w,h,color=grid){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function text(x,y,value,size=17,color=ink,width=W-x,align='left'){
  c.font='500 '+size+'px Consolas, monospace'
  c.fillStyle=color;c.textAlign=align
  c.fillText(String(value).toUpperCase(),x,y,width)
 }
 const right=(x,y,value,size,color,width=x)=>text(x,y,value,size,color,width,'right')
 function meter(x,y,w,f,color=ink,n=16,h=10){
  const count=Math.round(n*f)
  if(count)box(x-1,y-2,count*w/n+1,h+4,color+'23')
  for(let j=0;j<n;j++)box(x+j*w/n,y,w/n-1.6,h,j<count?color:grid)
 }
 function heading(title,id,height=33,size=18){
  const cut=W*.47
  box(0,0,4,height,ink)
  line(c,0,height,cut,height,dim,1.3)
  line(c,cut,height,cut+9,height-7,dim,1.3)
  box(cut+9,height-7,W-cut-9,1,dim)
  text(11,height-9,title,size,white,cut-10)
  right(W-10,height-12,id,size-1,ink,W-cut-24)
 }
 function footer(left,status,color=white,height=32,size=17){
  box(9,H-height,W-18,1,dim)
  text(11,H-9,left,size,dim,W*.42)
  right(W-10,H-9,status,size,color,W*.54)
 }
 box(0,0,W,H,bg)
 draw({ink,dim,grid,white,bg,box,text,right,meter,heading,footer})
 if(!matrices.has(c)){
  const tile=document.createElement('canvas')
  tile.width=tile.height=3
  const p=tile.getContext('2d')
  p.fillStyle='#00000024';p.fillRect(0,0,1,3);p.fillRect(1,0,2,1)
  matrices.set(c,c.createPattern(tile,'repeat'))
 }
 c.resetTransform()
 box(0,0,c.canvas.width,c.canvas.height,matrices.get(c))
 c.restore()
}

// Heading-up plan view. The central cockpit radar remains a separate
// angular display. Plot range here is horizontal distance in metres.
function plot(c,p,x,y,r,origin,targets,scale){
 const {ink,dim,grid,white,box}=p
 c.save();c.translate(x,y)
 for(let i=1;i<=4;i++)circle(c,0,0,r*i/4,i===4?dim:grid,1.3)
 for(let i=0;i<36;i++){
  c.rotate(Math.PI/18)
  box(-.65,-r,1.3,i%3===2?9:4,dim)
 }
 line(c,-r,0,r,0,grid);line(c,0,-r,0,r,grid)
 const h=origin.h*rad
 if(origin.kind==='carrier'){
  circle(c,0,0,r*range(origin)/scale,ink,1.3)
  systemOf(origin).nav.forEach(([x,z],i)=>{
   const angle=Math.atan2(x-origin.x,origin.z-z)-h
   const d=Math.min(.97,Math.hypot(x-origin.x,z-origin.z)/scale)*r
   const u=Math.sin(angle)*d,v=-Math.cos(angle)*d
   const color=origin.target===i?white:caution
   box(u-3,v-3,6,6,color)
   if(r>140)p.text(u*.72-9,v*.72+4,'N'+(i+1),13,color,21)
  })
 }
 for(const a of targets){
  if(a===origin||a.mode==='bay'||a.mode==='away')continue
  const dx=a.x-origin.x,dz=a.z-origin.z
  const angle=Math.atan2(dx,-dz)-h
  const d=Math.min(.97,Math.hypot(dx,dz)/scale)*r
  const u=Math.sin(angle)*d,v=-Math.cos(angle)*d
  const col=a.fault?alarm:a.kind==='fighter'?ink:a.kind==='carrier'?white:caution
  if(a.kind==='fighter'){
   const dir=(a.h-origin.h)*rad
   line(c,u,v,u+Math.sin(dir)*r*.13,v-Math.cos(dir)*r*.13,col,1.8)
   circle(c,u,v,3,col,1,true)
   if(r>140)p.text(u+(u>0?-28:7),v-4,unit(a),15,col,24)
  }else if(a.tag){
   const color=a.hostile?a.capital?'#ff8b23':alarm:a.kind==='contact'?caution:'#76e2bc'
   circle(c,u,v,a.hostile&&!a.capital?2.5:4,color,2,!!a.hostile)
   if(r>140&&(!a.hostile||a.capital))p.text(u+(u>0?-29:8),v+5,a.tag,14,color,24)
  }else{
   if(a.code){
    const dir=(a.h-origin.h)*rad
    line(c,u,v,u+Math.sin(dir)*r*.11,v-Math.cos(dir)*r*.11,col,1.5)
    if(r>140)p.text(u+(u>0?-29:8),v+5,a.code,15,col,24)
   }
   line(c,u-5,v,u,v-5,col,2);line(c,u,v-5,u+5,v,col,2)
   line(c,u+5,v,u,v+5,col,2);line(c,u,v+5,u-5,v,col,2)
  }
 }
 line(c,-5,6,0,-7,white,2);line(c,0,-7,5,6,white,2)
 c.restore()
}

export function localRadar(c,s,craft){
 panel(c,270,270,cyan,p=>plot(c,p,135,135,130,s,plotted(s,craft),radarScale(s)))
}

function wingTable(p,craft,s,x,y,w,compact=false){
 const {text,box,dim,white,ink}=p
 const rows=compact?[0,.23,.55,.81]:[0,.18,.42,.68,.85]
 function row(j,values,color){
  const top=y+26*j
  box(x,top+6,w,1)
  values.forEach((v,n)=>text(x+w*rows[n],top,v,j?17:15,color,w*((rows[n+1]??1)-rows[n])-5))
 }
 row(0,compact?['Unit','Pilot','State','Range']:['Unit','Pilot','State','Range','Rel KPS'],dim)
 craft.forEach((a,i)=>{
  const data=[callsign(a),a.pilot.callsign,phase(a),a.mode==='bay'?a.frame?'BAY':'LIFT':a.away?systemOf(a.away).name:meters(distance(a,s))]
  if(!compact)data.push(velocity(a,s))
  row(i+1,data,a.fault?alarm:a.mode==='bay'?ink:white)
 })
}

function helm(p,s){
 const {box,text,right,meter,dim,ink,white}=p
 for(let j=-7;j<=7;j++){
  const x=384+47*j-(s.h%5)*9.4
  box(x,46,2,13,ink)
  text(x-14,79,deg(Math.floor(s.h/5)*5+j*5),15,dim,38)
  if(j<7)for(let k=1;k<5;k++)box(x+k*9.4,46,1,6,dim)
 }
 box(382,40,4,22,caution)
 const limit=kps(driveLimit(s))
 ;[['COURSE',deg(s.h),'ORDER',deg(s.order)],['SPEED',speed(s)+' KPS','SET',kps(s.speed)+' KPS'],
   ['TURN',s.rate.toFixed(2)+'°/S','LIMIT',limit+' KPS']].forEach(([name,v,label,set],i)=>{
  const x=16+i*252
  text(x,112,name,16,dim);text(x,151,v,31,white)
  box(x,166,224,1);text(x,194,label,16,dim);right(x+221,194,set,19,ink)
 })
 text(16,239,'DRIVE',16,dim);meter(90,227,349,s.power[0]/6,ink,24)
 right(750,239,s.speed>driveLimit(s)?'DRIVE LIMITED':s.target==null?'MANUAL COURSE':'AUTO / NAV '+(s.target+1),18,caution)
}
function engineering(p,s,craft){
 const {box,text,right,meter,dim,ink,white}=p
 ;['DRIVE','DECK','SENSORS','CORE °C'].forEach((label,j)=>{
  const y=70+j*43,f=j===3?s.heat/100:s.power[j]/6
  text(15,y,label,17,dim)
  meter(111,y-14,246,f,j===3&&overheated(s)?alarm:ink,24,14)
  right(440,y,j===3?s.heat.toFixed(1):s.power[j]+' / 6',18,white)
 })
 box(462,45,1,207)
 ;[['MAX KPS',kps(driveLimit(s))],['ACT KPS',speed(s)],['SENSOR',meters(range(s))],['AIRBORNE',craft.filter(a=>a.mode!=='bay'&&a.mode!=='away').length],['POWER',s.power.reduce((a,b)=>a+b,0)]].forEach(([k,v],j)=>{
  text(483,69+j*36,k,16,dim);right(749,69+j*36,v,19,white)
 })
 text(15,244,overheated(s)?'THERMAL LIMIT / THRUST 65%':'THERMAL CONTROL / NOMINAL',18,overheated(s)?alarm:ink)
 right(749,244,s.ops.incident?.component??'NO FAULT REPORT',16,ink,265)
}
function navigation(c,p,s,craft,command){
 const {text,right,box,dim,ink,white}=p
 plot(c,p,382,148,104,s,plotted(s,craft),radarScale(s))
 text(14,60,command?'FLIGHT WATCH':'LOCAL / '+meters(radarScale(s)),16,dim)
 craft.forEach((a,j)=>{
  text(14,89+j*29,callsign(a),17,a.fault?alarm:ink)
  right(250,89+j*29,command?phase(a):a.mode==='bay'?'BAY':a.away?systemOf(a.away).name:meters(distance(a,s)),17,white,135)
 })
 text(517,60,command?'COMMAND LOG':'RELAY / BRG / DIST',16,dim)
 if(command){
  const orders=s.ops.orders.slice(-3).reverse()
  if(!orders.length)text(517,99,'AWAITING ORDERS',17)
  orders.forEach((o,j)=>{
   text(517,90+j*40,o.type,16,white,111)
   right(751,90+j*40,o.status,15,ink,115)
   box(517,100+j*40,234,1)
  })
 }else systemOf(s).nav.forEach(([x,z],j)=>{
  const y=94+j*39,col=s.target===j?caution:ink
  text(517,y,'N0'+(j+1),17,col);text(577,y,deg(bearing(s,{x,z})),17,col)
  right(751,y,meters(Math.hypot(x-s.x,z-s.z)),17,col)
 })
 text(517,218,'HDG '+deg(s.h),17,white)
 right(751,218,speed(s)+' KPS',17,white)
 text(517,247,'X '+Math.round(s.x),15,dim);right(751,247,'Z '+Math.round(s.z),15,dim)
}

function communications(c,p,s,craft,t){
 const {text,right,box,dim,white}=p
 const msg=traffic(s,craft,t),transmitting=msg?.name==='Major Edmond'
 if(msg&&!transmitting)portrait(c,13,49,185,msg.name,t,msg)
 else{
  const color=transmitting?caution:p.ink
  for(const r of [30,51,72])circle(c,110,132,r,p.grid,2)
  circle(c,110,132,7,color,4)
  for(const d of [-1,1])for(const r of [23,39,55]){
   const a=d<0?Math.PI:0
   c.beginPath();c.arc(110,132,r,a-.68,a+.68);c.strokeStyle=color;c.lineWidth=4;c.stroke()
  }
  text(110,236,transmitting?'TRANSMITTING':'LISTENING',17,color,190,'center')
 }
 text(241,65,transmitting?'TX / CONCORDIA':msg?'RX / '+msg.name:'MONITOR / CONCORDIA',19,white,340)
 right(752,65,'PATROL NET',16,dim)
 box(241,78,510,1)
 text(241,105,msg?.text??'Channel clear',18,white,507)
 const priority=craft[s.ops.incident?.slot]
 const inbound=craft.find(a=>a.mode==='land')??craft.find(a=>a.final)??
  (priority&&priority.mode!=='away'&&priority.mode!=='bay'?priority:craft.find(a=>a.mode==='return'))
 text(241,146,inbound?callsign(inbound)+' / '+phase(inbound):'NO INBOUND TRAFFIC',17)
 right(752,146,'ALS / '+(inbound?als(inbound):'STANDBY'),17,caution)
 box(241,162,510,1)
 s.ops.history.slice(-3).reverse().forEach((e,j)=>{
  const y=187+j*27
  text(241,y,clock(e.tick/60),15,dim)
  text(342,y,craft.find(a=>a.id===e.id)?.pilot.callsign??'CONN',16,white,138)
  right(752,y,e.type,16,dim,260)
 })
}

function flightOps(c,p,s,craft,wing){
 const {text,dim,white,box}=p
 const f=craft[s.ops.incident?.slot]??craft.find(a=>a.mode!=='bay'&&a.mode!=='away')??craft[0]
 if(wing&&f.frame)profile(c,f,wing[f.i],107,134,160)
 else{
  text(16,87,wing?'TRANSFER':'FIGHTER WING',18,white)
  craft.forEach((a,i)=>box(17+i%3*57,110+Math.floor(i/3)*40,47,30,a.mode==='bay'?dim:p.grid))
 }
 text(13,248,unit(f)+' / '+(wing?types[f.type]:phase(f)),17,white,185)
 wingTable(p,craft,s,213,60,544)
 if(wing)for(const d of [-1,1]){
  const active=craft.find(a=>(a.mode==='launch'||a.mode==='land'||a.final)&&runway(a.stand)===d)
  text(d<0?213:482,251,(d<0?'PORT':'STBD')+' / '+(active?unit(active)+' '+phase(active):'CLEAR'),16,active?caution:dim)
 }
}
function telemetry(p,s,craft){
 const {text,right,box,dim}=p
 ;[['POS X',Math.round(s.x)+' M'],['POS Z',Math.round(s.z)+' M'],['VEL X',kps(s.vx)+' KPS'],['VEL Z',kps(s.vz)+' KPS'],['HDG',deg(s.h)],['TURN',s.rate.toFixed(2)+'°/S']].forEach(([name,v],j)=>{
  text(16,69+j*34,name,16,dim);right(236,69+j*34,v,17)
 })
 box(252,45,1,207)
 text(272,60,'UNIT          X / M       Y / M       Z / M',16,dim)
 craft.forEach((a,j)=>{
  text(272,91+j*31,callsign(a))
  ;[a.x,a.y,a.z].forEach((v,k)=>right(450+k*144,91+j*31,Math.round(v)))
 })
}
const titles=['CONN / HELM','NAV / PLOT','COMM / ALS','FLIGHT OPS','ENGINEERING','COMMAND','TELEMETRY']
export function stationDisplay(c,i,s,craft,wing,t){
 const officer=wing?s.ops.officers[i]:null
 panel(c,768,300,i===4?amber:i===2||i===6?green:cyan,p=>{
  p.heading(titles[i],clock(t))
  if(officer)p.text(393,21,officer.rank+' '+officer.name,16,p.dim,245)
  switch(i){
   case 0:helm(p,s);break
   case 1:case 5:navigation(c,p,s,craft,i===5);break
   case 2:communications(c,p,s,craft,t);break
   case 3:flightOps(c,p,s,craft,wing);break
   case 4:engineering(p,s,craft);break
   case 6:telemetry(p,s,craft)
  }
  p.footer(wing?'CVS-65   /   '+systemOf(s).name.toUpperCase():'AUXILIARY   /   0'+(i+1),
   officer?.task??('HDG '+deg(s.h)+'    '+speed(s)+' KPS'),s.ops.incident&&i>=2?caution:p.white)
 })
}

export function repeater(c,port,s,craft,time){
 const {storage,move,incident}=s.ops
 panel(c,768,512,port?cyan:green,p=>{
  const {text,right,box,white,dim,ink,meter}=p
  p.heading(port?'01  /  LOCAL TRAFFIC':'02  /  DECK CONTROL','CVS-65   /   '+clock(time),42,22)
  if(port){
   const radius=radarScale(s),contacts=plotted(s,craft)
   plot(c,p,195,247,177,s,contacts,radius)
   wingTable(p,craft,s,395,87,365,true)
   text(395,299,'FORMATION   /   BRG      DIST',16,dim)
   contacts.filter(a=>a.code).forEach((a,i)=>{
    const y=332+34*i
    text(395,y,a.code+'  '+a.name.slice(4),17,caution,174);text(580,y,deg(bearing(s,a)),17)
    right(754,y,meters(Math.hypot(a.x-s.x,a.z-s.z)))
   })
   text(16,459,'HDG UP / '+deg(s.h),18,white)
   right(751,459,'RINGS '+meters(radius/4)+'   /   EDGE = OFF SCALE',16,dim)
   p.footer('SENSOR  '+meters(range(s)),contacts.length+' CONTACTS',white,37,19)
  }else{
   text(15,71,'RACKS  /  UPPER + LOWER',17,dim)
   right(751,71,storage.filter(Boolean).length+' / '+storage.length+' STORED',17)
   storage.forEach((a,i)=>{
    const x=14+i%4*186,y=82+Math.floor(i/4)*75
    box(x,y,180,69,a?'#0c2b22':'#081e18')
    text(x+7,y+22,'0'+(i+1)+' '+(a?types[a.type]:'FREE'),17,a?white:dim)
    if(a){
     text(x+7,y+43,a.travel?'STAGING':a.status,14,a.travel?caution:ink,107)
     right(x+170,y+43,percent(a.condition),15)
     meter(x+7,y+51,166,a.travel?a.travel/travelTicks:a.condition/100,a.travel?caution:ink,18,8)
    }
   })
   text(15,260,'FLIGHT DECK  /  STANDS',17,dim)
   right(751,260,s.ops.loadout+'  /  '+craft.filter(a=>a.mode==='bay'&&a.frame).length+' PARKED',17)
   for(const a of craft){
    const x=14+(2-a.stand%3)*248,y=271+Math.floor(a.stand/3)*83
    box(x,y,241,76,'#0c2b22')
    text(x+8,y+22,'0'+(a.stand+1)+'  '+callsign(a),17,white)
    right(x+232,y+22,types[a.type],15,dim)
    text(x+8,y+47,a.mode==='bay'?phase(a):'VACANT',17,a.fault?alarm:ink)
    if(a.frame&&a.mode==='bay'){
     right(x+232,y+47,percent(a.frame.condition),16,white)
     meter(x+8,y+58,225,a.frame.condition/100,a.fault?alarm:ink,24,9)
    }
   }
   if(move){
    text(15,462,(move.inbound?'DISPATCH':'WITHDRAW')+' / RACK 0'+(move.rack+1),17,caution)
    meter(294,449,454,move.elapsed/legTicks,caution,40)
   }else text(15,462,'LIFT   /   IDLE',16,dim)
   p.footer('STORES   /   '+s.ops.hold.length+' IN HOLD',incident?.stage??'DECK CONTROL',incident?caution:white,37,18)
  }
 })
}

// The single-window Ferret shares its nav page with the essential airframe data.
export function fighterDisplay(c,a,mate,s,model,nav,single,msg,time,hull=a.frame.condition){
 panel(c,300,270,green,p=>{
  const {text,right,box,dim,ink,white,meter}=p
  if(nav&&msg){
   if(!feed(c,0,0,300,270,msg.name,time,msg))portrait(c,47,28,186,msg.name,time,msg)
   box(0,0,300,31,'#031411d9');box(0,207,300,63,'#031411e8')
   text(9,21,'RX / '+msg.name,17,white,204);right(291,21,msg.a?unit(msg.a):'CVS-65',16)
   const words=msg.text.split(' '),half=Math.ceil(words.length/2)
   text(9,232,words.slice(0,half).join(' '),17,caution,282)
   text(9,255,words.slice(half).join(' '),17,caution,282)
   return
  }
  const fuel=a.fuel??100
  if(!nav){
   p.heading('SYS / '+unit(a),a.pilot.callsign,30,17)
   text(10,55,model.name,17,white,211)
   right(291,55,'S'+(a.stand+1),15,dim)
   profile(c,a,model,85,144,148)
   ;[['HULL',hull],['FUEL',fuel]].forEach(([key,v],i)=>{
    const y=83+i*46
    text(172,y,key,15,dim);right(291,y,percent(v),17,white)
    meter(172,y+8,120,v/100,v<45?alarm:ink,12)
   })
   ;[['KPS',velocity(a,s)],['BANK',Math.round(a.bank??0)+'°'],['PITCH',Math.round(a.pitch)+'°']].forEach(([key,v],i)=>{
    text(172,174+i*23,key,15,dim);right(291,174+i*23,v,16,white)
   })
   p.footer('SORTIES '+a.frame.sorties,phase(a),a.fault?alarm:white,34,17)
  }else{
   const {point:target,name}=destinationOf(s,a)
   const dist=distance(a,target),scale=Math.max(100,Math.ceil(dist/100)*100)
   p.heading('NAV / '+unit(a),systemOf(s).name.toUpperCase(),30,17)
   text(10,55,name,17,white,160)
   right(291,55,'SCL '+meters(scale),15,dim,116)
   plot(c,p,77,136,65,a,[target,mate],scale)
   ;[['RNG',meters(dist)],['BRG',deg(bearing(a,target))],['HDG',deg(a.h)],['CLS',closing(a,target,dist)+' KPS']].forEach(([k,v],j)=>{
    const y=88+29*j
    text(157,y,k,15,dim);right(291,y,v,17,white,95)
   })
   box(10,209,280,1)
   text(10,230,unit(mate)+' / '+mate.pilot.callsign,16,ink,163)
   right(290,230,phase(mate),16,mate.fault?alarm:white,111)
   if(single){
    text(10,257,'H '+percent(hull)+'  F '+percent(fuel),15,a.fault?alarm:ink)
    right(290,257,'ALS '+als(a),15,caution,140)
   }else p.footer('ALS',als(a),a.mode==='land'?caution:white,30,16)
  }
 })
}
// Shared with the interactive bridge terminals.
export {panel,plot,communications,cyan,green,amber,caution,alarm,clock,deg,meters,speed,phase,unit,bearing,distance}
