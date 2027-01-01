import {systemOf,surveys} from './systems.js'
import {fleetActive} from './fleet-orders.js'
import {fleetBoard} from './fleet-board.js'
import {commandStaff} from './campaign.js'
import {routeLabel,scanTicks} from './missions.js'
import {names,pair} from './patrol.js'
import {stardate,theater,front,control,currentOp,opTitle,opBrief} from './war.js'
import {crewReports} from './crew-reports.js'
import {type,line,circle,green,gold,blue} from './instruments.js'

const el=(parent,tag,text,cls)=>{
 const node=document.createElement(tag)
 if(text!=null)node.textContent=text
 if(cls)node.className=cls
 parent.append(node)
 return node
}
const duration=ticks=>{const t=Math.round(ticks/60);return t>=60?Math.floor(t/60)+' min '+t%60+' s':t+' s'}
const stage=r=>routeLabel(r).split(' · ').slice(1).join(' · ')
const modes={launch:'Launching',patrol:'On station',return:'Inbound',land:'Landing'}
function duty(s,n,flight){
 const a=flight.find(a=>a.mode!=='bay')??flight[0]
 if(a.away)return 'At '+systemOf(a.away).name
 const job=s.watch?.active===n?'Carrier defense':s.watch?.relief===n?'Carrier defense relief':a.mission==='patrol'?'Patrol':'Recovering'
 return job+' · '+(modes[a.mode]??'On deck')
}
const mission=r=>r.station?r.title+' run':r.task?r.title??'Convoy escort':'Nav patrol'
// Three cards: where and what, the flights, and the nav points.
function briefing(panel,s,craft,world){
 panel.classList.add('brief')
 const card=title=>{const c=el(panel,'article');el(c,'h4',title);return c}
 const fact=(parent,label,value,cls)=>{const d=el(parent,'p',null,cls);el(d,'small',label);el(d,'span',value)}
 const sys=systemOf(s)
 const a=card('Assignment')
 fact(a,'System',sys.name+' · Enigma Sector')
 const line=front(s),op=currentOp(s)
 fact(a,'Front',theater[s.system].world+' · '+control(line.hold)+' · '+line.hold+'%')
 el(a,'p',theater[s.system].stake,'quiet')
 if(fleetActive(s)&&op){
  fact(a,opTitle(op),commandStaff.flight)
  el(a,'p',opBrief(s,op),'quiet')
 }else{
  fact(a,'Briefing',commandStaff.flight)
  fact(a,'Route','Nav 1 → 2 → 3 → Concordia')
 }
 fact(a,'Helm',s.target==null?'Manual course':'Autopilot to Nav '+(s.target+1))
 const f=card('Flights')
 // Every pair that is off the deck, with live progress for nav sweeps.
 let out=0
 for(const n of [0,1,2]){
  const flight=pair(craft,n),r=s.routes?.find(r=>r.team===n)
  if(!r&&flight.every(a=>a.mode==='bay'))continue
  out++
  const d=el(f,'div',null,'flight')
  el(d,'b',names[n]);el(d,'span',flight.map(a=>a.pilot.callsign).join(' + '))
  el(d,'em',r?stage(r):duty(s,n,flight))
  if(r&&!r.task&&!r.station&&!r.reason){
   const pct=Math.round(100*Math.min(3,r.leg+(r.scan??0)/scanTicks)/3)
   const bar=el(d,'span',null,'bar');el(bar,'i').style.width=pct+'%';el(bar,'em','Sweep '+pct+'%')
  }
 }
 if(!out)el(f,'p','All flights on deck','quiet')
 if(s.debrief){
  const r=s.debrief
  el(f,'h5','Last flight home')
  fact(f,'Flight',names[r.team]+' · '+r.pilots.join(' + '))
  fact(f,'Mission',mission(r))
  fact(f,'Outcome',r.reason+(r.task||r.station?'':' · '+r.leg+'/3 nav points'),r.reason==='Complete'?'good':'warn')
  if(r.kills)fact(f,'Kills',String(r.kills))
  fact(f,'Time out',duration(r.end-r.start))
 }
 const n=card('Nav points'),scan=surveys(world,s)
 const head=el(n,'div',null,'nav head');el(head,'span','');el(head,'span','Range');el(head,'span','Surveyed')
 sys.nav.forEach(([x,z],i)=>{
  const d=el(n,'div',null,'nav'+(s.target===i?' target':''))
  const pct=Math.floor(scan[i]*100)
  el(d,'b','Nav '+(i+1))
  el(d,'span',(Math.hypot(s.x-x,s.z-z)/1000).toFixed(1)+' km')
  const bar=el(d,'span',null,'bar');el(bar,'i').style.width=pct+'%';el(bar,'em',pct+'%')
 })
}
const rooms=['briefing']
const labels=['Pilot Briefing Room']
export function quarters(s,craft,world,save,setFleet){
 const fleetToggle=document.getElementById('fleetToggle')
 fleetToggle.onclick=()=>{
  if(setFleet(!fleetActive(s))){stamp=-1;draw()}
 }
 const dialog=document.getElementById('quarters'),canvas=dialog.querySelector('canvas'),c=canvas.getContext('2d')
 const panel=dialog.querySelector('section'),saveButton=dialog.querySelector('.save')
 const art=rooms.map(name=>[0,1].map(side=>{
  const img=new Image()
  // A folder prefix (checks) or the embedded pictures (build).
  const src=typeof WC2_ROOMS==='string'?WC2_ROOMS+name+'-'+side+'.png':WC2_ROOMS?.[name+'-'+side]
  if(name&&src)img.src=src
  return img
 }))
 let selected=0,stamp=-1
 const tabs=[...dialog.querySelectorAll('[data-room]')]
 const files=dialog.querySelector('#files'),reports=crewReports(dialog,canvas,s,craft,world)
 function show(i){
  if(s.model!==1)return
  selected=i;stamp=-1
  if(!dialog.open)dialog.showModal()
  // The campaign opens from the top bar on its own, without the room tabs.
  tabs.forEach(b=>{b.classList.toggle('on',i===Number(b.dataset.room));b.hidden=i===4})
  panel.replaceChildren();panel.classList.remove('brief')
  files.hidden=i!==3
  panel.hidden=i===3
  if(i!==3){
   panel.before(canvas)
   // The briefing room draws at twice the layout resolution for the detailed art.
   const sharp=i===0?2:1
   canvas.width=960*sharp;canvas.height=384*sharp;canvas.removeAttribute('aria-label')
   canvas.style.imageRendering=sharp>1?'auto':''
  }
  fleetToggle.hidden=i!==4
  panel.classList.toggle('fleet-log',i===4)
  canvas.classList.toggle('fleet-map',i===4)
  canvas.classList.toggle('crew-view',i===3)
  if(i===3){
   dialog.querySelector('h2').textContent='Crew reports   /   TCS Concordia'
   reports.open()
  }
  saveButton.textContent='Save patrol'
  draw()
 }
 function draw(){
  if(!dialog.open)return
  if(selected===3){
   const tick=Math.floor(world.tick/30)
   if(stamp!==tick){reports.update();stamp=tick}
   return
  }
  if(stamp===Math.floor(world.tick/15))return
  if(selected===4){
   stamp=Math.floor(world.tick/15)
   dialog.querySelector('h2').textContent='14th Fleet   /   War for the Enigma Sector   ·   Stardate '+stardate(s)
   return fleetBoard(c,s,craft,world,panel,fleetToggle)
  }
  const images=art[selected]
  if(images.every(img=>img.complete))stamp=Math.floor(world.tick/15)
  c.setTransform(canvas.width/960,0,0,canvas.width/960,0,0)
  c.fillStyle='#030811';c.fillRect(0,0,960,384);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high'
  images.forEach((img,j)=>{if(img.naturalWidth)c.drawImage(img,j*480,0,480,384)})
  dialog.querySelector('h2').textContent=labels[selected]+'  /  TCS Concordia   ·   Stardate '+stardate(s)
  panel.replaceChildren();panel.classList.add('brief')
  const bounds=[...systemOf(s).nav,[s.x,s.z]]
  const xs=bounds.map(p=>p[0]),zs=bounds.map(p=>p[1])
  const project=(x,z)=>[271+(x-Math.min(...xs))*218/(Math.max(...xs)-Math.min(...xs)),
   109+(z-Math.min(...zs))*71/(Math.max(...zs)-Math.min(...zs))]
  let last=project(s.x,s.z)
  c.fillStyle='#00160ff0';c.fillRect(253,95,299,104)
  circle(c,...last,4,blue,1,true)
  for(let j=0;j<12;j++)line(c,259+j*26,97,259+j*26,196,'#083d26')
  systemOf(s).nav.forEach(([x,z],i)=>{
   const p=project(x,z),color=s.target===i?gold:green
   line(c,...last,...p,color,2);circle(c,...p,5,color,2)
   type(c,p[0]+7,p[1]+4,'Nav '+(i+1),12,color)
   last=p
  })
  line(c,...last,...project(s.x,s.z),green,2)
  briefing(panel,s,craft,world)
 }
 tabs.forEach(b=>b.onclick=()=>show(Number(b.dataset.room)))
 dialog.querySelector('.close').onclick=()=>dialog.close()
 saveButton.onclick=()=>{saveButton.textContent=save()?'Patrol saved':'Save unavailable'}
 return {show,draw,dialog}
}
