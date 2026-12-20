import * as T from 'three'
import {group,batch} from './models.js'
import {fur} from './crew-materials.js'

const bell=(x,w)=>Math.exp(-((x/w)**2))
const smooth=T.MathUtils.smoothstep
// Sculpt the bridge, muzzle, cheek ruffs and jaw as one continuous pelt.
// Coordinates for the markings are millimetres from the same jaw pivot.
function pelt(atlas){
 const amber=new T.Color(0xe98a26),dark=new T.Color(0x231a1b),white=new T.Color(0xffefd7)
 const geo=new T.SphereGeometry(1,208,136)
 const p=geo.attributes.position,jaw=p.clone(),colors=[],photo=[],c=new T.Color(),tufts=[]
 for(let i=0;i<p.count;i++){
  const a=p.getX(i),b=p.getY(i),f=-p.getZ(i),front=smooth(f,0,.62)
  const y=87+b*120
  const x=a*(93+3*bell(y-66,28)+5*bell(y-9,44)+9*bell(y-155,35))
  const r=Math.abs(x),eyeLine=y-111-(r-38)*.25
  const muzzle=bell(r-22,26)*bell(y-37,23)
  const nose=bell(x,24)*bell(y-68,45)
  const orbit=bell(r-38,16)*bell(eyeLine,10)
  const brow=bell(r-38,24)*bell(eyeLine-14,11)
  const lip=y-20+.007*r*r
  // Fan the side coat out below the ears, then let it hang past the jaw.
  // Stagger the ends of successive layers around the curve of the cheek.
  const side=smooth(Math.abs(a),.49,.84)*smooth(y,-29,33)*(1-smooth(y,110,180))
   *(1-smooth(f,.51,.8))
  const layer=y+21*f+2*Math.sin(f*13)+Math.sin(f*39+x*.08)
  const fringe=side*(4*Math.pow(.5+.5*Math.cos(layer*.26),3)+1.2*Math.sin(x*11+y*3+f*124))
  const width=side*(12+10*bell(y-69,50))+fringe
  const fall=side*(4+36*bell(y-24,46))+fringe*smooth(117-y,0,85)
  const z=100*f+front*(37*nose+43*muzzle+12*brow-12*orbit+13*bell(r-61,24)*bell(y-64,32)
   +48*bell(y-8,23)*bell(x,45)-7*bell(lip,2.4)*bell(x,40))
  const grain=Math.sin(x*11+y*3+f*124)*Math.cos(y*7-x*3)
  p.setXYZ(i,(x+Math.sign(x)*width)*.001,(y-fall)*.001,-(z+side*f*18)*.001)
  // Stretch the dark lip crease while the whisker pads stay on the muzzle.
  const drop=13*front*(1-smooth(r,12,52))*(1-smooth(lip,-2,2))
  jaw.setXYZ(i,p.getX(i),p.getY(i)-drop*.001,p.getZ(i)+drop*.00028)
  // Bottom-right of the wing atlas. Registration follows the brow,
  // curved bridge, broad nose and split muzzle on the feline sculpt.
  const u=948-x*(3.12-.25*smooth(r,52,93))
  const v=839-(y-111)*(y>=111?2.16:3.18)
  const crown=smooth(y,150,198)
  const edge=smooth(f,.15-.22*crown,.52-.38*crown)*smooth(y,-18,2)
  const weight=edge*(1-smooth(r,79,98))*(1-smooth(orbit,.5,.75))
  photo.push(u/1254,Math.max(0,1-v/1254),weight)
  const cheek=smooth(r-.47*(y-72)+grain*3,40,59)
  const beard=1-smooth(y+.006*x*x+grain*3,42,55)
  c.copy(amber).lerp(white,Math.max(cheek,beard))
  const stripe=y>114?Math.cos(.27*r+.082*y+1.4*Math.sin(y*.084+r*.065)):
   Math.cos(.27*y-.15*r+.7*Math.sin(r*.15)+side*(.053*(y-62)-3*f))
  c.lerp(dark,smooth(stripe+grain*.19,.12,.55)*smooth(r+Math.max(0,y-112),38,77))
  if(f>0){
   c.lerp(white,brow*.88)
   c.lerp(dark,.84*bell(r-15-.23*(y-116),3.7)*bell(y-134,27))
   c.lerp(dark,.75*bell(r-60+.7*(y-111),6.2)*bell(y-117,23))
   c.lerp(white,.87*muzzle)
   const mask=bell(eyeLine+12,3.8)*bell(r-44,22)+bell(eyeLine+21,4)*bell(r-56,18)
   c.lerp(dark,Math.min(1,mask*.84))
   c.lerp(white,bell(eyeLine+16,4)*bell(r-41,22)*.95)
   c.lerp(dark,Math.max(smooth(orbit,.14,.53),bell(lip,2.5)*bell(x,39),bell(x,2.2)*bell(y-37,14)))
   if(muzzle>.19&&r>9&&Math.sin(r*.77+y*.32)+Math.cos(y*.94-r*.23)>1.22)c.lerp(dark,.95)
  }
  c.multiplyScalar(.94+grain*.16)
  colors.push(c.r,c.g,c.b)
  if(side>.14)tufts.push([i,side,f])
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
 geo.setAttribute('portrait',new T.Float32BufferAttribute(photo,3))
 geo.morphAttributes.position=[jaw]
 const face=new T.Mesh(geo,fur(new T.MeshStandardMaterial({vertexColors:true,roughness:.96}),atlas))
 face.add(cheekFur(geo,tufts,atlas))
 return face
}
// Tapered guard hairs inherit the colour and lighting of their roots.
function cheekFur(pelt,tufts,atlas){
 const geo=new T.BufferGeometry(),positions=[],normals=[],colors=[],photo=[],indices=[]
 const {position,normal,color,portrait}=pelt.attributes
 let seed=714
 const random=()=> (seed=seed*16807%2147483647)/2147483647
 for(const [i,side,f] of tufts){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i),d=Math.sign(x)
  const low=1-smooth(y,.01,.13)
  for(let j=0;j<3;j++){
   const length=side*(.003+.009*random()),w=.0004+.0009*random()
   const h=y+.003*(random()-.5),depth=z+.003*(random()-.5)
   const dx=d*length*(.85-.55*low+.4*random()),dy=length*(.06-low-.45*random())
   const dz=length*(.45-random()-.7*f)
   // Keep the outward pelt normal on both sides of each strand.
   const v=positions.length/3
   indices.push(v,v+1,v+2,v,v+2,v+1)
   positions.push(x-d*.001,h-w,depth+w,x-d*.001,h+w,depth-w,x+dx,h+dy,depth+dz)
   const shade=.72+.48*random()
   for(let k=0;k<3;k++){
    normals.push(normal.getX(i),normal.getY(i),normal.getZ(i))
    colors.push(color.getX(i)*shade,color.getY(i)*shade,color.getZ(i)*shade)
    photo.push(portrait.getX(i),portrait.getY(i),portrait.getZ(i))
   }
  }
 }
 for(const [key,data] of Object.entries({position:positions,normal:normals,color:colors,portrait:photo}))
  geo.setAttribute(key,new T.Float32BufferAttribute(data,3))
 geo.setIndex(indices)
 return new T.Mesh(geo,fur(new T.MeshStandardMaterial({vertexColors:true,roughness:.96}),atlas))
}
// A single curved, almond-shaped cornea contains the irises and pupils.
// The upper lid cuts across the iris and casts a narrow shadow on it.
function felineEye(){
 const geo=new T.PlaneGeometry(2,2,64,32),p=geo.attributes.position,colors=[]
 const black=new T.Color(0x140d08),gold=new T.Color(0xffc448),c=new T.Color()
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),v=p.getY(i),y=v*(1-x*x*.93)*(v>0?.27:.45)
  const r=Math.hypot(x,y),angle=Math.atan2(y,x)
  p.setXYZ(i,x*.017,y*.017,-.009+.008*r*r)
  const grain=.15*Math.cos(angle*34+r*17)+.18*Math.cos(angle*57-r*8)
  const limbus=1-smooth(r,.46,.58)
  const light=(1-smooth(v,.06,.96)*.87)*(1-smooth(Math.abs(v),.83,1))
  c.copy(black).lerp(gold,limbus*light*(.89+grain))
  c.lerp(black,1-smooth(Math.hypot(x*1.18,y-.08),.225,.25))
  colors.push(c.r,c.g,c.b)
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
 return new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.36}))
}
// Rounded triangular pinna with a rolled rim around a recessed ear canal.
function ear(d,atlas){
 const geo=new T.SphereGeometry(1,64,42)
 const p=geo.attributes.position
 for(let i=0;i<p.count;i++){
  const u=p.getX(i),v=p.getY(i),f=-p.getZ(i)
  const x=75+u*(28-7*v)+13*v,y=167+42*v
  const z=22*f+(f>0?12*bell(f-.49,.24)-17*f**3:0)+6
  p.setXYZ(i,d*x*.001,y*.001,-z*.001)
  geo.attributes.uv.setXY(i,(944-d*Math.min(309,216+76*u+28*v))/1254,1-(701-71*v)/1254)
 }
 geo.computeVertexNormals()
 return new T.Mesh(geo,new T.MeshStandardMaterial({map:atlas,roughness:.93,side:T.DoubleSide}))
}
export function kilrathi(head,atlas){
 const coat=group(head),face=pelt(atlas)
 head.add(face)
 const eyes=[],ears=group(head)
 const whisker=new T.MeshStandardMaterial({color:0xe5d7c7})
 function oval(parent,c,x,y,z,w,h,d){
  const m=new T.Mesh(new T.SphereGeometry(1,24,16),c.isMaterial?c:new T.MeshStandardMaterial({color:c}))
  m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m
 }
 for(const d of [-1,1]){
  ears.add(ear(d,atlas))
  const eye=group(head,d*.038,.111,-.09);eyes.push(eye)
  eye.rotation.z=d*.245;eye.rotation.y=-d*.39
  eye.add(felineEye())
  oval(eye,0xffffef,.002,.002,-.009,.00135,.00093,.0006)
  for(let i=0;i<9;i++){
   const path=new T.CatmullRomCurve3([new T.Vector3(d*(.023+.006*Math.sin(i*12)),.027+i*.0021,-.12),
    new T.Vector3(d*.052,.022+i*.0035,-.137),new T.Vector3(d*(.083+.012*Math.sin(i*23)),.001+i*.0057,-.105)])
   coat.add(new T.Mesh(new T.TubeGeometry(path,12,.00023,3),whisker))
  }
 }
 const nose=oval(coat,new T.MeshStandardMaterial({map:atlas,roughness:.78}),0,.054,-.14,.026,.016,.011)
 const attr=nose.geometry.attributes.position
 for(let i=0;i<attr.count;i++){
  const x=attr.getX(i)*(.85+.5*attr.getY(i))
  attr.setX(i,x)
  nose.geometry.attributes.uv.setXY(i,(953-78*x)/1254,1-(1027-45*attr.getY(i))/1254)
 }
 nose.geometry.computeVertexNormals()
 for(const d of [-1,1])oval(coat,0x100b08,d*.013,.054,-.149,.005,.0026,.002).rotation.z=d*.42
 batch(coat)
 return {head,hair:ears,blink(t,mouth){
  face.morphTargetInfluences[0]=mouth?.jaw??0
  for(const eye of eyes)eye.scale.y=.1+.9*Math.min(1,Math.abs((t+1.6)%4.4-2)/.085)
 }}
}
