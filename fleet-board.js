import {charted,systems,systemOf,aboard} from './systems.js'
import {traffic} from './traffic.js'
import {directive,fleetActive} from './fleet-orders.js'
import {routeLabel} from './missions.js'
import {fronts,tide,stardate} from './war.js'

export function fleetBoard(c,s,craft,world,panel,button){
 const ships=traffic(s),f=s.fleet,active=fleetActive(s),r=s.routes?.[0]
 const ready=aboard(craft)&&!craft.some(a=>a.away||a.mission==='patrol')&&!r&&!s.watch&&!s.ops.incident
 button.disabled=!!s.jump||!active&&!ready
 button.textContent=active?'Take command':f?'Resume campaign':'Start campaign'
 button.classList.toggle('on',active)
 const mint='#83f7d1',dim='#82aebd',gold='#ffd08a',white='#e1f4ff'
 const text=(x,y,str,size=16,color=white,width=430)=>{
  c.fillStyle=color;c.font='bold '+size+'px Consolas, monospace';c.fillText(str,x,y,width)
 }
 c.fillStyle='#061320';c.fillRect(0,0,960,384)
 for(let x=0;x<480;x+=30)for(let y=0;y<384;y+=30){
  c.fillStyle='#1b3c4b';c.fillRect(x,y,2,2)
 }
 const point=i=>[40+systems[i].x*4.3,36+systems[i].y*3.1]
 for(let i=0;i<systems.length;i++){
  if(!charted(s,i))continue
  const [x,y]=point(i),[u,v]=point(systems[i].hostile?3:(i+1)%6)
  c.strokeStyle='#285468';c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
 }
 text(20,28,'ENIGMA SECTOR   /   FRONT LINE   /   '+stardate(s),16,dim)
 const lines=fronts(s,world.tick),red='#ff7d68'
 systems.forEach((sys,i)=>{
  if(!charted(s,i))return
  const [x,y]=point(i),here=s.system===i,{threat,control}=lines[i],hold=sys.hostile&&s.war.won?100:lines[i].hold,col=threat||hold<30?red:hold<55?gold:mint
  c.fillStyle=col;c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill()
  if(here){c.strokeStyle=gold;c.beginPath();c.arc(x,y,12,0,Math.PI*2);c.stroke()}
  if(threat&&world.tick%60<36){c.strokeStyle=red;c.lineWidth=2;c.strokeRect(x-13,y-13,26,26);c.lineWidth=1}
  // Headquarters is named below its marker, clear of Gwynedd's label.
  const left=sys.hostile?x-78:i===2?x+16:x>295?x-125:x+16,v=sys.hostile?y+28:y
  text(left,v-8,sys.name,16,col,114)
  c.fillStyle='#5d2620';c.fillRect(left,v-2,100,5);c.fillStyle=col;c.fillRect(left,v-2,hold,5)
  text(left,v+18,control,12,threat?red:dim,114)
 })
 text(20,365,'SECTOR '+tide(s)+'%',17,tide(s)<45?red:mint)
 text(160,365,'FLIGHTS '+(f?.completed??0),17,mint)
 text(310,365,'DELIVERIES '+(f?.ports.reduce((n,p)=>n+p.deliveries,0)??0),17,mint)
 c.fillStyle='#0c2431';c.fillRect(480,0,480,384)
 text(501,30,active?'TOLWYN   /   FLEET COMMAND':'TOLWYN   /   STANDING ORDERS',16,gold)
 text(501,65,directive(s),22,white)
 text(501,93,r?routeLabel(r)+'   '+r.pilots.join(' + '):active?'Angel is coordinating the next flight':ready?'Automate helm, flights and system jumps':'Recover all flights and finish repairs to start',16,mint)
 text(501,139,systemOf(s).name.toUpperCase()+'   /   TRAFFIC',16,dim)
 text(861,139,'RANGE',15,dim)
 ships.filter(a=>!a.gone).forEach((a,i)=>{
  const y=170+i*29
  text(501,y,a.tag,16,a.kind==='contact'?gold:mint)
  text(538,y,a.name,16,white,161)
  text(706,y,a.kind,15,dim,139)
  text(861,y,(Math.hypot(s.x-a.x,s.z-a.z)/1000).toFixed(1)+' km',15,white)
 })
 text(501,360,'Y   Traffic camera     ·     3   Tactical chart',15,dim)
 const scroll=panel.scrollTop
 panel.replaceChildren()
 const table=(...cells)=>{
  const row=document.createElement('div')
  for(const str of cells){const span=document.createElement('span');span.textContent=str;row.append(span)}
  panel.append(row)
  return row
 }
 if(f){
  table('Control','System','Next operation').className='head'
  for(const [i,l] of lines.entries())if(charted(s,i))table(l.hold+'%',l.name,l.control+' · '+l.next)
 }
 if(f?.log?.length){
  const head=document.createElement('div');head.className='head'
  for(const str of ['Time','Reported by','Campaign log']){
   const span=document.createElement('span');span.textContent=str;head.append(span)
  }
  panel.append(head)
 }
 for(const e of [...(f?.log??[])].reverse()){
  const row=document.createElement('div')
  for(const str of [new Date(e.tick/60*1000).toISOString().slice(11,19),e.by,systems[e.system].name+' · '+e.message]){
   const span=document.createElement('span');span.textContent=str;row.append(span)
  }
  panel.append(row)
 }
 if(!panel.firstChild)panel.textContent='Angel will assign rested pairs. Manual helm or flight orders return command to you.'
 panel.scrollTop=scroll
}
