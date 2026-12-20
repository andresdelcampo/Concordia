import {rounded} from './officers.js'
import {panelize} from './surfaces.js'
import {berthMarkings} from './hangar-detail.js'
import * as T from 'three'
import {group,batch,box,tube} from './models.js'
import {squadronCraft} from './fighters.js'
import {stand,settled} from './flight.js'
import {rackPose,position,palletOffset} from './storage.js'

const navy=0x263979,frame=0x536aa5,steel=0x929fbc,dark=0x101329
const lamp='#fff5cb',yellow='#ffcd25'
const illuminated=(color,emissive)=>new T.MeshStandardMaterial({color,emissive,roughness:.65})
const wall=illuminated(0xba2935,0x741422),rib=illuminated(0x721624,0x410a17)
const enamel=illuminated(navy,0x171f52),alloy=illuminated(steel,0x252844)

// One yellow/black repeat. Shear the UVs in physical units so every strip
// has 45-degree edges and the plane trims the partial bands at either end.
const bands=new Uint8Array(128*4)
for(let i=0;i<128;i++)bands.set(i<64?[255,196,24,255]:[15,16,19,255],i*4)
const paint=new T.DataTexture(bands,128,1)
paint.colorSpace=T.SRGBColorSpace
paint.wrapS=T.RepeatWrapping
paint.generateMipmaps=true
paint.magFilter=T.LinearFilter
paint.minFilter=T.LinearMipmapLinearFilter
paint.needsUpdate=true
const hazard=new T.MeshBasicMaterial({map:paint})
function stripes(parent,x,y,z,w,h,pitch,side=1){
 const geo=new T.PlaneGeometry(w,h)
 const {position,uv}=geo.attributes
 for(let i=0;i<position.count;i++)
  uv.setXY(i,.25+(position.getX(i)-position.getY(i))/pitch,.5)
 const strip=new T.Mesh(geo,hazard)
 strip.position.set(x,y,z)
 if(side<0)strip.rotation.y=Math.PI
 parent.add(strip)
 return strip
}

// This room uses uniform carrier units. Positive local Z faces out of storage.
export function berths(ship){
 const room=group(ship,0,6.15,82.5),fixed=group(room)
 room.rotation.y=Math.PI
 const b=(...args)=>box(fixed,...args)
 const sign=(text,x,y,z,w,h,color=lamp)=>{
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=256
  const p=canvas.getContext('2d')
  p.fillStyle=color;p.textAlign='center';p.font='900 226px Arial'
  p.fillText(text,256,207,490)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  m.position.set(x,y,z);room.add(m)
 }
 const cars=Array.from({length:6},()=>[])
 for(const y of [0,4.14]){
  const top=y>0
  b(enamel,0,y+3.99,-4.75,37.6,.31,10.6)
  b(enamel,0,y+3.84,.22,37.7,.45,.67)
  b(alloy,0,y+4.05,.57,37.7,.04,.05)
  for(let k=0;k<5;k++){
   const x=(k-2)*9.31
   b(enamel,x,y+1.94,-4.9,.27,3.88,10.25)
   b(enamel,x,y+1.96,.14,.53,3.92,.58)
   b(dark,x,y+2,.45,.32,3.36,.06)
   for(const d of [-1,1])tube(fixed,steel,x+d*.073,y+2,.5,.041,.041,3.34,10).rotation.x=0
   for(const h of [.36,1.43,2.58,3.51])b(frame,x,y+h,.54,.39,.09,.07)
   for(const d of [-1,1]){
    b(alloy,x+d*.42,y+1.9,-.08,.32,3.86,.8).rotation.z=-d*.125
    b(frame,x+d*.32,y+1.9,.36,.19,3.91,.16).rotation.z=-d*.125
    for(let p=0;p<4;p++)b(steel,x,y+.55+p*.27,.44,.28,.05,.03)
   }
  }
  for(let j=0;j<4;j++){
   const index=j+(top?0:4),x=(j-1.5)*9.31
   b(wall,x,y+1.88,-9.91,8.94,3.88,.18)
   // Recessed pressure doors, perimeter seals and overhead extraction.
   berthMarkings(room,x,y,index)
   b(dark,x,y+1.56,-9.73,5.75,3.08,.14)
   for(const d of [-1,1]){
    const leaf=x+d*1.36
    b(rib,leaf,y+1.48,-9.63,2.67,2.89,.12)
    b(wall,leaf,y+1.52,-9.55,2.48,2.58,.08)
    for(const h of [.48,2.54])b(rib,leaf,y+h,-9.49,2.43,.07,.07)
    b(alloy,x+d*2.83,y+1.53,-9.55,.09,3,.14)
    b(dark,x+d*3.54,y+1.61,-9.49,.94,2.81,.5)
    for(let k=0;k<11;k++)b(frame,x+d*3.54,y+.54+k*.21,-9.19,.81,.065,.16).rotation.x=.42
    for(const h of [2.41,2.64])tube(fixed,steel,x+d*4.29,y+h,-5,.068,.068,9.3,10)
    for(let k=0;k<5;k++){
     const z=-1.65-k*1.83
     b(frame,x+d*4.31,y+1.85,z,.18,3.55,.14)
     b(dark,x+d*4.2,y+2.53,z,.1,.51,.19)
     b(dark,x+d*4.28,y+.32,z+.83,.24,.46,1.58)
    }
   }
   for(let k=-13;k<=13;k++)b(dark,x+k*.2,y+3.37,-9.62,.105,.36,.15)
   // Exposed roller housings along the transfer track.
   for(const d of [-1,1])for(let k=0;k<15;k++)
    tube(fixed,steel,x+d*1.06,y+.104,-.12-k*.64,.034,.034,.25,8).rotation.set(0,0,Math.PI/2)
   b(enamel,x,y-.07,-4.9,9.28,.19,10.45)
   b(illuminated(0x69718a,0x262a4c),x,y+.035,-4.83,7.97,.03,10.3)
   for(const d of [-1,1]){
    b(wall,x+d*4.47,y+1.95,-5.14,.11,3.7,9.62)
    b(rib,x+d*2.15,y+2.99,-9.78,4.19,.075,.09)
    b('#ff4940',x+d*2.2,y+.24,-9.69,3.98,.09,.08)
    for(let k=0;k<5;k++){
     const z=-1.65-k*1.83
     b(alloy,x+d*3.93,y+3.35,z,.12,1.14,.15).rotation.z=d*.83
     if(d===1)b(rib,x,y+3.72,z,8.36,.18,.11)
    }
    const guard=b(dark,x+d*3.98,y+.71,-.68,.39,1.07,1.08)
    guard.rotation.z=d*.23
    const face=new T.Vector3(-d*.198,0,0).applyQuaternion(guard.quaternion).add(guard.position)
    stripes(fixed,face.x,face.y,face.z,.98,.92,.4).rotation.set(0,-d*Math.PI/2,d*.23,'ZYX')
    b(dark,x+d*1.06,y+.066,-4.82,.28,.042,10.17)
    b(steel,x+d*1.06,y+.098,-4.82,.104,.026,10.17)
    b('#ff922a',x+d*3.28,y+.061,-4.7,.042,.014,9.97)
    b(lamp,x+d*2.18,y+3.57,-4.69,.13,.06,7.92)
    b(dark,x+d*3.13,y+3.32,-.13,1.33,.24,.31)
    stripes(fixed,x+d*3.13,y+3.32,.028,1.24,.18,.3)
   }
   b(dark,x,y+3.29,-.32,2.38,.84,1.13)
   b(frame,x,y+3.29,.258,2.29,.76,.04)
   b(lamp,x,y+2.85,-.2,1.49,.044,.31)
   sign(String(index+1),x,y+3.28,.296,1.62,.81)
   const light=new T.PointLight(0xfff6e8,33,8.3)
   light.position.set(x,y+2.26,-6.8);room.add(light)
  }
 }
 // Twin runway beams support a travelling crosshead and rotating sling.
 const track=group(ship),beam=group(ship),head=group(beam),swivel=group(head)
 const sling=group(swivel),lines=group(swivel)
 const safety=illuminated(0xf39b20,0x84400b),iron=illuminated(0x293448,0x0e1520)
 const chrome=illuminated(0xb8c6cf,0x454954),blue=illuminated(0x435db1,0x222e56)
 const beacon=new T.MeshBasicMaterial()
 const drums=[]
 function finish(g,size=2){
  batch(g);panelize(g,size)
 }
 // Flanged bearings seen end-on, with a bright machined hub.
 function bearing(g,x,y,z,r,side){
  tube(g,dark,x,y,z,r,r,.055,24)
  tube(g,chrome,x,y,z+side*.033,r*.82,r*.82,.03,24)
  tube(g,iron,x,y,z+side*.052,r*.59,r*.59,.025,20)
  tube(g,steel,x,y,z+side*.071,r*.31,r*.31,.023,6)
 }
 // Each cross girder travels on rail trucks. A service conduit is clipped
 // to the web between the top and bottom flanges.
 for(const side of [-1,1]){
  tube(beam,chrome,0,.012,side*.401,.032,.032,37.7).rotation.set(0,0,Math.PI/2)
  for(let k=-15;k<=15;k++){
   const x=k*1.17
   box(beam,blue,x,0,side*.324,.087,.33,.15)
   box(beam,iron,x+.57,0,side*.298,1.04,.22,.047)
   box(beam,steel,x+.57,0,side*.342,.046,1.064,.052).rotation.z=1.38*(k%2?1:-1)
   tube(beam,chrome,x,-.1,side*.409,.029,.029,.033,6)
  }
  for(const x of [-19,19]){
   rounded(beam,blue,x,-.022,side*.62,.98,.46,.54,.083)
   bearing(beam,x,-.036,side*.9,.19,side)
   for(const dx of [-.35,.35])box(beam,safety,x+dx,0,side*.9,.084,.34,.044)
  }
  rounded(head,blue,0,-.071,side*.568,2.44,.414,.27,.078)
  for(const x of [-.91,.91])bearing(head,x,-.038,side*.719,.181,side)
  rounded(head,iron,0,-.074,side*.725,1.29,.306,.056,.025)
  stripes(head,0,-.064,side*.756,1.19,.216,.32,side)
  box(head,beacon,0,-.213,side*.748,.97,.031,.035)
  for(const x of [-1.13,1.13]){
   tube(head,chrome,x,-.31,side*.49,.067,.067,.46).rotation.x=0
   tube(head,iron,x,-.448,side*.49,.1,.1,.21).rotation.x=0
  }
 }
 for(const [y,r,h,c] of [[-.27,.788,.082,iron],[-.355,.72,.084,chrome],[-.43,.694,.074,blue],[-.488,.76,.048,safety]])
  tube(head,c,0,y,0,r,r,h,48).rotation.x=0
 for(let j=0;j<20;j++){
  const a=j*Math.PI/10
  tube(head,steel,Math.cos(a)*.67,-.526,Math.sin(a)*.67,.033,.033,.04,6).rotation.x=0
 }
 for(const d of [-1,1]){
  box(track,frame,d*19,14.01,67,.37,.45,29)
  box(track,steel,d*19,13.8,67,.63,.1,29)
  box(beam,navy,d*19,0,0,.84,.42,1.61)
  box(beam,yellow,d*18.62,-.13,0,.12,.17,1.61)
  box(beam,steel,0,.13,d*.33,38,.22,.11)
  box(head,dark,d*.85,-.13,0,.54,.42,1.22)
  const x=d*3.46
  // Cable drums with grooved barrels and cheek plates on the spreader.
  const drum=group(swivel,x,0,0)
  drums.push(drum)
  tube(drum,iron,0,0,0,.171,.171,.61,32)
  for(let j=-8;j<=8;j++)tube(drum,steel,0,0,j*.034,.183,.183,.022,24)
  for(const side of [-1,1]){
   tube(drum,safety,0,0,side*.305,.22,.22,.044,32)
   bearing(drum,0,0,side*.344,.164,side)
   for(let j=0;j<3;j++){
    const a=2*Math.PI*j/3
    tube(drum,dark,.111*Math.cos(a),.111*Math.sin(a),side*.399,.024,.024,.021,8)
   }
   rounded(swivel,blue,x-d*.386,0,side*.212,.42,.366,.15,.044)
   box(swivel,iron,d*1.86,.008,side*.14,2.32,.204,.077)
   tube(swivel,chrome,d*1.83,-.065,side*.196,.027,.027,2.49).rotation.set(0,0,Math.PI/2)
   for(let j=0;j<6;j++)box(swivel,safety,d*(.86+j*.39),0,side*.189,.051,.23,.055)
   tube(sling,chrome,x,.278,side*.15,.051,.051,.156).rotation.x=0
   tube(sling,iron,x,.348,side*.15,.065,.065,.051).rotation.x=0
   rounded(sling,blue,x,.095,side*.232,.417,.352,.134,.043)
   bearing(sling,x,.117,side*.313,.122,side)
   box(sling,beacon,x,-.018,side*.313,.215,.039,.037)
   box(sling,safety,x+d*.19,.12,side*.18,.067,.274,.14)
  }
  finish(drum)
  rounded(swivel,iron,x-d*.344,.006,0,.41,.42,.59,.056)
  box(swivel,lamp,x-d*.344,-.21,0,.29,.022,.42)
  box(sling,steel,d*3.46,.11,0,.35,.3,.49)
  rounded(sling,iron,x+d*.215,.105,0,.111,.368,.638,.049)
  for(let j=-2;j<=2;j++)box(sling,j===0?beacon:chrome,x+d*.275,.114,j*.09,.022,.19,.041)
  for(const k of [-1,1]){
   tube(lines,iron,x,-.5,k*.15,.029,.029,1,12).rotation.x=0
   tube(lines,chrome,x+.019,-.5,k*.15,.012,.012,1,8).rotation.x=0
  }
 }
 box(beam,frame,0,0,0,38,.26,.56)
 box(beam,dark,0,-.17,0,38,.12,.68)
 box(swivel,steel,0,0,0,7,.16,.28)
 const forks=[-1,1].map(d=>{
  const arm=group(sling,d*3.46,0,0)
  rounded(arm,iron,-d*1.24,0,0,2.48,.115,.38,.026)
  for(const side of [-1,1]){
   tube(arm,chrome,-d*1.19,-.041,side*.176,.023,.023,2.31).rotation.set(0,0,Math.PI/2)
   box(arm,steel,-d*1.26,.051,side*.132,2.39,.024,.048)
  }
  for(const u of [.44,1.25,2.11]){
   box(arm,blue,-d*u,-.065,0,.121,.043,.395)
   for(const k of [-1,1])tube(arm,chrome,-d*u,-.094,k*.134,.026,.026,.025,6).rotation.x=0
  }
  rounded(arm,dark,-d*2.319,.064,0,.306,.036,.31,.015)
  stripes(arm,-d*1.24,.011,-.193,2.38,.064,.21,-1)
  finish(arm)
  return arm
 })
 tube(head,steel,0,-.32,0,.64,.52,.24).rotation.x=0
 swivel.position.y=-.55
 for(const g of [track,beam,head,swivel,lines,sling])finish(g,3)
 // Twin sliding guides support the carriage between the bay and sling.
 const guides=group(ship)
 // Slide the rails back into the berth so the rollers retain their diameter.
 for(const d of [-1,1]){
  const x=d*.68
  rounded(guides,blue,x,-.081,-3.55,.314,.254,7.1,.033)
  box(guides,iron,x,.052,-3.55,.25,.05,7.1)
  for(const k of [-1,1]){
   box(guides,chrome,x+k*.127,.069,-3.55,.037,.048,7.07)
   tube(guides,steel,x+k*.158,-.093,-3.55,.022,.022,6.99)
  }
  for(let j=0;j<20;j++){
   const z=-.21-j*.35
   tube(guides,chrome,x,.052,z,.055,.055,.209,12).rotation.set(0,0,Math.PI/2)
   for(const k of [-1,1])tube(guides,j%4?steel:safety,x+k*.158,-.021,z,.036,.036,.026,8).rotation.set(0,0,Math.PI/2)
  }
  rounded(guides,iron,x,-.063,-7.062,.385,.31,.235,.034)
  bearing(guides,x,-.067,-7.19,.103,-1)
  for(const k of [-1,1])box(guides,safety,x+k*.146,-.072,-7.176,.049,.223,.03)
 }
 finish(guides)
 const smooth=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp
 function hoist(move,e,craft,time){
  let x=0,z=76.9,y=13.1,yaw=0,grip=0
  guides.visible=!!move
  if(move){
   const t=move.elapsed/60
   const rackTime=move.inbound?14-t:t
   guides.position.set((1.5-move.rack%4)*9.31,move.rack<4?10.29:6.15,82.48)
   const extension=smooth(rackTime,8.6,10.38)*(1-smooth(rackTime,12,13.8))
   guides.position.z+=7.27*(1-extension)
   guides.position.y-=.11*(1-smooth(extension,0,.14))
   guides.visible=extension>.001
   const [px,py,pz,angle]=position(move,stand(move.stand))
   const release=move.inbound?1-smooth(t,0,2):smooth(t,12,14)
   const retract=move.inbound?1-smooth(t,1.9,3.12):smooth(t,10.88,12)
   grip=move.inbound?smooth(t,3.12,3.6):1-smooth(t,10.4,10.88)
   x=lerp(px,0,release);z=Math.min(76.9,pz)
   y=lerp(py-palletOffset[move.frame.type]+.048,13.1,retract)
   yaw=pz>76.9?0:angle
  }else if(e&&(craft[e.slot].fault==='repair'||e.stage==='Power test')){
   const [px,py,pz]=stand(craft[e.slot].stand)
   const age=time-e.since/60
   const u=e.stage==='Power test'?5-age*1.25:age
   x=px*smooth(u,0,3);z=lerp(76.9,pz,smooth(u,0,3))
   y=lerp(13.1,py-palletOffset[craft[e.slot].type]+.048,smooth(u,3,4.55))
   grip=smooth(u,4.55,5)
  }
  beam.position.set(0,13.52,z);head.position.x=x
  swivel.rotation.y=-yaw*Math.PI/180
  // Allow the cable sockets to nest just below the drums when parked.
  const depth=Math.max(.61,12.97-y)
  for(const arm of forks)arm.scale.x=.05+.95*grip
  lines.scale.y=depth;sling.position.y=-depth
  for(const drum of drums)drum.rotation.z=depth/.183
  beacon.color.set(move||grip>0?0xff9618:0x72d9ed)
  if(move)beacon.color.multiplyScalar(.84+.44*Math.sin(time*8))
 }
 function carriage(type){
   const sled=group(ship),base=group(sled)
   const m=squadronCraft(sled,type)
   m.scale.setScalar(.27)
   m.position.y=.36+m.userData.height*.135
   m.traverse(obj=>{
    if(!obj.isMesh)return
    obj.material=obj.material.clone()
    obj.material.emissive.set(0x242636)
    obj.material.emissiveMap=obj.material.map
    obj.material.emissiveIntensity=.9
   })
   const half=.135*m.userData.length
   const end=half*.8
   rounded(base,iron,0,.196,0,2.64,.177,end*2,.048)
   // Pallet deck plates, recessed tie-downs and load-bearing bogies.
   for(let j=-3;j<=3;j++){
    const z=j*end*.274
    box(base,j%2?blue:frame,0,.288,z,2.17,.029,end*.265)
    for(const d of [-1,1]){
     tube(base,iron,d*.888,.311,z,.081,.081,.02,16).rotation.x=0
     tube(base,steel,d*.888,.322,z,.039,.039,.012,8).rotation.x=0
    }
   }
   for(const d of [-1,1]){
    rounded(base,blue,0,.203,d*end,2.55,.206,.104,.026)
    for(const k of [-1,1]){
     rounded(base,iron,k*1.143,.238,d*end,.344,.273,.221,.042)
     bearing(base,k*1.143,.239,d*(end+.117),.105,d)
     stripes(base,k*.704,.203,d*(end+.055),.46,.144,.23,d)
     for(let j=-1;j<=1;j++){
      const z=j*end*.68
      box(base,iron,k*1.06,.141,z,.286,.14,.302)
      tube(base,dark,k*1.06,.112,z,.077,.077,.202,20).rotation.set(0,0,Math.PI/2)
      tube(base,chrome,k*1.166,.112,z,.051,.051,.02,12).rotation.set(0,0,Math.PI/2)
     }
    }
   }
   for(const d of [-1,1]){
    box(base,steel,d*1.14,.28,0,.19,.16,half*1.61)
    for(const k of [-1,1]){
     box(base,iron,d*.48,.402,k*half*.31-.2,.31,.22,.11)
     tube(base,chrome,d*.48,.444,k*half*.31-.2,.097,.097,.187).rotation.x=0
     rounded(base,dark,d*.48,.548,k*half*.31-.2,.335,.043,.259,.017)
    }
    box(base,frame,d*.48,.402,-.2,.26,.27,half*.8)
   }
   box(base,steel,0,.405,half*.51,.42,.27,.39)
   const state=new T.MeshBasicMaterial()
   for(const d of [-1,1]){
    box(base,dark,0,.197,d*(end+.058),.902,.108,.043)
    for(let j=-3;j<=3;j++)box(base,state,j*.117,.197,d*(end+.086),.097,.046,.017)
   }
   // Linear motor shoes and amber motion indicators flank the turntable.
   for(const side of [-1,1]){
    for(let k=-2;k<=2;k++){
     const z=k*half*.31
     rounded(base,blue,side*1.287,.188,z,.123,.179,half*.257,.028)
     for(const edge of [-1,1])tube(base,chrome,side*1.356,.191,z+edge*half*.094,.03,.03,.023,6).rotation.set(0,0,Math.PI/2)
     box(base,state,side*1.354,.18,z,.02,.045,half*.123)
    }
   }
   finish(base,2.6)
   const shade=new T.Mesh(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({
    color:0x030619,transparent:true,depthWrite:false}))
   shade.rotation.x=-Math.PI/2
   ship.add(shade)
   cars[type].push({sled,state,shade,model:m,offset:m.position.y})
   return cars[type].at(-1)
 }
 batch(fixed);panelize(fixed,8)
 return (storage,move,e,craft,time)=>{
  hoist(move,e,craft,time)
  const count=cars.map(()=>0)
  function place(f,[x,y,z,yaw],moving,pad){
   const {sled,state,shade,model,offset}=cars[f.type][count[f.type]++]??carriage(f.type)
   sled.visible=true
   sled.position.set(x,y-offset,z)
   sled.rotation.y=-yaw*Math.PI/180
   // Level a Ferret off its nose as the pallet takes the weight.
   const pose=pad&&settled[f.type],rest=pose?1-smooth(y-pad[1],0,.6):0
   model.position.y=offset+(pose?rest*(pose.y-pad[1]):0)
   model.rotation.x=pose?rest*pose.pitch*Math.PI/180:0
   state.color.set(moving||f.travel?0xffad29:f.status==='Testing'?0xff5038:0x79f8cb)
   shade.visible=moving&&z<82
   shade.position.set(x,6.213,z)
   shade.scale.setScalar(2.4+.22*(y-7))
   shade.material.opacity=.58/(1+Math.max(0,y-7)*.48)
  }
  storage.forEach((f,i)=>{if(f)place(f,rackPose(i,f),false)})
  if(move){
   const pad=stand(move.stand)
   place(move.frame,position(move,pad),true,pad)
  }
  cars.forEach((list,i)=>{for(const c of list.slice(count[i]))c.sled.visible=c.shade.visible=false})
 }
}
