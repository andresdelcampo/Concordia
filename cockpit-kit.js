import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// Everything is modelled in the pixel grid of the 320 x 200 layouts: one unit is
// one layout pixel on the dashboard plane, z grows toward the pilot and the eye
// sits `reach` units in front of that plane. A part placed on a nearer or farther
// layer is scaled along its sight lines, so it still covers its own pixels.
export const reach=100/Math.tan(65*Math.PI/360)

let seed=77
const rand=()=>((seed=seed*16807%2147483647)/2147483647)
function canvas(w,h,draw,color=true){
 const el=document.createElement('canvas');el.width=w;el.height=h
 draw(el.getContext('2d',{willReadFrequently:!color}))
 const map=new T.CanvasTexture(el)
 if(color)map.colorSpace=T.SRGBColorSpace
 map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8
 return map
}
// Hard-wearing cockpit paint: orange-peel grain, soft handling stains, scratches.
let finishes
function surfaces(){
 if(finishes)return finishes
 const N=1024
 const noise=(p,amount)=>{
  const d=p.getImageData(0,0,N,N)
  for(let i=0;i<d.data.length;i+=4){
   const n=(rand()-.5)*amount
   for(let j=0;j<3;j++)d.data[i+j]+=n
  }
  p.putImageData(d,0,0)
 }
 const blotches=(p,n,dark,light)=>{
  for(let i=0;i<n;i++){
   const r=18+rand()*120,x=r+rand()*(N-2*r),y=r+rand()*(N-2*r)
   const g=p.createRadialGradient(x,y,0,x,y,r),c=rand()>.5?dark:light
   g.addColorStop(0,c);g.addColorStop(1,c.replace(/[\d.]+\)$/,'0)'))
   p.fillStyle=g;p.fillRect(x-r,y-r,2*r,2*r)
  }
 }
 const scratches=(p,n,ink)=>{
  for(let i=0;i<n;i++){
   const x=rand()*N,y=rand()*N,a=rand()*Math.PI,l=rand()**3*90+6
   p.strokeStyle=ink.replace('A',(.1+rand()*.4).toFixed(2));p.lineWidth=.5+rand()*.7
   p.beginPath();p.moveTo(x,y);p.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);p.stroke()
  }
 }
 const map=canvas(N,N,p=>{
  p.fillStyle='#dcdcdc';p.fillRect(0,0,N,N)
  blotches(p,190,'rgba(60,48,38,.13)','rgba(255,250,240,.14)')
  scratches(p,260,'rgba(255,246,228,A)');scratches(p,160,'rgba(30,22,18,A)')
  noise(p,17)
 })
 const rough=canvas(N,N,p=>{
  p.fillStyle='#c2c2c2';p.fillRect(0,0,N,N)
  blotches(p,240,'rgba(70,70,70,.3)','rgba(255,255,255,.28)')
  scratches(p,420,'rgba(80,80,80,A)');noise(p,44)
 },false)
 const bump=canvas(N,N,p=>{
  p.fillStyle='#808080';p.fillRect(0,0,N,N)
  noise(p,120)
  p.globalAlpha=.6;p.filter='blur(1.3px)';p.drawImage(p.canvas,0,0);p.filter='none';p.globalAlpha=1
  scratches(p,260,'rgba(0,0,0,A)')
 },false)
 const weave=canvas(256,256,p=>{
  for(let y=0;y<256;y+=4)for(let x=0;x<256;x+=4){
   const k=((x+y)/4%4<2?150:95)+rand()*40
   p.fillStyle='rgb('+k+','+k+','+k+')';p.fillRect(x,y,4,4)
  }
 },false)
 return finishes={map,rough,bump,weave}
}
// Sky light fades out toward the footwell; the sun and lamps are unaffected.
function shelter(material){
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 cabinPoint;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\ncabinPoint=position;')
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 cabinPoint;')
   .replace('#include <aomap_fragment>',`
    float open=mix(.16,1.,smoothstep(-170.,-40.,cabinPoint.y))*mix(.35,1.,smoothstep(-120.,0.,cabinPoint.z));
    reflectedLight.indirectDiffuse*=open;reflectedLight.indirectSpecular*=open;`)
 }
 material.customProgramCacheKey=()=>'cabin'
 return material
}
// Reflections of the sky only. Nearby bulbs would show as hard dots.
let cover
function glazing(){
 if(cover)return cover
 cover=new T.MeshStandardMaterial({color:0,roughness:.16,metalness:0,blending:T.AdditiveBlending,transparent:true,depthWrite:false})
 cover.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>','reflectedLight.directSpecular*=0.;reflectedLight.indirectSpecular*=.7;')
 }
 return cover
}
export function materials(){
 const {map,rough,bump,weave}=surfaces()
 const standard=o=>shelter(new T.MeshStandardMaterial({vertexColors:true,...o}))
 return {
  paint:standard({map,roughnessMap:rough,bumpMap:bump,bumpScale:.4,roughness:.74,metalness:.22}),
  metal:standard({map,roughnessMap:rough,bumpMap:bump,bumpScale:.4,roughness:.46,metalness:.9}),
  rubber:standard({roughnessMap:rough,bumpMap:bump,bumpScale:.9,roughness:.95,metalness:0}),
  plastic:standard({roughnessMap:rough,roughness:.42,metalness:.05}),
  cloth:standard({map,bumpMap:weave,bumpScale:1.4,roughness:.97,metalness:0}),
  leather:standard({map,roughnessMap:rough,bumpMap:bump,bumpScale:1.8,roughness:.66,metalness:0}),
  lamp:new T.MeshBasicMaterial({vertexColors:true})
 }
}

// Naive surface nets. One smooth skin around a signed distance field, for the
// gloved hand, the sleeve and the folds of the flight suit.
export function organic(field,min,max,step,tint){
 const size=[0,1,2].map(i=>Math.ceil((max[i]-min[i])/step)+1),[nx,ny,nz]=size
 const value=new Float32Array(nx*ny*nz),id=new Int32Array(nx*ny*nz).fill(-1)
 const at=(x,y,z)=>x+nx*(y+ny*z)
 // Blocks whose centre is far from the surface need no closer look.
 const B=4,clear=9*step
 for(let c=0;c<nz;c+=B)for(let b=0;b<ny;b+=B)for(let a=0;a<nx;a+=B){
  const mid=field(min[0]+(a+1.5)*step,min[1]+(b+1.5)*step,min[2]+(c+1.5)*step),far=Math.abs(mid)>clear
  for(let z=c;z<Math.min(c+B,nz);z++)for(let y=b;y<Math.min(b+B,ny);y++)for(let x=a;x<Math.min(a+B,nx);x++)
   value[at(x,y,z)]=far?mid:field(min[0]+x*step,min[1]+y*step,min[2]+z*step)
 }
 const pos=[],faces=[]
 for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
  let n=0,px=0,py=0,pz=0
  const corner=k=>value[at(x+(k&1),y+(k>>1&1),z+(k>>2))]
  for(let k=0;k<8;k++)for(const b of [1,2,4]){
   if(k&b)continue
   const u=corner(k),v=corner(k|b)
   if(u<0===v<0)continue
   const t=u/(u-v)
   px+=(k&1)+(b===1?t:0);py+=(k>>1&1)+(b===2?t:0);pz+=(k>>2)+(b===4?t:0);n++
  }
  if(!n)continue
  id[at(x,y,z)]=pos.length/3
  pos.push(min[0]+(x+px/n)*step,min[1]+(y+py/n)*step,min[2]+(z+pz/n)*step)
 }
 for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
  const here=value[at(x,y,z)]<0
  for(let axis=0;axis<3;axis++){
   const next=value[at(x+(axis===0),y+(axis===1),z+(axis===2))]<0
   if(here===next)continue
   const u=(axis+1)%3,v=(axis+2)%3,q=[[0,0],[1,0],[1,1],[0,1]].map(([i,j])=>{
    const p=[x,y,z];p[u]-=i;p[v]-=j;return id[at(...p)]
   })
   if(q.some(n=>n<0))continue
   if(here)faces.push(q[0],q[1],q[2],q[0],q[2],q[3])
   else faces.push(q[0],q[2],q[1],q[0],q[3],q[2])
  }
 }
 const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3)).setIndex(faces)
 geo.computeVertexNormals()
 if(tint){
  const color=[],c=new T.Color()
  for(let i=0;i<pos.length;i+=3){c.set(tint(pos[i],pos[i+1],pos[i+2]));color.push(c.r,c.g,c.b)}
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
 }
 return geo
}
export const union=(a,b,k)=>{const h=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-h*h*k/4}
export function capsule(x,y,z,[ax,ay,az,ar],[bx,by,bz,br]){
 const u=bx-ax,v=by-ay,w=bz-az,t=Math.max(0,Math.min(1,((x-ax)*u+(y-ay)*v+(z-az)*w)/(u*u+v*v+w*w)))
 return Math.hypot(x-ax-u*t,y-ay-v*t,z-az-w*t)-ar-(br-ar)*t
}

export function workshop(axis){
 const mats=materials(),bins=new Map()
 const tone=new T.Color(),base=new T.Matrix4()
 let frame=null,shift=null
 // Bake position, box-projected texture coordinates and tint, then merge.
 function put(geo,material,tint=0xffffff,matrix=base){
  let g=geo.index?geo.toNonIndexed():geo
  g.applyMatrix4(matrix)
  if(shift)g.translate(...shift,0)
  if(frame)g.applyMatrix4(frame)
  const p=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(p.count*2)
  const had=g.attributes.color,color=new Float32Array(p.count*3),grain=rand()
  tone.set(tint)
  for(let i=0;i<p.count;i++){
   const f=i-i%3,x=Math.abs(n.getX(f)),y=Math.abs(n.getY(f)),z=Math.abs(n.getZ(f))
   uv[i*2]=(x>y&&x>z?p.getZ(i):p.getX(i))/128+grain
   uv[i*2+1]=(y>x&&y>z?p.getZ(i):p.getY(i))/128+grain*.7
   color[i*3]=tone.r*(had?had.getX(i):1);color[i*3+1]=tone.g*(had?had.getY(i):1);color[i*3+2]=tone.b*(had?had.getZ(i):1)
  }
  for(const key of Object.keys(g.attributes))if(key!=='position'&&key!=='normal')g.deleteAttribute(key)
  g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('color',new T.BufferAttribute(color,3))
  g.clearGroups()
  if(!bins.has(material))bins.set(material,[])
  bins.get(material).push(g)
 }
 const scale=z=>frame?1:(reach-z)/reach
 // Layout pixel and depth to a point. Inside a wall frame, plain x and height.
 const spot=(x,y,z=0)=>frame?new T.Vector3(x,y,z):new T.Vector3((x-160)*scale(z),(axis-y)*scale(z),z)
 const layer=z=>new T.Matrix4().makeScale(scale(z),scale(z),1).setPosition(0,0,z)
 const flat=([x,y])=>frame?[x,y]:[x-160,axis-y]
 function round(path,x0,y0,x1,y1,r){
  const [a,b]=flat([x0,y0]),[c,d]=flat([x1,y1])
  const l=Math.min(a,c),w=Math.abs(a-c),t=Math.min(b,d),h=Math.abs(b-d)
  r=Math.min(r,w/2,h/2)
  path.moveTo(l+r,t);path.lineTo(l+w-r,t);path.quadraticCurveTo(l+w,t,l+w,t+r)
  path.lineTo(l+w,t+h-r);path.quadraticCurveTo(l+w,t+h,l+w-r,t+h)
  path.lineTo(l+r,t+h);path.quadraticCurveTo(l,t+h,l,t+h-r)
  path.lineTo(l,t+r);path.quadraticCurveTo(l,t,l+r,t)
  return path
 }
 function trace(path,shape){
  if(shape.r!=null&&shape.x!=null){const [x,y]=flat([shape.x,shape.y]);path.absarc(x,y,shape.r,0,Math.PI*2);return path}
  if(shape.box)return round(path,...shape.box,shape.r??1.5)
  path.setFromPoints(shape.map(p=>new T.Vector2(...flat(p))));return path
 }
 // A machined plate with a real bevel and real cut-outs. Its face lies at z.
 function plate(z,outline,{holes=[],depth=5,bevel=.8,material=mats.paint,tint=0xffffff}={}){
  const shape=trace(new T.Shape(),outline)
  for(const h of holes)shape.holes.push(trace(new T.Path(),h))
  const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelOffset:-bevel,bevelSegments:2,curveSegments:20})
  geo.translate(0,0,-depth-bevel)
  put(geo,material,tint,layer(z))
 }
 const block=(x0,y0,x1,y1,z,depth,tint,material=mats.paint,r=.8)=>plate(z,{box:[x0,y0,x1,y1],r},{depth,bevel:Math.min(.7,Math.abs(x1-x0)*.2,Math.abs(y1-y0)*.2),tint,material})
 // Turned parts. The profile is a list of radius, height pairs.
 function turned(x,y,z,profile,tint,material=mats.metal,n=32){
  const geo=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),n)
  geo.rotateX(Math.PI/2)
  put(geo,material,tint,layer(z).multiply(new T.Matrix4().setPosition(...flat([x,y]),0)))
 }
 function screw(x,y,z,r=1){
  turned(x,y,z,[[r*1.35,.02],[r*1.3,.16],[r,.18],[r*.95,.6],[r*.7,.75],[0,.75]],0x77726b,mats.metal,14)
  const slot=new T.BoxGeometry(r*1.5,r*.3,.1);slot.rotateZ(rand()*3)
  put(slot,mats.rubber,0x0b0b0b,layer(z).multiply(new T.Matrix4().setPosition(...flat([x,y]),.75)))
 }
 const screws=(z,x0,y0,x1,y1,r)=>{for(const x of [x0,x1])for(const y of [y0,y1])screw(x,y,z,r)}
 function knob(x,y,z,r=2.2){
  turned(x,y,z,[[r*1.5,0],[r*1.45,.5],[r,.6]],0x35322e)
  const teeth=18,shape=new T.Shape()
  for(let i=0;i<teeth*2;i++){const a=i*Math.PI/teeth,q=r*(i%2?1:.9);shape[i?'lineTo':'moveTo'](Math.cos(a)*q,Math.sin(a)*q)}
  const geo=new T.ExtrudeGeometry(shape,{depth:3,bevelSize:.3,bevelThickness:.3,bevelSegments:1})
  const m=layer(z).multiply(new T.Matrix4().setPosition(...flat([x,y]),.6))
  put(geo,mats.plastic,0x171615,m)
  const tick=new T.BoxGeometry(.4,r*.9,.2);tick.translate(0,r*.5,3.4);tick.rotateZ(rand()*4-2)
  put(tick,mats.plastic,0xd8cfb8,m)
 }
 function toggle(x,y,z,up=true){
  turned(x,y,z,[[1.9,0],[1.9,.5],[1.3,.6],[1.2,1.4],[0,1.4]],0x85817a,mats.metal,18)
  const geo=new T.CylinderGeometry(.75,.42,5,12);geo.translate(0,2.4,0);geo.rotateX(Math.PI/2+(up?-.5:.5))
  put(geo,mats.metal,0xbab4aa,layer(z).multiply(new T.Matrix4().setPosition(...flat([x,y]),1)))
 }
 // A rounded spar from a to b. `face` is the direction its broad side looks.
 function spar(a,b,w,t,tint,face=[0,0,1],material=mats.paint,r=1.6){
  const A=new T.Vector3(...a),B=new T.Vector3(...b),z=B.clone().sub(A),l=z.length()
  z.normalize()
  const x=new T.Vector3().crossVectors(z,new T.Vector3(...face)).normalize(),y=new T.Vector3().crossVectors(z,x)
  const m=new T.Matrix4().makeBasis(x,y,z).setPosition(A.add(B).multiplyScalar(.5))
  put(new RoundedBoxGeometry(w,t,l,3,Math.min(r,w*.45,t*.45)),material,tint,m)
  return m
 }
 function pipe(points,r,tint,material=mats.rubber){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  put(new T.TubeGeometry(curve,points.length*10,r,10),material,tint)
 }
 // A moulded frame swept along a curve. Its broad side always looks at the pilot.
 // Points are [x,y,z] or [x,y,z,width]; the lip and groove follow the old artwork.
 function sweep(points,w,t,{tint,lip,groove=0x0e0c0c,rivets=0,material=mats.paint,loop=false}={}){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p[0],p[1],p[2])),loop,'centripetal')
  const widths=points.map(p=>p[3]??w),n=points.length*12
  const section=[[-.5,0],[-.5,.55],[-.4,.86],[-.33,.86],[-.31,.7],[-.27,.7],[-.25,1],[.22,1],[.24,.74],[.28,.74],[.3,.9],[.43,.9],[.5,.6],[.5,0]]
  const tints=[tint,lip,lip,groove,groove,groove,tint,groove,groove,groove,lip,lip,tint,tint]
  const rings=[],up=new T.Vector3(0,0,reach)
  for(let i=0;i<=n;i++){
   const u=i/n,p=curve.getPoint(u),along=curve.getTangent(u)
   const y=up.clone().sub(p);y.addScaledVector(along,-y.dot(along)).normalize()
   const x=new T.Vector3().crossVectors(y,along),f=u*(points.length-1),k=Math.min(points.length-2,Math.floor(f))
   const width=widths[k]+(widths[k+1]-widths[k])*(f-k)
   rings.push({p,x,y,width,at:(a,b)=>p.clone().addScaledVector(x,a*width).addScaledVector(y,b*t)})
  }
  for(let j=0;j<section.length;j++){
   const [a,b]=section[j],[c,d]=section[(j+1)%section.length],pos=[],index=[]
   for(const r of rings)for(const v of [r.at(a,b),r.at(c,d)])pos.push(v.x,v.y,v.z)
   for(let i=0;i<n;i++){const q=i*2;index.push(q,q+2,q+1,q+1,q+2,q+3)}
   const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3)).setIndex(index)
   geo.computeVertexNormals()
   put(geo,material,tints[j])
  }
  if(rivets)for(let s=rivets/2,l=curve.getLength();s<l;s+=rivets){
   const r=rings[Math.round(curve.getUtoTmapping(0,s)*n)],m=new T.Matrix4().makeBasis(r.x,r.y,new T.Vector3().crossVectors(r.x,r.y)).setPosition(r.at(-.02,1))
   put(new T.CylinderGeometry(1.1,1.25,.7,14),mats.metal,0x8b8780,m)
   put(new T.BoxGeometry(1.5,.12,.3).translate(0,.36,0),mats.rubber,0x0b0b0b,m)
  }
 }
 // A flat skin facing the pilot, from corner points in any order around its edge.
 const eye=new T.Vector3(0,0,reach)
 function sheet(points,tint,material=mats.paint){
  const p=points.map(q=>new T.Vector3(...q)),pos=[]
  for(let i=1;i<p.length-1;i++){
   const n=new T.Vector3().crossVectors(p[i].clone().sub(p[0]),p[i+1].clone().sub(p[0]))
   const tri=n.dot(eye.clone().sub(p[0]))>0?[p[0],p[i],p[i+1]]:[p[0],p[i+1],p[i]]
   for(const v of tri)pos.push(v.x,v.y,v.z)
  }
  const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.computeVertexNormals();put(geo,material,tint)
 }
 // Work in the plane of a wall: x along `right`, y along `up`, z into the cabin.
 function within(origin,right,up,work){
  const x=new T.Vector3(...right).normalize(),z=new T.Vector3().crossVectors(x,new T.Vector3(...up)).normalize()
  frame=new T.Matrix4().makeBasis(x,new T.Vector3().crossVectors(z,x),z).setPosition(...origin)
  work(frame);frame=null
 }
 // A lit picture: part of a canvas, given as left, top, width, height in pixels.
 const lit=[]
 function screen(x0,y0,x1,y1,z,texture,region,gain=1.08){
  const a=spot(x0,y0,z),b=spot(x1,y1,z),{width,height}=texture.image
  const geo=new T.PlaneGeometry(Math.abs(b.x-a.x),Math.abs(b.y-a.y))
  geo.translate((a.x+b.x)/2,(a.y+b.y)/2,z)
  if(region){
   const [x,y,w,h]=region,uv=geo.attributes.uv
   for(let i=0;i<4;i++)uv.setXY(i,(x+uv.getX(i)*w)/width,1-(y+(1-uv.getY(i))*h)/height)
  }
  if(frame)geo.applyMatrix4(frame)
  const face=new T.Mesh(geo,new T.MeshBasicMaterial({map:texture,color:new T.Color(gain,gain,gain)}))
  // Only the reflections of the cover glass are added over the picture.
  const cover=new T.Mesh(geo.clone(),glazing())
  cover.position.z=frame?0:.5;cover.receiveShadow=true
  lit.push(face,cover)
  return face
 }
 function finish(parent){
  for(const [material,list] of bins){
   const mesh=new T.Mesh(mergeGeometries(list),material)
   mesh.castShadow=mesh.receiveShadow=material!==mats.lamp
   parent.add(mesh)
  }
  bins.clear()
  for(const m of lit.splice(0))parent.add(m)
 }
 const raise=(y,x=0)=>{shift=x||y?[x,y]:null}
 return {axis,mats,put,sweep,raise,spot,plate,block,turned,screw,screws,knob,toggle,spar,pipe,sheet,within,screen,finish,canvas,rand,RoundedBoxGeometry}
}
