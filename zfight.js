import * as T from 'three'

// Some imported hulls carry faces that share a plane: panels laid over the
// plating, and the two sides of thin plates. Their depths tie, so they flicker
// as the camera moves. tools/zfight-scan.mjs finds them ahead of time. Here the
// panels move into child meshes drawn with a small depth offset, and the
// back-to-back plates into child meshes drawn from the front only.
//
// A child keeps following its parent: it draws the parent's current vertex
// buffers with its own face list, and a copy of the parent's current material.
// So clones, deformed variants, paint and shader hooks added later all carry over.
const faceSets=new WeakMap(),materials=new WeakMap()

class Layer extends T.Mesh{
 constructor(key='',index=null){
  super()
  this.key=key;this.index=index
 }
 get geometry(){
  const source=this.parent?.geometry
  if(!source||!this.index)return empty
  let byIndex=faceSets.get(source)
  if(!byIndex)faceSets.set(source,byIndex=new Map())
  let geo=byIndex.get(this.index)
  if(!geo){
   geo=new T.BufferGeometry()
   for(const [name,attribute] of Object.entries(source.attributes))geo.setAttribute(name,attribute)
   geo.setIndex(this.index)
   byIndex.set(this.index,geo)
  }
  // Cull and pick with the parent's bounds, which cover the same vertices.
  if(!source.boundingSphere)source.computeBoundingSphere()
  if(!source.boundingBox)source.computeBoundingBox()
  geo.boundingSphere=source.boundingSphere;geo.boundingBox=source.boundingBox
  return geo
 }
 set geometry(_){}
 get material(){
  const source=this.parent?.material
  if(!source||Array.isArray(source))return fallback
  let byKey=materials.get(source)
  if(!byKey)materials.set(source,byKey=new Map())
  let material=byKey.get(this.key)
  if(!material){
   material=source.clone()
   material.onBeforeCompile=function(shader,renderer){source.onBeforeCompile.call(this,shader,renderer)}
   material.customProgramCacheKey=()=>source.customProgramCacheKey()
   byKey.set(this.key,material)
   tune(material,this.key)
  }
  return material
 }
 set material(_){}
 // Pick up paint and fades applied to the parent after the copy was made.
 onBeforeRender(renderer,scene,camera,geometry,material){
  const source=this.parent?.material
  if(!source||material===fallback)return
  material.copy(source)
  tune(material,this.key)
 }
 copy(source,recursive){
  super.copy(source,recursive)
  this.key=source.key;this.index=source.index
  return this
 }
}
const empty=new T.BufferGeometry(),fallback=new T.MeshBasicMaterial({visible:false})
// s: front faces only. The digit is the depth layer above the plating.
function tune(material,key){
 if(key[0]==='s'&&material.side===T.DoubleSide)material.side=T.FrontSide
 const layer=+key.slice(1)
 if(layer){
  material.polygonOffset=true
  material.polygonOffsetFactor=-layer
  material.polygonOffsetUnits=-2*layer
 }
}

const unpack=list=>{
 if(Array.isArray(list))return list
 let v=0
 return list.split(',').map(s=>v+=parseInt(s,36))
}

// Moves the faces listed in plan out of mesh into Layer children. A plan maps
// layer keys to face numbers, as arrays or packed by tools/zfight-scan.mjs.
export function separate(mesh,layout){
 if(!layout||!Object.keys(layout).length)return
 const geo=mesh.geometry
 const faces=(geo.index?geo.index.count:geo.attributes.position.count)/3
 const corner=geo.index?i=>geo.index.getX(i):i=>i
 const owner=new Int8Array(faces).fill(-1),keys=Object.keys(layout)
 keys.forEach((k,g)=>{for(const f of unpack(layout[k]))if(f<faces)owner[f]=g})
 const lists=keys.map(()=>[]),rest=[]
 for(let f=0;f<faces;f++){
  const list=owner[f]<0?rest:lists[owner[f]]
  list.push(corner(3*f),corner(3*f+1),corner(3*f+2))
 }
 const Index=geo.attributes.position.count>65535?Uint32Array:Uint16Array
 geo.setIndex(new T.BufferAttribute(new Index(rest),1))
 keys.forEach((k,g)=>{
  const part=new Layer(k,new T.BufferAttribute(new Index(lists[g]),1))
  part.name=(mesh.name||'hull')+' '+k
  part.castShadow=mesh.castShadow;part.receiveShadow=mesh.receiveShadow
  part.customDepthMaterial=mesh.customDepthMaterial
  mesh.add(part)
 })
}

// Finding the faces. Overlapping triangles whose planes lie within tol of each other. Each result
// says whether the two faces point the same way or back to back.
function coplanar(tris,tol,minor){
 const n=tris.length/9,N=new Float64Array(n*3),D=new Float64Array(n),buckets=new Map()
 const key=(a,b,c,d)=>((a*64+b)*64+c)*4194304+d
 const keys=new Float64Array(n)
 for(let t=0;t<n;t++){
  const o=t*9,ax=tris[o+3]-tris[o],ay=tris[o+4]-tris[o+1],az=tris[o+5]-tris[o+2]
  const bx=tris[o+6]-tris[o],by=tris[o+7]-tris[o+1],bz=tris[o+8]-tris[o+2]
  let x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
  const l=Math.hypot(x,y,z)
  if(l<1e-9){keys[t]=NaN;continue}
  const s=(Math.abs(x)>1e-6?x:Math.abs(y)>1e-6?y:z)<0?-1/l:1/l
  x*=s;y*=s;z*=s
  N[t*3]=x;N[t*3+1]=y;N[t*3+2]=z
  D[t]=x*tris[o]+y*tris[o+1]+z*tris[o+2]
  const k=key(Math.round(x*20)+32,Math.round(y*20)+32,Math.round(z*20)+32,Math.round(D[t]/(tol*4))+2097152)
  keys[t]=k
  if(minor?.[t])continue
  let b=buckets.get(k);if(!b)buckets.set(k,b=[]);b.push(t)
 }
 // Minor faces join only the planes that other faces already use.
 if(minor)for(let t=0;t<n;t++){
  if(!minor[t]||keys[t]!==keys[t])continue
  const k=keys[t]
  if(!buckets.has(k-1)&&!buckets.has(k+1)&&!buckets.has(k))continue
  let b=buckets.get(k);if(!b)buckets.set(k,b=[]);b.push(t)
 }
 const near=(t,p)=>{
  for(let v=0;v<3;v++){const o=t*9+v*3
   if(Math.abs(N[p*3]*tris[o]+N[p*3+1]*tris[o+1]+N[p*3+2]*tris[o+2]-D[p])>tol)return false}
  return true
 }
 const box=t=>{
  const o=t*9,r=[]
  for(let a=0;a<3;a++){const u=tris[o+a],v=tris[o+3+a],w=tris[o+6+a];r.push(Math.min(u,v,w)-tol,Math.max(u,v,w)+tol)}
  return r
 }
 const out=[]
 for(const [k,list] of buckets){
  // Sweep along x over this plane and the next one, pairing faces whose boxes meet.
  const next=buckets.get(k+1)??[],items=[]
  for(const t of list)items.push([t,box(t),true])
  for(const t of next)items.push([t,box(t),false])
  if(items.length<2)continue
  items.sort((a,b)=>a[1][0]-b[1][0])
  let active=[]
  for(const item of items){
   const [q,bq,own]=item
   active=active.filter(a=>a[1][1]>=bq[0])
   for(const [p,bp,ownP] of active){
    if(!own&&!ownP)continue
    if(bp[3]<bq[2]||bq[3]<bp[2]||bp[5]<bq[4]||bq[5]<bp[4])continue
    if(minor?.[p]&&minor[q])continue
    if(N[p*3]*N[q*3]+N[p*3+1]*N[q*3+1]+N[p*3+2]*N[q*3+2]<.999)continue
    if(!near(p,q)||!near(q,p))continue
    const area=overlap(tris,p,q,N)
    if(area>tol*tol)out.push({p,q,opposed:dot(raw(tris,p),raw(tris,q))<0})
   }
   active.push(item)
  }
 }
 return out
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
function raw(tris,t){
 const o=t*9,ax=tris[o+3]-tris[o],ay=tris[o+4]-tris[o+1],az=tris[o+5]-tris[o+2]
 const bx=tris[o+6]-tris[o],by=tris[o+7]-tris[o+1],bz=tris[o+8]-tris[o+2]
 return [ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx]
}
const area=(tris,t)=>Math.hypot(...raw(tris,t))/2
function flat(tris,t,axes){
 const o=t*9,r=[]
 for(let v=0;v<3;v++)r.push([tris[o+v*3+axes[0]],tris[o+v*3+axes[1]]])
 if((r[1][0]-r[0][0])*(r[2][1]-r[0][1])-(r[1][1]-r[0][1])*(r[2][0]-r[0][0])<0)r.reverse()
 return r
}
// Shared area of two triangles, clipped in their common plane.
function overlap(tris,p,q,N){
 const n=[0,1,2].map(i=>Math.abs(N[p*3+i])),m=n.indexOf(Math.max(...n)),axes=[0,1,2].filter(i=>i!==m)
 let poly=flat(tris,p,axes)
 const clip=flat(tris,q,axes)
 for(let e=0;e<3&&poly.length;e++){
  const A=clip[e],B=clip[(e+1)%3],res=[]
  const side=P=>(B[0]-A[0])*(P[1]-A[1])-(B[1]-A[1])*(P[0]-A[0])
  for(let i=0;i<poly.length;i++){
   const P=poly[i],Q=poly[(i+1)%poly.length],sp=side(P),sq=side(Q)
   if(sp>=0)res.push(P)
   if((sp>=0)!==(sq>=0)){const t=sp/(sp-sq);res.push([P[0]+t*(Q[0]-P[0]),P[1]+t*(Q[1]-P[1])])}
  }
  poly=res
 }
 let a=0
 for(let i=0;i<poly.length;i++){const P=poly[i],Q=poly[(i+1)%poly.length];a+=P[0]*Q[1]-Q[0]*P[1]}
 return Math.abs(a)/2/n[m]
}

// meshes: [{tris, doubleSided, rank, minor}] in one frame. Minor meshes are
// only checked against the others, not among themselves. Returns, per mesh, the faces
// to draw single-sided ("s") and the faces to lift by depth layers (the digit).
export function plan(meshes,tol){
 const total=meshes.reduce((s,m)=>s+m.tris.length/9,0)
 const tris=new Float64Array(total*9),owner=new Int32Array(total),local=new Int32Array(total),minor=new Uint8Array(total)
 let at=0
 meshes.forEach((m,mi)=>{
  tris.set(m.tris,at*9)
  for(let i=0;i<m.tris.length/9;i++,at++){owner[at]=mi;local[at]=i;minor[at]=m.minor?1:0}
 })
 const pairs=coplanar(tris,tol,minor)
 const single=new Uint8Array(total),above=new Map()
 for(const {p,q,opposed} of pairs){
  if(opposed){
   // Back-to-back faces meet only where a face is drawn from behind too.
   for(const t of [p,q])if(meshes[owner[t]].doubleSided)single[t]=1
   continue
  }
  // A higher rank stays on top. Otherwise the smaller face is the detail on the larger.
  const rp=meshes[owner[p]].rank??0,rq=meshes[owner[q]].rank??0
  const ap=area(tris,p),aq=area(tris,q)
  const [base,top]=rp!==rq?(rp<rq?[p,q]:[q,p]):ap>aq||(ap===aq&&p<q)?[p,q]:[q,p]
  if(!above.has(top))above.set(top,[])
  above.get(top).push(base)
 }
 const level=new Uint8Array(total)
 for(let pass=0,changed=true;changed&&pass<4;pass++){
  changed=false
  for(const [top,bases] of above){
   let l=0
   for(const b of bases)l=Math.max(l,level[b])
   l=Math.min(3,l+1)
   if(l>level[top]){level[top]=l;changed=true}
  }
 }
 const result=meshes.map(()=>({}))
 for(let t=0;t<total;t++){
  if(!single[t]&&!level[t])continue
  const k=(single[t]?'s':'d')+level[t],r=result[owner[t]]
  ;(r[k]??=[]).push(local[t])
 }
 return {result,pairs:pairs.length}
}

// Finds and separates shared-plane faces among built meshes at load time. Each
// entry is {mesh, rank, faces, minor}: faces limits the search to those face
// numbers, and a minor mesh, such as a large hull, is only checked against the rest. Meshes are compared in the frame of root.
export function settle(root,entries,tol=.01){
 root.updateMatrixWorld(true)
 const inverse=root.matrixWorld.clone().invert(),v=new T.Vector3(),m=new T.Matrix4()
 const meshes=entries.map(({mesh,rank=0,faces,minor})=>{
  const geo=mesh.geometry,p=geo.attributes.position
  const count=(geo.index?geo.index.count:p.count)/3,list=faces??Array.from({length:count},(_,i)=>i)
  const tris=new Float64Array(list.length*9)
  m.multiplyMatrices(inverse,mesh.matrixWorld)
  list.forEach((f,j)=>{for(let c=0;c<3;c++){
   const i=geo.index?geo.index.getX(3*f+c):3*f+c
   v.fromBufferAttribute(p,i).applyMatrix4(m)
   tris[j*9+c*3]=v.x;tris[j*9+c*3+1]=v.y;tris[j*9+c*3+2]=v.z
  }})
  return {tris,list,mesh,rank,minor,doubleSided:mesh.material.side===T.DoubleSide}
 })
 const {result}=plan(meshes,tol)
 result.forEach((r,i)=>{
  const keys=Object.keys(r)
  if(!keys.length)return
  separate(meshes[i].mesh,Object.fromEntries(keys.map(k=>[k,r[k].map(f=>meshes[i].list[f])])))
 })
}

// The carrier's interior: everything built under ship.g except the craft, which
// carry their own plans, and the hull faces that the interior touches.
export function settleInterior(ship){
 const entries=[],box=new T.Box3()
 ship.g.updateMatrixWorld(true)
 const visit=o=>{
  if(o instanceof Layer||o.userData.length||o===ship.hull)return
  if(o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh&&!Array.isArray(o.material)&&o.material.depthTest&&o.geometry.attributes.position){
   entries.push({mesh:o,rank:1})
   box.expandByObject(o)
  }
  for(const c of o.children)visit(c)
 }
 visit(ship.g)
 if(ship.hull&&!box.isEmpty()){
  const hull=ship.hull,geo=hull.geometry,p=geo.attributes.position,faces=[]
  const local=box.clone().applyMatrix4(hull.matrixWorld.clone().invert()).expandByScalar(.5)
  const count=(geo.index?geo.index.count:p.count)/3,v=new T.Vector3()
  for(let f=0;f<count;f++){
   let inside=true
   for(let c=0;c<3&&inside;c++)inside=local.containsPoint(v.fromBufferAttribute(p,geo.index?geo.index.getX(3*f+c):3*f+c))
   if(inside)faces.push(f)
  }
  entries.push({mesh:hull,rank:0,faces,minor:true})
 }
 settle(ship.g,entries)
}
