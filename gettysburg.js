import * as T from 'three'
import {group,box,tube,batch} from './models.js'
import {squadronCraft} from './fighters.js'
import {landingGear} from './landing-gear.js'
import {concordia} from './profiles.js'
import {serviceCrew,stationCrew} from './crew.js'
import {cruiserDeck,padTurn,visitTime} from './station-flight.js'
import {plate,panel,stripes,serviceCart} from './hangar-detail.js'

const steel=0x7688a2,navy=0x273650,iron=0x161f2b,amber=0xe39a27
const white='#e6faff',gold='#ffbc3d'

function deck(p){
 // One continuous painted surface, including the two clear approach lanes.
 p.scale(48,48);p.translate(22,11)
 for(let i=-11;i<11;i++)for(let j=-6;j<6;j++){
  const c=55+(i*i+3*j*j+i*j)%9
  p.fillStyle='#192439';p.fillRect(i*2,j*2,2,2)
  p.fillStyle='rgb('+c+','+(c+13)+','+(c+58)+')'
  p.fillRect(i*2,j*2,1.98,1.98)
  p.fillStyle='#283655'
  for(const x of [.1,1.88])for(const z of [.1,1.88])p.fillRect(i*2+x,j*2+z,.04,.04)
 }
 for(const d of [-1,1]){
  p.save();p.scale(d,1)
  p.fillStyle='#202e49';p.fillRect(13.45,-11,1.1,22)
  for(const x of [10,18]){
   p.fillStyle='#f8b82c';p.fillRect(x,-11,.11,20)
   p.fillStyle='#f7f5de';p.fillRect(x+.2,-11,.034,20)
  }
  for(let z=-10;z<=8;z+=2){
   p.fillStyle='#c9d6de';p.fillRect(13.95,z,.1,1)
   for(const x of [10.4,17.5])p.fillRect(x,z,.22,.07)
  }
  p.strokeStyle='#ffcd4c';p.lineWidth=.09;p.strokeRect(1,-2.5,8,8)
  p.setLineDash([.38,.23]);p.strokeStyle='#dde6e7';p.strokeRect(1.3,-2.2,7.4,7.4)
  p.restore()
  p.save();p.translate(5*d,-3);p.rotate(Math.PI)
  p.font='bold 1px Arial';p.textAlign='center';p.fillStyle='#fff3cf'
  p.fillText(d>0?'01':'02',0,.86);p.restore()
  p.save();p.translate(5*d,1.5);p.scale(3.3,3.8)
  const shade=p.createRadialGradient(0,0,0,0,0,1)
  shade.addColorStop(0,'#080e20ca');shade.addColorStop(1,'#080e2000')
  p.fillStyle=shade;p.fillRect(-1,-1,2,2);p.restore()
 }
}

function bulkhead(root,shell){
 const b=(...args)=>box(shell,...args)
 b(navy,0,4.8,10.93,44,9.6,.2)
 plate(root,0,4.8,10.8,44,9.6,4096,896,p=>{
  for(let i=0;i<16;i++)for(let j=0;j<5;j++)panel(p,i*256,j*180,256,180,i+j)
  p.fillStyle='#17253a';p.fillRect(0,272,4096,190)
  p.fillStyle='#f4bf52';p.fillRect(0,455,4096,7)
  p.font='bold 138px Arial';p.textAlign='center';p.fillStyle='#e7eef1'
  for(const x of [742,3354]){
   p.fillStyle='#ffbf47';p.fillText(x<2048?'01':'02',x,410)
   stripes(p,x-268,808,536,48)
  }
 },true)
 b(iron,0,4.62,9.74,9.24,1.36,.18)
 plate(root,0,4.62,9.63,9.1,1.28,1536,216,p=>{
  p.fillStyle='#203349';p.fillRect(0,0,1536,216)
  p.fillStyle='#ffbe39';p.fillRect(22,24,16,168);p.fillRect(49,24,7,168)
  p.font='bold 142px Arial';p.fillStyle='#fff3d4'
  p.fillText('TCS  GETTYSBURG',100,159,1392)
 },true)
 // Recessed watch gallery with mullions, above the pressure doors.
 b(iron,0,6.65,10.33,13,1.8,.85)
 for(let i=-4;i<=4;i++){
  b('#274459',i*1.38,6.65,9.88,1.26,1.13,.05)
  b(white,i*1.38,7.16,9.84,1.17,.045,.04)
  b(navy,i*1.38,6.21,9.78,.85,.25,.16)
  for(let j=-1;j<=1;j++)b(j===0?'#84e9ee':gold,i*1.38+j*.25,6.4,9.74,.19,.09,.04)
 }
 for(const d of [-1,1]){
  b(iron,d*2,1.75,10.58,4,3.5,.4)
  for(let i=0;i<8;i++)b(i===4?0x922f36:0xb5443d,d*2,.21+i*.41,10.3,3.89,.38,.16)
  b(gold,d*2,3.51,10.24,3.6,.06,.12)
  for(const x of [4.5,9,18.6]){
   b(steel,x*d,4.7,10.26,.55,9.4,.94)
   for(let j=0;j<4;j++)b(white,x*d,1.25+j*2.15,9.77,.14,1.42,.05)
  }
  // Low lockers for tools and spares under each station number.
  for(let j=0;j<4;j++){
   const x=d*(11.7+j*1.52)
   b(iron,x,1.14,10.06,1.48,2.28,1.4)
   for(let k=0;k<4;k++){
    b(k===3?0x576947:steel,x,.32+k*.53,9.31,1.37,.47,.12)
    b(iron,x,.42+k*.53,9.22,.72,.07,.07)
    b(gold,x+.53,.31+k*.53,9.23,.1,.16,.05)
   }
  }
  for(const x of [5.3,5.64,5.98]){
   tube(shell,x===5.3?amber:iron,d*x,4.8,10.38,.14,.14,9.6).rotation.x=0
   for(let j=1;j<10;j+=2)tube(shell,steel,d*x,j,10.38,.17,.17,.16).rotation.x=0
  }
 }
}

// Klavs' Waterloo already has a hollow chamber behind the twin bow apertures.
// In centered model coordinates it spans z 48.3..82.7, y -7.2..7.7.
// Cancel the hull scale here so fighters, carts and people retain world size.
export function gettysburgHangar(ship){
 const {lane,stop,floor,center}=cruiserDeck
 const root=group(ship,0,floor,center),shell=group(root)
 root.scale.setScalar(1/ship.scale.x)
 root.name='Gettysburg flight deck'
 const b=(...args)=>box(shell,...args)
 plate(root,0,0,0,44,22,2112,1056,deck).rotation.x=-Math.PI/2
 bulkhead(root,shell)
 // The spine between the two apertures faces the service stands.
 plate(root,0,4.7,-10.98,15,9.4,1536,960,p=>{
  for(let i=0;i<6;i++)for(let j=0;j<5;j++)panel(p,i*256,j*192,256,192,i+j)
  p.fillStyle='#17263b';p.fillRect(0,320,1536,320)
  p.fillStyle='#ffd069';p.font='bold 176px Arial';p.textAlign='center'
  p.fillText('‹  02',290,540);p.fillText('01  ›',1246,540)
  p.font='bold 56px Arial';p.fillStyle='#dbf4ff';p.fillText('FLIGHT  DECK',768,500)
  stripes(p,0,860,1536,62)
 })
 for(const d of [-1,1])for(let i=0;i<6;i++){
  b(iron,d*7.54,.8+1.54*i,-10.87,.34,1.54,.28)
  b(gold,d*7.54,.8+1.54*i,-10.71,.14,1.19,.06)
 }
 b(navy,0,9.75,0,44,.3,22)
 for(let z=-10;z<=10;z+=4){
  b(steel,0,9.34,z,44,.54,.42)
  for(const d of [-1,1]){
   b(steel,d*20.27,8.17,z,.46,4,.46).rotation.z=d*.8
   b(steel,d*21.6,3.5,z,.52,7,.54)
   for(const x of [5,14]){
    b(iron,d*x,9,z,6,.22,.82)
    for(const a of [-1,1])b(white,d*x,8.86,z+a*.18,5.7,.1,.16)
   }
  }
 }
 const detail=group(root)
 for(const d of [-1,1]){
  b(navy,d*21.94,4.8,0,.12,9.6,22)
  for(let j=0;j<5;j++){
   const z=j*4-8
   b(steel,d*21.78,3.6,z,.26,6.95,3.84)
   b(iron,d*21.56,3.6,z,.2,6.24,3.34)
   for(let k=0;k<8;k++)b(navy,d*21.4,.91+k*.72,z,.16,.63,3.17)
   b(white,d*21.22,5.9,z,.14,.1,2.77)
  }
  for(const x of [10.6,17.45])for(let z=-10;z<10;z+=2)b('#84edff',d*x,.017,z,.09,.034,.45)
  // Overhead travelling beam, hoist drums and paired drops.
  for(const x of [1.4,8.6])b(iron,d*x,8.44,0,.34,.52,21.8)
  b(amber,d*5,7.9,2,8.1,.56,.58)
  b(iron,d*5,7.44,2,1.62,.45,1.1)
  for(const a of [-1,1])tube(shell,steel,d*5+a*.48,6.45,2,.04,.04,1.65).rotation.x=0
  b(amber,d*5,5.55,2,1.4,.25,.37)
  const id=d>0?0:5,craft=squadronCraft(detail,id),scale=concordia.craftScale
  craft.scale.setScalar(scale)
  craft.position.set(d*5,.74,1.5)
  landingGear(craft,id)(1,.74/scale,0)
  const cart=serviceCart(detail,d+1)
  cart.position.set(d*2.23,0,-1.34)
  const cable=new T.CatmullRomCurve3([[2.23,.24,-1.16],[2.25,.025,-.72],[2.8,.025,.32],
   [3.7,.025,-.1],[4.18,.025,-.33],[4.89,.59,-.41]].map(([x,y,z])=>new T.Vector3(d*x,y,z)))
  detail.add(new T.Mesh(new T.TubeGeometry(cable,36,.022,8),new T.MeshStandardMaterial({color:iron})))
  const lamp=new T.PointLight(0xffeed9,74,13)
  lamp.position.set(d*5,6.5,-1);root.add(lamp)
 }
 batch(shell)
 const apron=group(root)
 apron.rotation.y=Math.PI
 const visitors=group(apron),attend=stationCrew(visitors,lane,stop)
 const pads=[-1,1].map(side=>{
  const pad=group(apron,side*lane,0,stop)
  const disk=new T.Mesh(new T.CircleGeometry(4,80),new T.MeshStandardMaterial({color:0x323f61}))
  disk.rotation.x=-Math.PI/2;disk.position.y=.006;pad.add(disk)
  for(let i=0;i<32;i++){
   const angle=i*Math.PI/16
   box(pad,i%4?steel:gold,3.8*Math.sin(angle),.012,3.8*Math.cos(angle),.58,.01,.09).rotation.y=angle
  }
  for(const d of [-1,1]){
   box(pad,steel,d*1.6,.012,0,.045,.01,5.9)
   box(pad,gold,d*.3,.013,-3,.08,.01,.84).rotation.y=d*.8
  }
  batch(pad)
  return pad
 })
 const crew=serviceCrew(detail,[[2.7,-1.28,-1.6],[-2.65,-1.28,1.6],[6.4,-1.6,1.1],[-6.4,-1.6,-1.1]])
 const eye=new T.Vector3(),aim=new T.Vector3()
 let yaw,pitch,fov,reverse=false
 function reset(swap=false){
  if(swap)reverse=!reverse
  eye.set(...(reverse?[7.7,2.4,8.8]:[-2.8,2.75,-10]))
  yaw=reverse?.58:Math.PI+.24;pitch=reverse?-.14:-.095;fov=reverse?62:56
 }
 reset()
 return {
  reset,
  adjust(dx,dy,move,zoom=0){
   if(move){
    eye.x=T.MathUtils.clamp(eye.x-.015*(dx*Math.cos(yaw)+dy*Math.sin(yaw)),-20,20)
    eye.z=T.MathUtils.clamp(eye.z+.015*(dy*Math.cos(yaw)-dx*Math.sin(yaw)),-10,9)
   }else{
    yaw-=dx*.004;pitch=T.MathUtils.clamp(pitch-dy*.004,-1.48,1.48)
   }
   fov=T.MathUtils.clamp(fov+zoom*.045,22,86)
  },
  update(camera,time,v,flight){
   detail.visible=!!camera||!!v
   visitors.visible=!!v
   const t=v?visitTime(v,time*60):0
   // Turn each pad with the fighter on it, as Caernarvon's pads do.
   pads.forEach((pad,i)=>pad.rotation.y=v?(i?-1:1)*padTurn(t,v.release):0)
   if(v)attend(time,t-v.release,flight)
   if(!detail.visible)return
   crew(time)
   if(!camera)return
   root.updateWorldMatrix(true,false)
   camera.position.copy(eye).applyMatrix4(root.matrixWorld)
   aim.set(-Math.sin(yaw),Math.tan(pitch),-Math.cos(yaw)).transformDirection(root.matrixWorld)
   camera.lookAt(aim.add(camera.position))
   camera.near=.025;camera.fov=fov
  }
 }
}
