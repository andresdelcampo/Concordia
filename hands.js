import * as T from 'three'

// One continuous hand, sculpted from a distance field so the fingers grow out
// of the palm with real webbing, then skinned to sixteen bones. Millimetres,
// wrist at the origin, fingers toward -Y, palm toward +Z. This is the right
// hand; the left one is its mirror image.
const digits=[
 {at:[-24,-85,1],turn:-.07,bones:[41,24,20],r:[9.5,8.5,7.6,6.2]},
 {at:[-5,-90,-2],turn:-.012,bones:[45,28,21],r:[9.7,8.7,7.8,6.4]},
 {at:[13.5,-86,-1],turn:.05,bones:[41,26,21],r:[9.2,8.2,7.4,6]},
 {at:[29.5,-77,3],turn:.13,bones:[32,19,18],r:[8.1,7.1,6.4,5.2]},
 {at:[-20,-22,9],turn:-.62,bones:[39,31,25],r:[13,10.6,10,7.4]}
]
const chains=digits.map(({at:[x,y,z],turn,bones})=>{
 const points=[[x,y,z]]
 for(const l of bones){
  const p=points.at(-1)
  points.push([p[0]+Math.sin(turn)*l,p[1]-Math.cos(turn)*l,p[2]])
 }
 return points
})
const mixed=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25}
function cone(x,y,z,a,b,ra,rb){
 const px=x-a[0],py=y-a[1],pz=z-a[2],bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2]
 const t=Math.max(0,Math.min(1,(px*bx+py*by+pz*bz)/(bx*bx+by*by+bz*bz)))
 return Math.hypot(px-bx*t,py-by*t,pz-bz*t)-ra-(rb-ra)*t
}
function finger(i,x,y,z){
 const p=chains[i],r=digits[i].r
 let d=99
 for(let k=0;k<3;k++)d=Math.min(d,cone(x,y,z,p[k],p[k+1],r[k],r[k+1]))
 // Knuckles stand proud on the back of the hand; the pads fill the palm side.
 for(let k=0;k<2;k++)d=mixed(d,Math.hypot(x-p[k+(i<4)][0],y-p[k+(i<4)][1],z-p[k+(i<4)][2]+1.5)-r[k+(i<4)]*.9,2.2)
 const a=p[2],b=p[3]
 d=mixed(d,Math.hypot(x-a[0]*.3-b[0]*.7,(y-a[1]*.3-b[1]*.7)*.72,z-a[2]-2.2)-r[3]*.93,4)
 return d
}
function field(x,y,z){
 let palm=99
 for(let i=0;i<4;i++){
  const p=chains[i][0]
  palm=mixed(palm,cone(x,y,z,[p[0]*.42,-8,1],[p[0]*.98,p[1]-1,p[2]+2.4],13.5,10.8-i*.3),8)
  palm=mixed(palm,Math.hypot(x-p[0],y-p[1],z-p[2]+2.6)-7.5,6)
 }
 palm=mixed(palm,cone(x,y,z,[-15,-20,9],[-31,-50,9],13.5,10),9)
 palm=mixed(palm,cone(x,y,z,[17,-16,8],[25,-62,7],11,8.6),8)
 for(const s of [-1,1])palm=mixed(palm,cone(x,y,z,[s*10,42,0],[s*9,-8,1],17,15),9)
 // Webbing: neighbouring fingers melt together just past the knuckles.
 const web=1.2+8*T.MathUtils.smoothstep(y+.07*(x-4)**2*.12,-112,-90)
 let d=99
 for(let i=0;i<4;i++)d=mixed(d,finger(i,x,y,z),web)
 return mixed(mixed(palm,d,7),finger(4,x,y,z),11)
}
const bump=(x,w)=>Math.exp(-((x/w)**2))
const sculpts=new Map()
function sculpt(step){
 if(sculpts.has(step))return sculpts.get(step)
 // Surface nets: one vertex per crossed cell, then slide it onto the surface.
 const low=[-92,-194,-26],size=[143,232,64].map(l=>Math.ceil(l/step)+1),[nx,ny,nz]=size
 const values=new Float32Array(nx*ny*nz)
 for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)
  values[i+nx*(j+ny*k)]=field(low[0]+i*step,low[1]+j*step,low[2]+k*step)
 const ids=new Int32Array(values.length).fill(-1),pos=[],index=[]
 const strides=[1,nx,nx*ny]
 for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const at=i+nx*(j+ny*k)
  let inside=0,count=0,x=0,y=0,z=0
  const corner=c=>values[at+(c&1)+(c>>1&1)*nx+(c>>2)*nx*ny]
  for(let c=0;c<8;c++)if(corner(c)<0)inside++
  if(!inside||inside===8)continue
  for(let c=0;c<8;c++)for(const bit of [1,2,4]){
   if(c&bit)continue
   const a=corner(c),b=corner(c|bit)
   if(a<0===b<0)continue
   const t=a/(a-b)
   x+=(c&1)+(bit===1?t:0);y+=(c>>1&1)+(bit===2?t:0);z+=(c>>2)+(bit===4?t:0);count++
  }
  ids[at]=pos.length/3
  pos.push(low[0]+(i+x/count)*step,low[1]+(j+y/count)*step,low[2]+(k+z/count)*step)
 }
 for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
  const at=i+nx*(j+ny*k)
  for(let a=0;a<3;a++){
   const s=values[at]<0
   if(s===values[at+strides[a]]<0)continue
   const u=strides[(a+1)%3],v=strides[(a+2)%3]
   const q=[ids[at-u-v],ids[at-v],ids[at],ids[at-u]]
   if(!s)q.reverse()
   index.push(q[0],q[1],q[2],q[0],q[2],q[3])
  }
 }
 const n=pos.length/3,normal=[],color=[],bones=[],weights=[],e=.7
 const slope=(x,y,z)=>{
  const g=[field(x+e,y,z)-field(x-e,y,z),field(x,y+e,z)-field(x,y-e,z),field(x,y,z+e)-field(x,y,z-e)]
  const l=Math.hypot(...g)||1
  return g.map(c=>c/l)
 }
 for(let i=0;i<n;i++){
  let p=pos.slice(3*i,3*i+3),g
  for(let pass=0;pass<2;pass++){
   g=slope(...p);const d=field(...p)
   p=p.map((c,a)=>c-g[a]*Math.max(-step,Math.min(step,d)))
  }
  g=slope(...p)
  pos.splice(3*i,3,...p);normal.push(...g)
  // Occlusion between the fingers, flushed joints and tips, darker creases.
  const open=Math.min(1,Math.max(0,field(p[0]+g[0]*5,p[1]+g[1]*5,p[2]+g[2]*5)/5))
  let near=0,best=99
  for(let f=0;f<5;f++){const d=finger(f,...p);if(d<best){best=d;near=f}}
  const chain=chains[near],back=Math.max(0,-g[2])
  let flush=0,crease=0
  chain.forEach((q,k)=>{
   const along=p[1]-q[1],reach=Math.hypot(p[0]-q[0],along)
   if(k===3)flush+=.55*bump(reach,11)
   else if(k||near<4){
    flush+=.42*back*bump(reach,9)
    if(k)crease+=(back?.22:.3)*(bump(along,.9)+.7*bump(Math.abs(along)-2.7,.8))*bump(reach,11)
   }
  })
  const palm=Math.max(0,g[2]),shade=(.55+.45*open)*(1-crease)
  color.push(shade*(1+.05*flush+.09*palm),shade*(1-.17*flush+.05*palm),shade*(1-.15*flush+.05*palm))
  // Skin to the nearest chain. Only the web of the thumb and the roots of
  // the fingers share two, so neighbouring fingers never drag each other.
  const ranked=chains.map((_,f)=>[finger(f,...p),f]).sort((a,b)=>a[0]-b[0])
  const second=.5*Math.max(0,1-(ranked[1][0]-ranked[0][0])/7)*(ranked[0][1]===4||ranked[1][1]===4||p[1]>-102)
  const total=new Map()
  for(const [f,share] of [[ranked[0][1],1-second],[ranked[1][1],second]]){
   const chain=chains[f],ahead=chain[0][1]-p[1]
   const options=[[0,f<4?ahead>14?99:cone(...p,[chain[0][0]*.5,-10,0],chain[0],0,0):Math.hypot(p[0]+4,p[1]+34,p[2]-3)*.62]]
   for(let k=0;k<3;k++)options.push([1+f*3+k,k&&f<4&&ahead<-13?99:cone(...p,chain[k],chain[k+1],0,0)])
   const least=Math.min(...options.map(o=>o[1]))
   const pull=options.map(([b,d])=>[b,Math.exp((least-d)/(f<4?1.9:3.6))]),sum=pull.reduce((s,o)=>s+o[1],0)
   for(const [b,w] of pull)total.set(b,(total.get(b)??0)+share*w/sum)
  }
  const top=[...total].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=top.reduce((s,o)=>s+o[1],0)
  for(let k=0;k<4;k++){bones.push(top[k]?.[0]??0);weights.push((top[k]?.[1]??0)/sum)}
 }
 // Curved nail plates, rigid on the last bone.
 const nails=pos.length/3
 digits.forEach(({r,bones:l},f)=>{
  const [a,b]=[chains[f][2],chains[f][3]],turn=digits[f].turn
  // The thumb is rolled toward the fingers, as at rest.
  const roll=f===4?.5:0,span=f===4?8.4:6.9
  const start=pos.length/3,cols=8,rows=7
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const u=i/cols*2-1,v=j/rows
   const taper=Math.sqrt(1-.62*(2*Math.abs(v-.52))**5)
   const angle=u*.88*taper+roll,s=l[2]-8.6+v*(span+5),q=Math.min(1,s/l[2])
   const rad=(r[2]*.96*(1-q)+r[3]*q)*(1.03-.10*Math.max(0,v-.55))+.35-.5*u**4-.4*(v<.1)
   const side=Math.sin(angle)*rad
   const p=[a[0]+Math.sin(turn)*s+side*Math.cos(turn),a[1]-Math.cos(turn)*s+side*Math.sin(turn),a[2]-Math.cos(angle)*rad]
   pos.push(...p)
   normal.push(Math.sin(angle)*Math.cos(turn),Math.sin(angle)*Math.sin(turn),-Math.cos(angle))
   // Pale half moon at the root and a white free edge.
   const tip=v>.86?1.42:v<.2?1.3:1.16
   color.push(tip*1.02,tip*.97,tip*.97)
   bones.push(3+f*3,0,0,0);weights.push(1,0,0,0)
   if(i&&j){const k=start+j*(cols+1)+i,w=cols+1;index.push(k-w-1,k-w,k,k-w-1,k,k-1)}
  }
 })
 const data={pos,normal,color,bones,weights,index,nails}
 sculpts.set(step,data)
 return data
}
function skeleton(d,scale){
 const root=new T.Bone(),list=[root]
 const fingers=digits.map(({at:[x,y,z],turn,bones})=>{
  const chain=[]
  let parent=root
  for(let k=0;k<3;k++){
   const b=new T.Bone()
   if(k)b.position.set(0,-bones[k-1]*scale,0)
   else{b.position.set(x*d*scale,y*scale,z*scale);b.rotation.z=turn*d}
   parent.add(b);parent=b;chain.push(b);list.push(b)
  }
  return chain
 })
 return {root,list,fingers}
}
const geometries=new Map()
function geometry(d,step,scale){
 const key=[d,step,scale].join()
 if(geometries.has(key))return geometries.get(key)
 const data=sculpt(step),geo=new T.BufferGeometry()
 const flip=a=>Float32Array.from(a,(c,i)=>i%3===0?c*d:c)
 geo.setAttribute('position',new T.BufferAttribute(flip(data.pos).map(c=>c*scale),3))
 geo.setAttribute('normal',new T.BufferAttribute(flip(data.normal),3))
 geo.setAttribute('color',new T.Float32BufferAttribute(data.color,3))
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(data.bones,4))
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(data.weights,4))
 const idx=data.index.slice()
 if(d<0)for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]]
 geo.setIndex(idx)
 geometries.set(key,geo)
 return geo
}
// Bend one digit: base joint, then the middle joint, with the last joint
// following it as tendons do. `spread` fans the digit away from the middle.
export function curl(chain,f,d,base,middle,spread=0,end=middle*.58){
 chain[0].rotation.set(-base,0,(digits[f].turn+spread)*d,'ZXY')
 chain[1].rotation.x=-middle;chain[2].rotation.x=-end
}
// The thumb swings across the palm instead of curling with the fingers.
export function thumbPose(chain,d,across,bend,lift=0){
 chain[0].rotation.set(-lift,-d*across,(digits[4].turn+.62*across)*d,'ZYX')
 chain[1].rotation.x=-bend*.7;chain[2].rotation.x=-bend
}
export function hand(d,material,scale=1){
 const s=scale*.001,rig=skeleton(d,s)
 const mesh=new T.SkinnedMesh(geometry(d,2.3,s),material)
 mesh.add(rig.root)
 mesh.bind(new T.Skeleton(rig.list))
 mesh.frustumCulled=false
 mesh.fingers=rig.fingers;mesh.unit=s
 thumbPose(rig.fingers[4],d,.42,.2,.12)
 return mesh
}
// Reach a fingertip pad to a point in the hand's frame (metres).
export function reach(mesh,f,d,target){
 const {at:[x,y,z],bones:[l1,l2,l3],r}=digits[f],s=mesh.unit
 const dx=target.x*d/s-x,dy=target.y/s-y,dz=target.z/s-z-r[3]*.9
 const spread=Math.atan2(dx,-dy)
 const along=Math.hypot(dx,dy)
 // The two outer joints move together: find the bend that spans the distance.
 const goal=Math.min(Math.hypot(along,dz),(l1+l2+l3)*.985)
 let low=.08,high=1.75
 const tip=b=>[l1+l2*Math.cos(b)+l3*Math.cos(b*1.45),l2*Math.sin(b)+l3*Math.sin(b*1.45)]
 for(let i=0;i<9;i++){
  const m=(low+high)/2
  if(Math.hypot(...tip(m))>goal)low=m
  else high=m
 }
 const b=(low+high)/2,[tx,ty]=tip(b)
 const base=Math.atan2(dz,along)-Math.atan2(ty,tx)
 const [p,q,o]=mesh.fingers[f]
 p.rotation.set(-T.MathUtils.clamp(base,-.75,1.4),0,T.MathUtils.clamp(spread,-.42,.42)*d,'ZXY')
 q.rotation.x=-b;o.rotation.x=-b*.45
}
// A gloved hand frozen in a pose, for the instanced deck crew. It is centred
// on the palm, a little padded, and scaled to the unit of the caller.
export function glove(d,scale,{base,middle,across,bend,lift=0,spread=0}){
 const rig=skeleton(d,1),data=sculpt(3.6)
 const src=geometry(d,3.6,1),m=new T.SkinnedMesh(src)
 m.add(rig.root);m.updateMatrixWorld(true)
 const bones=new T.Skeleton(rig.list);m.bind(bones)
 for(let f=0;f<4;f++)curl(rig.fingers[f],f,d,base+f*.05,middle+f*.04,spread*(f-1.4))
 thumbPose(rig.fingers[4],d,across,bend,lift)
 m.updateMatrixWorld(true);bones.update()
 const geo=new T.BufferGeometry(),v=new T.Vector3(),n=data.nails,p=new Float32Array(n*3)
 for(let i=0;i<n;i++){
  m.getVertexPosition(i,v)
  const g=src.attributes.normal
  // Pad the leather by a millimetre and a half.
  p[3*i]=(v.x+g.getX(i)*1.2)*scale;p[3*i+1]=(v.y+52)*scale;p[3*i+2]=(v.z+g.getZ(i)*1.2)*scale
 }
 geo.setAttribute('position',new T.BufferAttribute(p,3))
 const idx=[...src.index.array].filter((_,i,a)=>{const k=i-i%3;return a[k]<n&&a[k+1]<n&&a[k+2]<n})
 geo.setIndex(idx);geo.computeVertexNormals()
 return geo
}
