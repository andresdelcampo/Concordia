import * as T from 'three'
import {group,box,batch} from './models.js'
import {squadronCraft} from './fighters.js'
import {concordia} from './profiles.js'
import {stationDeck,stationYaw,visitTime,padTurn} from './station-flight.js'
import {stationCrew} from './crew.js'

// Local +Z points out through bay 3. The packed station's 30-sided lower
// rim spans y = -108.3 to -95.38 at its lip, with a radius-30 spindle.
const step=2*Math.PI/stationDeck.bays

function paint(w,h,draw){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 draw(canvas.getContext('2d'),w,h)
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 return new T.MeshBasicMaterial({map,side:T.DoubleSide})
}

// Map in deck units so the inset lights, panel joints and painted guides
// continue to the lip without stretching as the sector widens.
function surface(roof){
 return paint(1536,2048,c=>{
  c.scale(16,16);c.translate(48,-32)
  const rect=(color,x,z,w,d)=>{c.fillStyle=color;c.fillRect(x,z,w,d)}
  rect('#171932',-48,32,96,128)
  for(let i=-6;i<6;i++)for(let j=4;j<20;j++){
   const x=i*8,z=j*8,l=roof?23:39+((i*17+j*31)**2%7)*.55
   rect('hsl(235 24% '+l+'%)',x+.04,z+.04,7.92,7.92)
   rect('#ffffff26',x+.07,z+.07,7.82,.07)
   rect('#11122b55',x+.1,z+7.86,7.8,.1)
   for(const a of [.28,7.72])for(const b of [.28,7.72])rect('#171b3980',x+a,z+b,.11,.11)
   if((i+j)%3===0)for(let k=0;k<8;k++)rect('#10112e55',x+.5+k*.13,z+.55,.08,.42)
  }
  function pool(x,z,r,color){
   const g=c.createRadialGradient(x,z,0,x,z,r)
   g.addColorStop(0,color);g.addColorStop(1,'#787aff00')
   rect(g,x-r,z-r,2*r,2*r)
  }
  for(const s of [-1,1]){
   for(let z=50;z<150;z+=20)pool(s*9,z,13,roof?'#818cdc99':'#bfcfff88')
   if(roof)continue
   rect('#202244',s*10-.26,42,.52,110)
   rect('#acb2e3',s*10-.06,42,.12,110)
   for(let z=48;z<152;z+=4)rect(z>140?'#ffe484':'#cbfaff',s*10-.12,z,.24,1.3)
   for(let z=78;z<150;z+=6)rect('#d7dcff99',s*7,z,.14,3)
   for(let j=0;j<5;j++)rect('#f5edcb',s*(3+j),146,.52,4)
   for(let z=54;z<76;z+=10){
    rect('#ffd57e',s*5-.06,z,.12,6)
    rect('#ffd57e',s*5-(s>0?2:0),z,2,.13)
   }
  }
  if(!roof){
   for(let z=65;z<145;z+=5)rect('#e3e7ffad',-.1,z,.2,2.4)
   for(const x of [-14,14])pool(x,50,5,'#090927ee')
   for(const x of [-4,4])pool(x,49,4,'#080922ed')
   c.font='bold 1.2px monospace';c.textAlign='center'
   c.fillStyle='#ffdc90';c.fillText('KEEP CLEAR',0,53)
  }
  const shade=c.createLinearGradient(0,39,0,50)
  shade.addColorStop(0,'#090920ef');shade.addColorStop(1,'#15143000')
  rect(shade,-20,38,40,12)
 })
}

export function stationInterior(parent){
 const deck=group(parent,0,stationDeck.floor,0)
 const floor=surface(false),roof=surface(true)
 const stripe=paint(512,64,(c,w,h)=>{
  c.fillStyle='#151324';c.fillRect(0,0,w,h)
  c.fillStyle='#ffb920';c.transform(1,0,1,1,0,0)
  for(let i=-64;i<w;i+=64)c.fillRect(i,0,32,h)
 })
 const door=paint(768,512,(c,w,h)=>{
  c.fillStyle='#9499bd';c.fillRect(0,0,w,h)
  for(const x of [22,482])for(const y of [20,230,380]){
   c.fillStyle='#73799c';c.fillRect(x,y,252,116)
   c.fillStyle='#bbc0d9';c.fillRect(x+6,y+6,240,104)
   c.fillStyle='#a1a7c7';c.fillRect(x+6,y+12,235,98)
  }
  c.beginPath();c.moveTo(384,0)
  for(let y=72;y<400;y+=204){
   c.lineTo(384,y);c.lineTo(312,y+46);c.lineTo(312,y+106);c.lineTo(384,y+152)
   c.save();c.translate(462,y+16);c.rotate(Math.PI/2)
   c.drawImage(stripe.map.image,0,0,160,64,0,0,122,52);c.restore()
  }
  c.lineTo(384,h)
  for(const [width,color] of [[24,'#c7cce3'],[15,'#696f94'],[6,'#262944']]){
   c.lineWidth=width;c.strokeStyle=color;c.stroke()
  }
 })
 const navy=0x171933,steel=0x565e90,trim=0x999fd0,white=0xeceeff,green=0x97ff36
 // Bake fixture shading into vertex colors. The carrier's moving sunlight
 // and its shadow map do not reach inside this enclosed deck.
 const cube=new T.BoxGeometry().toNonIndexed(),v=new T.Vector3(),color=new T.Color()
 const pos=[],rgb=[]
 function block(x,y,z,w,h,d,tint,roll=0,pitch=0){
  const matrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,0,roll))
  matrix.scale(v.set(w,h,d)).setPosition(x,y,z)
  color.setHex(tint)
  for(let i=0;i<36;i++){
   v.fromBufferAttribute(cube.attributes.position,i).applyMatrix4(matrix)
   pos.push(v.x,v.y,v.z)
   const f=tint===white||tint===0xffd24b?2.8:i<12?.56:i<18?1.18:i<24?.38:1
   rgb.push(color.r*f,color.g*f,color.b*f)
  }
 }
 const sector=group(deck)
 function panel(mat,x,y,z,w,h){
  const m=new T.Mesh(new T.PlaneGeometry(w,h),mat)
  m.position.set(x,y,z);sector.add(m);return m
 }
 const points=[]
 for(const a of [-1.5,-.5,.5,1.5]){
  const angle=a*step/3
  for(const r of [36,152.25])points.push(r*Math.sin(angle),0,r*Math.cos(angle))
 }
 const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setIndex([0,1,2,2,1,3,2,3,4,4,3,5,4,5,6,6,5,7])
 const uv=[]
 for(let i=0;i<points.length;i+=3)uv.push(.5+points[i]/96,1-(points[i+2]-32)/128)
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 sector.add(new T.Mesh(geo,floor))
 const lid=new T.Mesh(geo,roof);lid.position.y=stationDeck.ceiling;sector.add(lid)
 // Service core, split pressure doors, projecting lintel and light boxes.
 // Leave the doorway hollow so no backing face competes with the leaves.
 block(0,9.78,38,26,5.46,3,navy)
 for(const s of [-1,1])block(s*9.12,3.52,38,7.76,7.04,3,navy)
 panel(door,0,3.55,39.15,10.6,7.1)
 for(const s of [-1,1]){
  block(s*5.25,3.55,39.48,.24,7.1,.94,0x282e50)
  block(s*4.86,3.5,39.23,.17,6.97,.23,steel)
  for(let j=0;j<4;j++){
   const y=.8+j*1.78
   block(s*4.96,y,39.47,.62,.44,.33,navy)
   block(s*4.96,y,39.67,.43,.28,.13,trim)
   block(s*4.96,y,39.76,.25,.07,.08,steel)
  }
  for(let j=0;j<3;j++){
   const y=[6.02,3.13,1.05][j]
   block(s*3,y,39.28,3.19,1.36,.18,0xaab1ce)
   block(s*3,y+.62,39.4,3.16,.06,.09,0xdbe0f5)
   for(const a of [-1,1])for(const b of [-1,1])block(s*3+a*1.46,y+b*.51,39.42,.09,.09,.11,steel)
   for(let k=0;k<6;k++)block(s*(4.15-k*.14),y-.26,39.4,.07,.28,.08,steel)
  }
 }
 block(0,7.6,40,25.9,.9,1,steel)
 block(0,8.35,41,27,.7,4,trim)
 block(0,8.8,41,27,.24,4,navy)
 panel(stripe,0,8.33,43.02,9,.65)
 for(let i=-1;i<=1;i++)block(i*3.5,7.48,40.55,2.9,.12,.1,green)
 for(const s of [-1,1]){
  block(s*5.58,3.6,40,.34,7.2,1,steel)
  block(s*5.58,4,40.54,.12,3,.1,green)
  block(s*9,3.6,39.85,5.6,7.2,.6,0x353964)
  for(let j=0;j<3;j++){
   block(s*9,1.22+j*2.35,40.2,4.9,2.23,.2,0x484e79)
   block(s*9,1.92+j*2.35,40.32,3.6,.1,.08,navy)
  }
  block(s*9,3.25,40.34,2.3,.09,.08,green)
  block(s*12.3,4,41,1.4,8,3,steel)
  block(s*12.3,4,42.55,.88,7.6,.2,trim)
  // Power trunks and collars, terminal screens and recessed louvres.
  for(let k=0;k<3;k++){
   const x=s*(10.42+k*.33)
   block(x,3.6,40.64,.24,7.2,.26,k===1?0xbe7728:navy)
   for(let j=0;j<4;j++)block(x,1+j*1.65,40.66,.31,.16,.34,trim)
  }
  for(let k=0;k<10;k++)block(s*8,5.15+k*.12,40.52,3,.066,.32,navy)
  block(s*6.4,1.46,40.61,.91,1.8,.66,steel)
  block(s*6.4,1.66,41,.79,1.04,.18,navy)
  block(s*6.4,1.83,41.11,.58,.46,.08,0x2da4ca)
  for(let j=0;j<4;j++)block(s*6.4-.2+j*.14,1.37,41.12,.08,.08,.1,j===3?green:0xffae23)
  for(let j=0;j<8;j++)block(s*12.3,.55+j*.94,42.7,1.08,.085,.19,navy)
  for(let j=0;j<9;j++)block(s*9,10+j*.22,40,5,.11,1,steel)
  // Radial gantries, suspended work lights and edge ribs.
  block(s*9,11.9,94,1.65,1.2,107,navy)
  block(s*9,11.27,94,1.3,.15,107,steel)
  for(let z=50;z<150;z+=20){
   block(s*9,11.14,z,.84,.15,13,white)
   block(s*9,11,z-7,1.55,.5,.5,trim)
   block(s*9,11,z+7,1.55,.5,.5,trim)
  }
  block(s*13.8,5.6,49,1.55,11.2,2.6,navy)
  block(s*13.8,4.5,50.35,1,8.9,.17,steel)
  block(s*13.8,1,49,2.1,2,3,steel)
  for(let k=0;k<3;k++)block(s*13.8,.53+k*.52,50.55,1.88,.18,.14,0xfab432)
  for(let k=0;k<5;k++)block(s*13.8,2.6+k*1.28,50.5,1.25,.12,.17,navy)
  block(s*12.7,9.85,49,1.4,4,2.4,steel,-s*.7)
  block(s*8,9.8,49,5,.86,1.3,navy)
  panel(stripe,s*8,9.8,49.67,5,.78)
  for(let k=-1;k<=1;k++)block(s*8+k*1.6,9.31,49,.92,.16,.68,0xffd24b)
 }
 block(0,11.7,49,30,1.6,3,steel)
 block(0,10.65,49,7,3.35,3.4,navy)
 for(let z=69;z<149;z+=20){
  block(0,12,z,z*.65,1,1.3,steel)
  for(const s of [-1,1]){
   for(let k=0;k<3;k++)block(s*(5+k*.37),12.05,z-10,.22,.33,19,k===1?steel:navy)
   block(s*4,11.36,z,2.8,.36,1.65,navy)
   for(let k=0;k<3;k++)block(s*4-.88+k*.88,11.13,z,.68,.17,1.26,white)
  }
 }
 // Two sloped return walls flank each open 32-unit aperture.
 const body=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3))
 body.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 const solid=new T.MeshBasicMaterial({vertexColors:true})
 sector.add(new T.Mesh(body,solid))
 pos.length=rgb.length=0
 block(0,6.25,150,31.9,12.5,2,navy)
 for(let i=-2;i<=2;i++){
  block(i*6.25,6.25,148.8,6.12,12.4,.7,0x363964)
  for(const s of [-1,1]){
   block(i*6.25,6.25+s*4.6,147,6.12,.7,4.6,steel,0,-s*.72)
   block(i*6.25,6.25+s*1.6,148,5.9,.16,.7,trim)
  }
  block(i*6.25,6.25,148,5.8,.26,.7,white)
 }
 for(const s of [-1,1]){
  block(s*15.3,6.25,148,1.3,12.5,6,steel)
  block(s*15.3,6.25,144.9,.32,10,.3,white)
  block(s*15.3,6.25,151.1,.22,9,.3,green)
 }
 const wall=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3))
 wall.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 for(const s of [-1,1]){
  const m=new T.Mesh(wall,solid);m.rotation.y=s*step/3;sector.add(m)
 }
 const turntable=paint(512,512,c=>{
  c.translate(256,256)
  for(const [r,color] of [[256,'#101427'],[250,'#adb9d2'],[244,'#313654'],[224,'#101426'],[217,'#535b7e']]){
   c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill()
  }
  for(let i=0;i<48;i++){
   c.fillStyle=i%4?'#8496bb':'#ffce5b';c.fillRect(-8,227,16,13)
   c.rotate(Math.PI/24)
  }
  c.fillStyle='#353b5b'
  for(let i=-2;i<=2;i++)c.fillRect(i*64,-162,2,324)
  c.fillStyle='#ffc950'
  for(const s of [-1,1])c.fillRect(s*110,-147,6,294)
  c.beginPath();c.moveTo(0,-195);c.lineTo(-38,-150);c.lineTo(38,-150);c.fill()
 })
 const pads=Array.from({length:stationDeck.bays},(_,i)=>{
  const g=i?sector.clone().rotateY(i*step):sector
  if(i)deck.add(g)
  return g
 }).map(g=>[-1,1].map(side=>{
  const pad=new T.Mesh(new T.CircleGeometry(4.25,80),turntable)
  pad.position.set(side*5,.012,stationDeck.stop);pad.rotation.x=-Math.PI/2;g.add(pad)
  return pad
 }))
 deck.children.forEach((g,i)=>{
  const n=(i+2)%stationDeck.bays+1
  const sign=paint(512,256,(c,w,h)=>{
   const gradient=c.createLinearGradient(0,0,w,0)
   gradient.addColorStop(0,'#444a73');gradient.addColorStop(.5,'#ffffff');gradient.addColorStop(1,'#444a73')
   c.fillStyle=gradient;c.fillRect(0,0,w,h)
   c.font='italic 1000 248px Arial';c.textAlign='center'
   c.fillStyle='#814009';c.fillText(n,263,224)
   c.fillStyle='#ffbf10';c.fillText(n,256,216)
  })
  const m=new T.Mesh(new T.PlaneGeometry(6.42,3.08),sign)
  m.position.set(0,10.65,50.73);g.add(m)
 })
 parkedCraft(deck)
 const active=group(deck)
 const shadows=[-1,1].map(side=>{
  const mat=paint(128,128,c=>{
   const grad=c.createRadialGradient(64,64,0,64,64,64)
   grad.addColorStop(0,'#08091c');grad.addColorStop(1,'#08091b00')
   c.fillStyle=grad;c.fillRect(0,0,128,128)
  })
  mat.transparent=true;mat.depthWrite=false
  const m=new T.Mesh(new T.PlaneGeometry(6.6,8),mat)
  m.rotation.x=-Math.PI/2;m.position.x=side*5;m.position.y=.045;active.add(m)
  return m
 })
 const crew=stationCrew(active)
 return (time,v,craft)=>{
  deck.rotation.y=stationYaw(time)
  active.visible=!!v
  if(!v)return
  active.rotation.y=v.sector*step
  const t=visitTime(v,time*60),run=t-v.release
  crew(time,run,craft)
  shadows.forEach((m,i)=>{
   const pad=pads[(v.sector%pads.length+pads.length)%pads.length][i]
   pad.rotation.z=(i?-1:1)*padTurn(t,v.release)
   const a=craft[i]
   m.position.z=Math.sqrt(Math.max(0,(a.x-v.x)**2+(a.z-v.z)**2-25))
   m.visible=t>=0&&m.position.z<148
   m.rotation.z=pad.rotation.z
   m.material.opacity=.85*(1-T.MathUtils.smoothstep(a.y-v.y,.8,6))
  })
 }
}

// Static visitors share the wing's meshes, with no simulation or roster entries.
function parkedCraft(deck){
 const shadow=paint(128,128,c=>{
  const grad=c.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'#09091bef');grad.addColorStop(1,'#09091b00')
  c.fillStyle=grad;c.fillRect(0,0,128,128)
 })
 shadow.transparent=true;shadow.depthWrite=false
 const dark='#15162b',silver='#a3afca',gold='#ec9c2b'
 const hose=new T.MeshBasicMaterial({color:0x151522})
 const paintwork=new Map()
 for(const [index,types] of [[0,[2,5,2,5]],[1,[5,2]],[9,[2,0]],[4,[0,5]]]){
  // Skip the high-detail aircraft when the station is a distant contact.
  const lod=new T.LOD(),bay=new T.Group(),kit=group(bay)
  lod.position.z=48;bay.position.z=-48
  lod.addLevel(bay,0).addLevel(new T.Group(),340)
  deck.children[index].add(lod)
  types.forEach((type,i)=>{
   const x=(i-(types.length-1)/2)*5.35,z=48
   const m=squadronCraft(bay,type)
   m.scale.setScalar(concordia.craftScale)
   const height=.18+m.userData.height*concordia.craftScale/2
   m.position.set(x,height,z)
   m.traverse(o=>{
    if(!o.isMesh)return
    if(!paintwork.has(o.material)){
     const mat=o.material.clone()
     mat.emissiveMap=mat.map;mat.emissive.set(0x646780)
     paintwork.set(o.material,mat)
    }
    o.material=paintwork.get(o.material)
   })
   const shade=new T.Mesh(new T.PlaneGeometry(5.2,6),shadow)
   shade.position.set(x,.035,z);shade.rotation.x=-Math.PI/2;bay.add(shade)
   for(const s of [-1,0,1]){
    const u=x+s*.46,v=z+(s?.57:-.78)
    box(kit,dark,u,.068,v,.16,.13,.32)
    box(kit,silver,u-s*.09,height*.52,v,.065,height,.086).rotation.z=s*.28
    box(kit,gold,u,.045,v+.2,.24,.09,.09)
   }
   // Wheeled power cart, tie-downs and umbilical to the fuselage.
   const u=x+1.67,v=z-1.6
   box(kit,dark,u,.16,v,.72,.13,1.06)
   box(kit,gold,u,.41,v,.67,.43,.97)
   box(kit,silver,u,.66,v,.73,.08,1.02)
   box(kit,dark,u,.45,v+.5,.57,.23,.06)
   box(kit,'#87ffe6',u-.12,.46,v+.54,.21,.08,.04)
   for(const s of [-1,1]){
    for(const a of [-1,1])box(kit,dark,u+s*.34,.11,v+a*.35,.105,.22,.22)
    for(let k=0;k<6;k++)box(kit,dark,u+s*.34,.42,v-.32+k*.1,.035,.23,.045)
   }
   const curve=new T.CatmullRomCurve3([[u,.37,v+.52],[u+.18,.05,v+.93],[u+.23,.04,z+.65],[x+.6,.04,z+.75],[x+.2,height,z+.25]].map(p=>new T.Vector3(...p)))
   bay.add(new T.Mesh(new T.TubeGeometry(curve,24,.033,6,false),hose))
  })
  batch(kit)
 }
}
