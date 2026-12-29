import * as T from 'three'
import {coiffure} from './crew-materials.js'
import {styleLocks} from './hair-locks.js'
import {tresses,grown} from './tresses.js'

// Distance from eye line to the roots in the reference image (pixels),
// crown and temple volume (mm), comb direction and base hair colour.
// A gathered style is tied at the nape, clear of the ears and radio gear.
const styles={
 Edmond:[207,14,10,-.36,0xad763e,'bob'],
 Angel:[216,14,11,.23,0x482014,'tied'],
 Sparks:[209,12,10,-.35,0x822d18,'bob'],
 Tolwyn:[197,15,16,.56,0xaaa49c,'wave'],
 Spirit:[231,14,8,.23,0x1e1514,'tied'],
 Stingray:[211,12,10,.6,0x662f14,'wave'],
 Jazz:[206,12,8,-.68,0x231815,'wave'],
 Shadow:[215,18,12,.32,0x4e2c22,'bob'],
 Doomsday:[187,9,7,.13,0x201818,'crop'],
 Downtown:[217,9,7,0,0x1c1514,'coil'],
 Maverick:[181,14,9,.47,0x251810,'wave'],
 Park:[208,13,9,.56,0x231a16,'wave'],
 Costa:[219,15,11,-.37,0x34211c,'bob'],
 Iqbal:[191,10,7,0,0x241d1c,'coil'],
 Shaw:[196,13,9,.65,0x655b55,'wave']
}
const {sin,cos,PI}=Math
const smooth=T.MathUtils.smoothstep
const center=104
// Project the actual fitted skull radially onto a disk centred at the
// crown, so every strand can follow the head without raycasting at runtime.
function scalp(geo){
 const p=geo.attributes.position,tri=geo.index.array
 const size=256,grid=new Float32Array(size*size),samples=[]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)*1000,y=p.getY(i)*1000-center,z=p.getZ(i)*1000
  const r=Math.hypot(x,z),d=Math.hypot(r,y),s=49*Math.atan2(r,y)/(r||1)
  samples.push([128+x*s,128+z*s,d])
 }
 for(let i=0;i<tri.length;i+=3){
  const [x,y,a]=samples[tri[i]],[u,v,b]=samples[tri[i+1]],[s,t,c]=samples[tri[i+2]]
  const det=(u-x)*(t-y)-(v-y)*(s-x)
  if(Math.abs(det)<.00001||Math.abs(det)>500)continue
  const left=Math.max(0,Math.ceil(Math.min(x,u,s))),right=Math.min(255,Math.max(x,u,s))
  const low=Math.max(0,Math.ceil(Math.min(y,v,t))),high=Math.min(255,Math.max(y,v,t))
  for(let j=low;j<=high;j++)for(let k=left;k<=right;k++){
   const l=((k-x)*(t-y)-(j-y)*(s-x))/det
   const m=((j-y)*(u-x)-(k-x)*(v-y))/det
   if(l<0||m<0||l+m>1)continue
   const h=j*size+k
   grid[h]=Math.max(grid[h],a+(b-a)*l+(c-a)*m)
  }
 }
 return (a,phi)=>{
  const x=128+49*phi*sin(a),y=128-49*phi*cos(a)
  const i=Math.floor(x)+size*Math.floor(y),u=x%1,v=y%1
  const mix=(l,r)=>(grid[l]||88)*(1-u)+(grid[r]||88)*u
  return mix(i,i+1)*(1-v)+mix(i+size,i+size+1)*v
 }
}

export function groom(name,geo,photo,atlas){
 const [rise,volume,temple,sweep,tint,cut]=styles[name]
 const tied=cut==='tied',coil=cut==='coil',radius=scalp(geo)
 const {cx,eye,eyeHeight,mm}=photo
 const full=grown(name)
 const vertices=[],uv=[],indices=[],weights=[]
 const cols=160,rows=42
 // Vary where the roots begin around the temples, under the ear and
 // along the back of the skull. Angles are measured from the front.
 function root(a){
  const b=Math.abs(a),peak=eyeHeight+Math.min(rise,eye%627-44)*mm
  let h=peak-8*smooth(b,.18,.59)-29*smooth(b,.47,.98)
  h+=2.6*sin(a*5+sweep)+1.4*cos(a*8)+.6*sin(a*33)
  const trim=tied?101:coil?90:name==='Tolwyn'?81:85
  h=T.MathUtils.lerp(h,trim,smooth(b,.85,1.14))
  h+=(110-trim)*smooth(b,1.24,1.52)
  h=T.MathUtils.lerp(h,tied?48:42,smooth(b,1.64,2.38))
  let phi=PI/2
  for(let i=0;i<4;i++)phi=Math.acos(T.MathUtils.clamp((h-center)/radius(a,phi),-.96,.96))
  return phi
 }
 // Signed distance to the hairline, in mm. Feather the transition into
 // skin below each temple, even where the side is absent in the photo.
 const p=geo.attributes.position,roots=new Float32Array(p.count*4)
 const base=new T.Color(tint)
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),y=p.getY(i)-center*.001
  const a=Math.atan2(x,-z),phi=Math.atan2(Math.hypot(x,z),y)
  const depth=90*(root(a)-phi)
  roots.set([base.r,base.g,base.b,depth],4*i)
 }
 geo.setAttribute('roots',new T.BufferAttribute(roots,4))
 function point(a,t,extra=0){
  const b=Math.abs(a),phi=root(a)*(1-t)
  const r=radius(a,phi)
  const crown=smooth(t,.06,.65),hairline=smooth(t,0,.29)
  // Strands bring their own volume, so the base under them stays low.
  const height=full?1.6:T.MathUtils.lerp(temple,volume,crown)
  const wave=full?0:coil?1.8*sin(79*a+23*t)*cos(90*t):
   1.65*sin(17*a+9*t)+1.2*sin(29*a-19*t)+.62*cos(51*a+25*t)
  const quiff=cut==='wave'&&!full?5.7*smooth(t,.12,.32)*(1-smooth(t,.35,.8))*(1-smooth(Math.abs(a-sweep*.5),0,1.3)):0
  const lift=hairline*(height+wave*(1-crown)+quiff)-.48+extra
  const d=r+lift,radial=sin(phi)*d
  const x=radial*sin(a)+(full?0:sweep*8*crown),y=center+d*cos(phi),z=-radial*cos(a)
  // Sample the original hairline and temples before the crown leaves
  // the source frame. Fade into combed fibres over the unobserved back.
  const U=cx-x/mm*(1-.062*smooth(b,.66,1.19)),V=eye-(y-eyeHeight)/mm
  const margin=eye%627-(y-eyeHeight)/mm
  const front=(1-smooth(b,.83,1.36))*(1-smooth(Math.abs(x)/mm,199,232))
  return [x,y,z,U,V,front*smooth(margin,0,17)]
 }
 for(let i=0;i<=cols;i++){
  const a=PI*(2*i/cols-1)
  for(let j=0;j<=rows;j++){
   const t=j/rows,[x,y,z,u,v,w]=point(a,t)
   vertices.push(x*.001,y*.001,z*.001)
   uv.push(u/1254,1-v/1254)
   weights.push(full?0:w,a,t)
   const k=vertices.length/3-1,q=k-rows-1
   if(i&&j)indices.push(q-1,q,k,k,k-1,q-1)
  }
 }
 const shell=new T.BufferGeometry()
 shell.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 shell.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 shell.setAttribute('groom',new T.Float32BufferAttribute(weights,3))
 shell.setIndex(indices);shell.computeVertexNormals()
 const material=coiffure(new T.MeshStandardMaterial({map:atlas,roughness:.7,side:T.DoubleSide}),
  full?new T.Color(tint).multiplyScalar(.55):tint,sweep,coil,name==='Shaw')
 const hair=new T.Mesh(shell,material)
 hair.name='hair'
 let seed=name.charCodeAt(0)*7159
 if(full){
  tresses(hair,name,base,()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),{radius,root})
  return hair
 }
 // Taper individual locks over the contour, with a second layer of
 // shorter flyaways. Their roots are below the surface of the scalp.
 const v=[],colors=[],idx=[]
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 if(cut==='bob'||name==='Tolwyn')
  styleLocks(hair,name,base,random,{v,colors,idx})
 for(let i=0;i<1740;i++){
  const templeLock=i>=1270
  const a=templeLock?(i%2?1:-1)*(.73+random()*.66):(random()-.5)*(i<870?2.7:2*PI)
  const side=smooth(Math.abs(a),.68,1.23)
  const start=i<780?(random()-.44)*.123:random()*(templeLock?.48:.72)
  const loose=i%11===0
  const length=(.18+.26*random())*(coil?.37:1)*(loose?.76:1)
  const bend=(1-side)*(sweep+.4*sin(a*3)+random()*.24-.12)+side*Math.sign(a)*.95
  const height=(loose?2.5:.6)+random()*(loose?3.5:1.55)
  const width=templeLock?.08+random()*.21:.054+random()*.105
  const col=base.clone().multiplyScalar(.39+random()**2*1.82)
  if(name==='Shaw'&&random()<.36)col.lerp(new T.Color(0xe4dfd9),.61)
  const steps=7
  const phi=root(a)*(1-start)
  for(let k=0;k<=steps;k++){
   // Sweep the temples back over the ear. Keeping a constant latitude
   // avoids dragging these strands down along the outline of a sideburn.
   const f=k/steps
   const turn=templeLock?Math.sign(a)*2.1:bend
   const theta=a+turn*f*length+.024*sin(i*31+f*6)
   const t=templeLock?Math.max(0,1-(phi-.11*f+.035*sin(f*6+31*i))/root(theta)):start+length*f
   const lift=height*sin(f*PI)+.9-2.2*(1-f)**6
   const [x,y,z]=point(theta,t,lift)
   const n=v.length/3
   for(const sign of [-1,1]){
    const w=sign*width*(1-f*f)
    v.push((x+w*cos(theta))*.001,(y-w*turn)*.001,(z+w*sin(theta))*.001)
    colors.push(col.r,col.g,col.b,smooth(f,0,.4)*(.25+.75*smooth(t,0,.12)))
   }
   if(k)idx.push(n-2,n-1,n,n,n-1,n+1)
  }
 }
 const strands=new T.BufferGeometry()
 strands.setAttribute('position',new T.Float32BufferAttribute(v,3))
 strands.setAttribute('color',new T.Float32BufferAttribute(colors,4))
 strands.setIndex(idx);strands.computeVertexNormals()
 const fiber=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72,
  transparent:true,opacity:.68,depthWrite:false})
 fiber.forceSinglePass=true
 hair.add(new T.Mesh(strands,fiber))
 if(tied){
  // Wind the gathered hair toward the centre of the knot behind the head.
  const knot=new T.SphereGeometry(1,112,68)
  const p=knot.attributes.position,tones=[]
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(y,x)+z*1.7
   const r=1+(.062*sin(a*8)+.027*sin(a*15))*(1-z*z)-.22*Math.max(z,0)**15
   p.setXYZ(i,x*r*.045,y*r*.037,z*r*.036)
   const tone=.81+.18*sin(a*8)+.13*cos(a*15)+.25*random()
   tones.push(tone,tone,tone)
  }
  knot.computeVertexNormals()
  knot.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  const bun=new T.Mesh(knot,new T.MeshStandardMaterial({color:tint,vertexColors:true,roughness:.68}))
  bun.position.set(0,.067,.098)
  hair.add(bun)
 }
 return hair
}
