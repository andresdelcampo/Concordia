import * as T from 'three'
import {box,tube,batch,group} from './models.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export function serviceCart(root,i){
 const cart=group(root),dark=0x141d2a,steel=0x687a90,rim=0xbcc9d1
 const paint=[0xf1a42b,0xb94a32,0x378b96][i%3]
 const b=(...args)=>box(cart,...args)
 function rounded(color,x,y,z,w,h,l,r){
  const m=new T.Mesh(new RoundedBoxGeometry(w,h,l,2,r),new T.MeshStandardMaterial({color}))
  m.position.set(x,y,z);cart.add(m)
 }
 rounded(steel,0,.148,0,.424,.172,.26,.018)
 rounded(paint,0,.239,0,.46,.03,.29,.009)
 b(dark,0,.256,0,.431,.006,.267)
 rounded(dark,-.042,.305,0,.266,.096,.166,.012)
 for(const d of [-1,1]){
  for(const k of [-1,1]){
   const x=d*.153
   tube(cart,dark,x,.052,k*.131,.052,.052,.044,24)
   tube(cart,rim,x,.052,k*.154,.033,.033,.007)
   tube(cart,steel,x,.052,k*.159,.024,.024,.006)
   tube(cart,dark,x,.052,k*.164,.011,.011,.007,6)
   b(paint,d*.195,.164,k*.125,.023,.123,.021)
  }
  for(let j=0;j<3;j++){
   const y=.115+j*.043
   b(dark,0,y,d*.132,.356,.042,.008)
   b(steel,0,y,d*.137,.344,.036,.005)
   b(rim,0,y+.008,d*.143,.194,.008,.01)
   b(j===1?paint:rim,.133,y,d*.141,.04,.013,.004)
  }
  for(let j=0;j<8;j++)b(dark,d*.213,.152,j*.023-.081,.006,.084,.013)
  b(rim,d*.192,.295,-.11,.013,.154,.014)
  b(dark,d*.192,.283,-.11,.026,.049,.026)
 }
 b(rim,0,.37,-.11,.397,.014,.014)
 b(dark,0,.37,-.11,.258,.023,.024)
 for(let j=0;j<4;j++){
  const coil=new T.Mesh(new T.TorusGeometry(.046,.005,6,28),new T.MeshStandardMaterial({color:j===3?paint:dark}))
  coil.position.set(.15,.31,(j-1.5)*.012);cart.add(coil)
 }
 b(steel,.15,.29,0,.024,.063,.071)
 b(rim,.15,.32,0,.016,.016,.09)
 for(let j=0;j<3;j++){
  tube(cart,steel,.108+j*.039,.274,.087,.014,.014,.03).rotation.x=0
  tube(cart,j===0?paint:dark,.108+j*.039,.295,.087,.011,.011,.016).rotation.x=0
 }
 batch(cart)
 for(const d of [-1,1])plate(cart,-.042,.305,d*.084,.243,.075,768,240,p=>{
  rect(p,ink,0,0,768,240)
  type(p,yellow,18,53,43,'GSE   0'+(i+1))
  type(p,ivory,315,53,35,d>0?'POWER   /   DC':'SYSTEM TEST')
  rect(p,'#103747',18,75,426,151)
  for(let k=0;k<40;k++)rect(p,'#62f7ed',26+k*10,146+38*Math.sin(k*.46+i),9,7)
  for(let k=0;k<5;k++)rect(p,k===4?yellow:'#68dfe9',474,83+k*29,236-k*23,15)
 },d<0)
 return cart
}

// Draw in face coordinates so lettering and small fittings survive the
// hangar's unequal horizontal and vertical scales.
export function plate(root,x,y,z,w,h,width,height,draw,reverse=false){
 const c=document.createElement('canvas')
 c.width=width;c.height=height
 draw(c.getContext('2d'))
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({
  map,roughness:.72,emissiveMap:map,emissive:0x888888
 }))
 m.position.set(x,y,z)
 if(reverse)m.rotation.y=Math.PI
 root.add(m)
 return m
}

const ink='#101926',ivory='#deeaf1',yellow='#ffbd36'
function rect(p,c,x,y,w,h){
 p.fillStyle=c;p.fillRect(x,y,w,h)
}
function type(p,c,x,y,size,text){
 p.font='bold '+size+'px Arial';p.fillStyle=c;p.fillText(text,x,y)
}
export function stripes(p,x,y,w,h){
 rect(p,ink,x,y,w,h)
 p.save();p.beginPath();p.rect(x,y,w,h);p.clip()
 p.transform(1,0,-.7,1,x,y)
 for(let i=0;i<w+h;i+=h*1.6)rect(p,yellow,i,0,h*.8,h)
 p.restore()
}
export function panel(p,x,y,w,h,index){
 rect(p,ink,x,y,w,h)
 const g=p.createLinearGradient(0,y,0,y+h)
 const color=['#536683','#435370','#697b90','#475e79'][index%4]
 g.addColorStop(0,'#28394d');g.addColorStop(.13,color);g.addColorStop(.85,color);g.addColorStop(1,'#243449')
 rect(p,g,x+3,y+3,w-6,h-6)
 rect(p,'#99acbb',x+5,y+4,w-10,2)
 for(const a of [x+14,x+w-14])for(const b of [y+14,y+h-14]){
  p.beginPath();p.arc(a,b,5,0,Math.PI*2);p.fillStyle=ink;p.fill()
  rect(p,'#abb8c0',a-2,b-2,4,3)
 }
 if(index%3===0){
  for(let i=0;i<5;i++)rect(p,ink,x+32,y+26+i*10,w*.4,6)
 }else{
  rect(p,ink,x+30,y+22,76,23)
  type(p,ivory,x+36,y+39,16,'FD  '+(100+index))
  for(let i=0;i<3;i++)rect(p,ivory,x+30,y+53+i*6,56-i*8,2)
 }
}

export function berthMarkings(room,x,y,index){
 plate(room,x,y+1.51,-9.434,5.2,1.94,1024,384,p=>{
  rect(p,'#400f1a',0,0,1024,384)
  for(const a of [0,520]){
   const g=p.createLinearGradient(0,0,0,384)
   g.addColorStop(0,'#742132');g.addColorStop(.4,'#c64441');g.addColorStop(1,'#812333')
   rect(p,g,a,4,504,376)
   rect(p,'#67212a',a,130,504,109)
   for(const u of [a+17,a+479])for(let b=24;b<384;b+=83)rect(p,'#371324',u,b,8,8)
  }
  type(p,'#ffcf94',73,230,136,'B 0'+(index+1))
  type(p,ivory,589,199,43,'PRESSURE SEAL')
  stripes(p,592,272,346,32)
  for(let k=0;k<6;k++)rect(p,'#621723',75+48*k,56,31,34)
 })
}

export function bulkheads(scene,shell,alert){
 const steel=0x8497ad,black=0x111c2c,brass=0xb87839
 const b=(...args)=>box(shell,...args)
 plate(scene,46,21,-48.14,15.7,11,1536,640,p=>{
  for(let i=0;i<4;i++)panel(p,384*i,0,384,640,i+1)
  rect(p,'#172436ad',0,0,1536,640)
  type(p,'#ffda4a',433,543,614,'65')
  type(p,ivory,55,166,63,'CVS')
  type(p,ivory,55,213,30,'FLIGHT DECK')
  for(const x of [49,1247]){
   stripes(p,x,545,240,41)
   for(let j=0;j<7;j++)rect(p,ink,x,320+j*20,240,11)
  }
 })
 for(const d of [-1,1]){
  const x=d*48.5
  plate(scene,x,15,-50.42,20,30,1024,928,p=>{
   for(let i=0;i<4;i++)for(let j=0;j<5;j++)panel(p,i*256,j*186,256,186,i+j*5+d+1)
   stripes(p,0,849,1024,42)
   if(d<0)type(p,ivory,272,117,49,'SERVICE LIFT')
  })
  // Edge channels and a clamped hydraulic bundle beside the lift / hull number.
  for(let i=0;i<3;i++){
   const a=d*(54.75+i*.84)
   tube(shell,i===1?brass:steel,a,14,-49.35,.32,.32,27).rotation.x=0
   for(let j=2;j<28;j+=5)tube(shell,black,a,j,-49.35,.4,.4,.46).rotation.x=0
  }
  for(const a of [38.7,53.8]){
   b(black,d*a,14,-49.44,.68,28,2)
   b(steel,d*a,14,-48.35,.44,28,.26)
   for(let j=1;j<28;j+=4)b('#ffbb48',d*a,j,-48.15,.22,1.65,.18)
  }
  for(const y of [3.4,10.6,14.4,27.6]){
   b(black,d*46,y,-49,14,1,1.7)
   b(steel,d*46,y,-48,14,.32,.4)
  }
  for(let i=0;i<5;i++){
   b(black,d*(40.4+i*2.8),12.5,-49,2.65,2.58,2)
   for(let k=0;k<4;k++)b(steel,d*(40.4+i*2.8),11.74+k*.49,-47.87,2.36,.19,.4).rotation.x=.32
  }
  b('#d5faff',d*46,28,-47.96,9,.23,.25)
 }
 plate(scene,0,15,58.91,73,30,4096,1024,p=>{
  for(let i=0;i<16;i++)for(let j=0;j<6;j++)panel(p,i*256,j*171,256,171,i+17*j)
  rect(p,ink,0,92,4096,149)
  type(p,yellow,710,202,85,'03   /   AIR')
  type(p,ivory,1624,205,108,'REPAIR DECK')
  type(p,yellow,2950,202,85,'04   /   OPS')
  stripes(p,0,953,4096,46)
  // Two interlocking blast door leaves with inset armour and pull releases.
  for(let i=0;i<2;i++){
   const x=1360+i*688
   panel(p,x,300,688,724,i+1)
   rect(p,ink,x+58,416,572,450)
   panel(p,x+66,424,556,434,2)
   rect(p,'#a04732',x+67,583,554,105)
   type(p,ivory,x+182,655,61,i?'CLEAR':'KEEP')
   stripes(p,x+12,935,664,65)
  }
 },true)
 for(const d of [-1,1]){
  for(const a of [12.5,27,35]){
   b(black,d*a,15,58.24,1.28,30,1.32)
   b(steel,d*a,15,57.48,.76,30,.28)
   for(let y=2;y<30;y+=6)b(black,d*a,y,57.24,1.1,.48,.29)
  }
  for(let k=0;k<3;k++){
   const x=d*(29+k*2)
   tube(shell,k===1?brass:steel,x,14,58,.65,.65,27).rotation.x=0
   for(const y of [3,11,20,26])tube(shell,black,x,y,58,.78,.78,.74).rotation.x=0
  }
  for(let j=0;j<3;j++){
   const x=d*(15.5+4.4*j)
   b(black,x,6.6,58.18,4.24,10.9,1.4)
   b(steel,x,6.6,57.48,3.98,10.42,.3)
   for(let k=0;k<8;k++)b(black,x,3+k*.64,57.2,3.28,.34,.33)
   b(black,x,10,57.17,3.5,1.65,.4)
   for(let k=0;k<4;k++)b(k===j?alert:'#ffb13b',x-.99+k*.66,10,56.9,.35,.66,.23)
  }
  for(const a of [6,20]){
   b(black,d*a,22.26,58.34,10,.89,1.13)
   b('#dcfaff',d*a,22.18,57.56,9,.29,.45)
  }
  b(black,d*1.25,10,58.48,.8,4,.72)
  b(brass,d*1.25,10,58,.44,3,.44)
 }
 b(black,-20,17,58,11.38,8.35,1.7)
 // Fan cages are elliptical locally to read circular in carrier space.
 for(const x of [16.5,23]){
  const fan=group(scene,x,17,58.35)
  fan.scale.y=.49/.29
  tube(fan,steel,0,0,0,2.87,2.87,.86,48)
  tube(fan,black,0,0,-.51,2.62,2.62,.24,48)
  for(let k=0;k<11;k++){
   const a=k*Math.PI*2/11
   box(fan,steel,1.44*Math.cos(a),1.44*Math.sin(a),-.77,1.84,.49,.18).rotation.z=a+.39
  }
  tube(fan,brass,0,0,-.92,.74,.74,.55,24)
  for(let k=-4;k<=4;k++)box(fan,black,0,k*.53,-1.27,2*Math.sqrt(7-k*k*.53*.53),.09,.12)
  batch(fan)
 }
}
