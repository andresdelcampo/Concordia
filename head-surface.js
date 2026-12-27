import * as T from 'three'

// Each pair of packed triangles is an original quad. Build a single
// Catmull-Clark stencil per topology and reuse it for every face and blink.
const stencils=new Map()
function stencil(geo){
 const {position,uv}=geo.attributes,idx=geo.index.array
 const ids=new Map(),vertices=[],edges=new Map(),faces=[],indices=[]
 const points=[],tex=[],splits=new Map()
 // UV islands share positions and normals but keep their own edge UVs.
 const original=Array.from({length:position.count},(_,i)=>{
  const key=[position.getX(i),position.getY(i),position.getZ(i)].join()
  if(!ids.has(key)){
   ids.set(key,vertices.length)
   vertices.push({i,edges:[],faces:[]})
  }
  return ids.get(key)
 })
 const edgeKey=(i,j)=>Math.min(i,j)*65536+Math.max(i,j)
 function put(point,src){
  let u=0,v=0
  for(const s of src){u+=uv.getX(s);v+=uv.getY(s)}
  tex.push(u/src.length,v/src.length)
  return points.push(point)-1
 }
 original.forEach((v,i)=>put(vertices[v],[i]))
 for(let k=0;k<idx.length;k+=6){
  const q=[idx[k],idx[k+1],idx[k+2],idx[k+5]]
  const corners=q.map(i=>vertices[original[i]])
  const face={corners},center=put(face,q)
  faces.push(face)
  const mid=q.map((a,i)=>{
   const b=q[(i+1)%4],key=edgeKey(original[a],original[b])
   const left=corners[i],right=corners[(i+1)%4]
   left.faces.push(face)
   if(!edges.has(key)){
    const edge={left,right,faces:[]}
    left.edges.push(edge);right.edges.push(edge)
    edges.set(key,edge)
   }
   const e=edges.get(key),pair=edgeKey(a,b)
   e.faces.push(face)
   if(!splits.has(pair))splits.set(pair,put(e,[a,b]))
   return splits.get(pair)
  })
  for(let i=0;i<4;i++)indices.push(q[i],mid[i],center,q[i],center,mid[(i+3)%4])
 }
 const all=[...vertices,...edges.values(),...faces]
 all.forEach((p,i)=>p.id=i)
 const weld=points.map(p=>p.id),triangles=indices.map(i=>weld[i])
 const surface=new T.BufferGeometry()
 surface.setIndex(triangles)
 const refined=new T.BufferGeometry()
 refined.setIndex(indices)
 refined.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
 function expand(values){
  const a=new Float32Array(weld.length*3)
  for(let i=0;i<weld.length;i++){
   const j=weld[i]*3
   a[i*3]=values[j];a[i*3+1]=values[j+1];a[i*3+2]=values[j+2]
  }
  return new T.BufferAttribute(a,3)
 }
 function smooth(input,positions=true){
  const out=new Float32Array(all.length*3)
  for(let axis=0;axis<3;axis++){
   for(const v of vertices)v.raw=input.array[v.i*3+axis]
   for(const f of faces){
    const [a,b,c,d]=f.corners
    f.value=(a.raw+b.raw+c.raw+d.raw)*.25
   }
   for(const e of edges.values()){
    e.mid=(e.left.raw+e.right.raw)*.5
    e.value=e.faces.length===2?e.mid*.5+(e.faces[0].value+e.faces[1].value)*.25:e.mid
   }
   for(const v of vertices){
    const n=v.edges.length
    let sum=0,border=0,count=0
    for(const e of v.edges){
     sum+=2*e.mid
     if(e.faces.length===1){border+=e.mid;count++}
    }
    for(const f of v.faces)sum+=f.value
    v.value=count?v.raw*.5+.5*border/count:n?(sum/n+(n-3)*v.raw)/n:v.raw
   }
   for(const p of all)out[p.id*3+axis]=p.value
  }
  if(!positions)return expand(out)
  surface.setAttribute('position',new T.BufferAttribute(out,3))
  surface.computeVertexNormals()
  return {position:expand(out),normal:expand(surface.attributes.normal.array)}
 }
 return geo=>{
  const result=new T.BufferGeometry()
  result.setIndex(refined.index)
  result.setAttribute('uv',refined.attributes.uv)
  const open=smooth(geo.attributes.position)
  result.setAttribute('position',open.position)
  result.setAttribute('normal',open.normal)
  // Use the rest pose's projection for both lid poses. Process it with
  // the same subdivision weights so the texture stays on the moving skin.
  if(geo.attributes.portrait)result.setAttribute('portrait',smooth(geo.attributes.portrait,false))
  if(geo.morphAttributes.position){
   const poses=geo.morphAttributes.position.map(a=>smooth(a))
   result.morphAttributes.position=poses.map(p=>p.position)
   result.morphAttributes.normal=poses.map(p=>p.normal)
  }
  return result
 }
}
export function refine(geo,key){
 if(!stencils.has(key))stencils.set(key,stencil(geo))
 return stencils.get(key)(geo)
}

// Project a coarse depth buffer along a Fibonacci sphere. Count the
// fraction of each vertex's hemisphere hidden by the head and hair.
// Baked once per character, shared by every camera and lighting rig.
export function occlusion(face,hair,locks){
 const {position:p,normal:n}=face.attributes
 const h=hair.attributes.position
 const depth=new Float32Array(128*128),blocked=new Float32Array(p.count)
 const side=new T.Vector3(),up=new T.Vector3(),dir=new T.Vector3()
 const samples=28
 for(let k=0;k<samples;k++){
  dir.setFromSphericalCoords(1,Math.acos((2*k+1)/samples-1),k*2.39996323)
  side.set(dir.z,0,-dir.x).normalize()
  up.crossVectors(dir,side)
  depth.fill(-1)
  for(const src of locks?[p,h,locks.attributes.position]:[p,h]){
   for(let j=0;j<src.count;j++){
    const x=src.getX(j),y=src.getY(j)-.08,z=src.getZ(j)
    const u=Math.floor(64+320*(side.x*x+side.z*z))
    const v=Math.floor(64+320*(up.x*x+up.y*y+up.z*z))
    const i=u+v*128
    depth[i]=Math.max(depth[i],dir.x*x+dir.y*y+dir.z*z)
   }
  }
  for(let j=0;j<p.count;j++){
   const dot=dir.x*n.getX(j)+dir.y*n.getY(j)+dir.z*n.getZ(j)
   if(dot<=0)continue
   const x=p.getX(j),y=p.getY(j)-.08,z=p.getZ(j)
   const u=Math.floor(64+320*(side.x*x+side.z*z))
   const v=Math.floor(64+320*(up.x*x+up.y*y+up.z*z))
   const gap=depth[u+128*v]-dir.x*x-dir.y*y-dir.z*z
   if(gap*dot>.002)blocked[j]+=dot/(1+gap*15)
  }
 }
 const tris=face.index.array,averages=new Float32Array(p.count),count=new Uint16Array(p.count)
 for(let pass=0;pass<4;pass++){
  averages.fill(0)
  for(let i=0;i<tris.length;i+=3){
   const a=tris[i],b=tris[i+1],c=tris[i+2]
   averages[a]+=blocked[b];averages[b]+=blocked[c];averages[c]+=blocked[a]
   if(!pass){count[a]++;count[b]++;count[c]++}
  }
  for(let i=0;i<p.count;i++)blocked[i]=(blocked[i]+averages[i]/(count[i]||1))*.5
 }
 const color=new Float32Array(p.count*3)
 for(let i=0;i<p.count;i++){
  const ao=Math.min(.91,blocked[i]*5.6/samples)
  color[3*i]=1-.8*ao;color[3*i+1]=1-ao;color[3*i+2]=1-ao
 }
 face.setAttribute('color',new T.BufferAttribute(color,3))
}
