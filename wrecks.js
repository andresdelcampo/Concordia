import * as T from 'three'

// A destroyed hull breaks into pieces along ragged lines. The pieces are the
// ship's own model: every vertex knows which piece it belongs to, and the
// shader moves them apart. A wreck is a function of the time since the ship was
// lost, so it needs no state of its own.
const most=16
const noise=`
 float torn(vec3 p){return fract(sin(dot(floor(p),vec3(12.9898,78.233,37.719)))*43758.5453);}
 float burnt(vec3 p){
  vec3 f=fract(p);f=f*f*(3.-2.*f);p=floor(p);
  return mix(mix(mix(torn(p),torn(p+vec3(1,0,0)),f.x),mix(torn(p+vec3(0,1,0)),torn(p+vec3(1,1,0)),f.x),f.y),
   mix(mix(torn(p+vec3(0,0,1)),torn(p+vec3(1,0,1)),f.x),mix(torn(p+vec3(0,1,1)),torn(p+vec3(1)),f.x),f.y),f.z);
 }`

function scatter(seed){
 return ()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
}
// Long thin triangles would tear into needles: cut them down first.
function refine(geometry,limit){
 const index=geometry.index?.array??Uint32Array.from({length:geometry.attributes.position.count},(_,i)=>i)
 const p=geometry.attributes.position,n=p.count,halves=[],known=new Map(),at=[]
 const spot=v=>v<n?[p.getX(v),p.getY(v),p.getZ(v)]:at[v-n]
 const half=(a,b)=>{
  const key=a<b?a*4194304+b:b*4194304+a
  let m=known.get(key)
  if(m==null){
   m=n+halves.length;halves.push([a,b]);known.set(key,m)
   const u=spot(a),v=spot(b);at.push(u.map((k,i)=>(k+v[i])/2))
  }
  return m
 }
 const gap=(a,b)=>{const u=spot(a),v=spot(b);return Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2])}
 const groups=geometry.groups.length?geometry.groups:[{start:0,count:index.length,materialIndex:0}],out=[],parts=[]
 for(const g of groups){
  const start=out.length
  for(let i=g.start;i<g.start+g.count;i+=3){
   const todo=[[index[i],index[i+1],index[i+2],0]]
   while(todo.length){
    const [a,b,c,deep]=todo.pop(),ab=gap(a,b),bc=gap(b,c),ca=gap(c,a),most=Math.max(ab,bc,ca)
    if(most<=limit||deep>9){out.push(a,b,c);continue}
    if(most===ab){const m=half(a,b);todo.push([a,m,c,deep+1],[m,b,c,deep+1])}
    else if(most===bc){const m=half(b,c);todo.push([b,m,a,deep+1],[m,c,a,deep+1])}
    else{const m=half(c,a);todo.push([c,m,b,deep+1],[m,a,b,deep+1])}
   }
  }
  parts.push([start,out.length-start,g.materialIndex])
 }
 const result=new T.BufferGeometry()
 for(const [name,attribute] of Object.entries(geometry.attributes)){
  const k=attribute.itemSize,data=new attribute.array.constructor((n+halves.length)*k)
  data.set(attribute.array.subarray(0,n*k))
  // A midpoint may itself lie between two midpoints, made earlier.
  halves.forEach(([a,b],i)=>{for(let j=0;j<k;j++)data[(n+i)*k+j]=(data[a*k+j]+data[b*k+j])/2})
  result.setAttribute(name,new T.BufferAttribute(data,k,attribute.normalized))
 }
 result.setIndex(new T.BufferAttribute(new Uint32Array(out),1))
 if(geometry.groups.length)for(const g of parts)result.addGroup(...g)
 return result
}
// Split one indexed geometry. Vertices on a tear are repeated for each side.
function split(geometry,pieceOf,count){
 const index=geometry.index?.array??Uint32Array.from({length:geometry.attributes.position.count},(_,i)=>i)
 const position=geometry.attributes.position,n=position.count
 const owner=new Int8Array(n).fill(-1),twins=new Map(),source=[]
 const out=new Uint32Array(index.length)
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2]
  const k=pieceOf((position.getX(a)+position.getX(b)+position.getX(c))/3,
   (position.getY(a)+position.getY(b)+position.getY(c))/3,(position.getZ(a)+position.getZ(b)+position.getZ(c))/3)
  for(let j=0;j<3;j++){
   const v=index[i+j]
   if(owner[v]<0)owner[v]=k
   if(owner[v]===k)out[i+j]=v
   else{
    const key=v*count+k
    let twin=twins.get(key)
    if(twin==null){twin=n+source.length;source.push([v,k]);twins.set(key,twin)}
    out[i+j]=twin
   }
  }
 }
 const result=new T.BufferGeometry(),total=n+source.length
 for(const [name,attribute] of Object.entries(geometry.attributes)){
  const size=attribute.itemSize,data=new attribute.array.constructor(total*size)
  data.set(attribute.array.subarray(0,n*size))
  source.forEach(([v],i)=>{for(let k=0;k<size;k++)data[(n+i)*size+k]=attribute.array[v*size+k]})
  result.setAttribute(name,new T.BufferAttribute(data,size,attribute.normalized))
 }
 const piece=new Float32Array(total),edge=new Float32Array(total)
 for(let i=0;i<n;i++)piece[i]=Math.max(0,owner[i])
 source.forEach(([,k],i)=>piece[n+i]=k)
 for(let i=0;i<total;i++){
  const v=i<n?i:source[i-n][0]
  edge[i]=pieceOf.edge(position.getX(v),position.getY(v),position.getZ(v))
 }
 result.setAttribute('edge',new T.BufferAttribute(edge,1))
 result.setAttribute('piece',new T.BufferAttribute(piece,1))
 result.setIndex(new T.BufferAttribute(out,1))
 for(const g of geometry.groups)result.addGroup(g.start,g.count,g.materialIndex)
 return result
}

// The ship's own paint and plating, plus the movement and the heat.
function charred(material,uniforms,grain){
 const m=material.clone()
 m.onBeforeCompile=(shader,renderer)=>{
  material.onBeforeCompile.call(m,shader,renderer)
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
 attribute float piece,edge;varying float rift;
 uniform float gone,shrink;uniform vec3 heart[${most}],heading[${most}];uniform vec4 whirl[${most}];
 varying vec3 tornPoint;
 vec3 spun(vec3 v,vec3 k,float a){return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a));}`)
   .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
 int which=int(piece+.5);
 objectNormal=spun(objectNormal,whirl[which].xyz,whirl[which].w*gone);`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
 tornPoint=position;rift=edge;`)
   .replace('#include <project_vertex>',`transformed=heart[which]+heading[which]*gone+spun(transformed-heart[which],whirl[which].xyz,whirl[which].w*gone)*shrink;
#include <project_vertex>`)
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
 uniform float gone;varying vec3 tornPoint;varying float rift;${noise}`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
 vec3 spot=tornPoint*${grain};
 float scar=burnt(spot)*.6+burnt(spot*2.7)*.4,cold=1.-exp(-gone*.33);
 // Torn edges glow white-hot and cool to red. Soot spreads in from them.
 float torn=rift+(scar-.5)*.11,start=smoothstep(0.,.12,gone);
 diffuseColor.rgb*=mix(1.,.1,start*max(smoothstep(.17,.02,torn),smoothstep(.56,.7,scar)*.8));
 float ember=start*(.25+1.1*burnt(spot*7.))*(smoothstep(.034-.02*cold,.0,torn)+.35*smoothstep(.76+.08*cold,.86+.08*cold,scar));
 totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(0.),min(1.,gone*4.));
 totalEmissiveRadiance+=mix(vec3(4.2,1.3,.25),vec3(1.1,.11,.01),cold)*ember*(1.-.7*cold);`)
 }
 m.customProgramCacheKey=()=>'wreck '+grain+' '+material.customProgramCacheKey()
 return m
}

// Damage on a ship that is still fighting: scorched and holed plating that
// spreads with the damage, and a glowing crater wherever a torpedo went in.
export const craters=8
export const marks=()=>({worn:{value:0},crater:{value:Array.from({length:craters},()=>new T.Vector4())},since:{value:new Float32Array(craters)}})
export function batter(m,uniforms,size,capital=true){
 const grain=((capital?30:11)/size).toFixed(5),before=m.onBeforeCompile,key=m.customProgramCacheKey()
 m.onBeforeCompile=(shader,renderer)=>{
  before.call(m,shader,renderer)
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 tornPoint;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\ntornPoint=position;')
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
 varying vec3 tornPoint;uniform float worn;uniform vec4 crater[${craters}];uniform float since[${craters}];${noise}`)
   .replace('#include <lights_physical_fragment>',`
 if(worn>.01){
  vec3 spot=tornPoint*${grain};
  float area=smoothstep(.72-.42*worn,.95-.42*worn,burnt(spot*.33+7.));
  float scar=burnt(spot)*.5+burnt(spot*2.9)*.3+burnt(spot*9.)*.2,edge=mix(1.1,.56,area);
  float soot=smoothstep(edge-.22,edge+.08,scar)*.9,hole=smoothstep(edge+.11,edge+.13,scar),lived=smoothstep(.02,.15,worn);
  soot*=lived;hole*=lived;
  for(int i=0;i<${craters};i++){
   if(crater[i].w<=0.)continue;
   float d=length(tornPoint-crater[i].xyz)/crater[i].w+(scar-.62)*1.1,heat=exp(-since[i]*.04);
   soot=max(soot,smoothstep(2.1,1.,d));hole=max(hole,smoothstep(.62,.5,d));
   totalEmissiveRadiance+=vec3(2.6,.55,.07)*heat*smoothstep(.2,.5,d)*smoothstep(.66,.5,d)*(.3+burnt(spot*11.)*1.2);
  }
  diffuseColor.rgb*=(1.-.82*soot)*(1.-.85*hole);
  totalEmissiveRadiance=totalEmissiveRadiance*(1.-.7*soot)+vec3(.9,.17,.02)*hole*worn*smoothstep(.5,.8,burnt(spot*1.7+3.))*smoothstep(.45,.8,burnt(spot*13.));
  roughnessFactor=mix(roughnessFactor,.95,soot);
 }
 #include <lights_physical_fragment>`)
 }
 m.customProgramCacheKey=()=>'battered '+grain+' '+key
 return m
}

// Give one ship materials of its own, so that it shows its own damage.
export function wearing(root,size,capital){
 const wear=marks(),own=m=>{
  const {onBeforeCompile,customProgramCacheKey}=m
  return batter(Object.assign(m.clone(),{onBeforeCompile,customProgramCacheKey}),wear,size,capital)
 }
 root.traverse(m=>{if(m.isMesh)m.material=Array.isArray(m.material)?m.material.map(own):own(m.material)})
 return wear
}

// Cutting up a hull takes a few frames' worth of time, so each type is cut once,
// ahead of the fight. Every wreck then flies apart in its own way.
const cuts=new Map()
function cut(model,capital){
 if(cuts.has(model))return cuts.get(model)
 const roll=scatter(7919+Math.round(model.length)),long=Math.max(...model.size),count=capital?13:10
 // Pieces grow around points on the plating, so that wings and bow come off.
 const position=model.geo.attributes.position,index=model.geo.index.array,seeds=[]
 for(let i=0;i<count;i++){
  let best,far=-1
  // Spread them out: of a few candidates take the loneliest.
  for(let k=0;k<(i<count*.6?9:2);k++){
   const v=index[Math.floor(roll()*index.length)]
   const p=new T.Vector3().fromBufferAttribute(position,v)
   const d=seeds.length?Math.min(...seeds.map(q=>q.distanceTo(p))):roll()
   if(d>far){far=d;best=p}
  }
  seeds.push(best)
 }
 const wave=9/long
 const pieceOf=(x,y,z)=>{
  // Bend the dividing planes so that the tears are not straight cuts.
  const u=x+long*.035*Math.sin(y*wave*3.1+z*wave*4.3),v=y+long*.03*Math.sin(z*wave*5.7+x*wave*2.2),w=z+long*.04*Math.sin(x*wave*4.9+y*wave*3.7)
  let best=0,near=1e30,next=1e30
  for(let i=0;i<count;i++){
   const s=seeds[i],d=(u-s.x)**2+(v-s.y)**2+(w-s.z)**2
   if(d<near){next=near;near=d;best=i}else if(d<next)next=d
  }
  rift=(Math.sqrt(next)-Math.sqrt(near))/long
  return best
 }
 let rift=0
 // How far a point is from the nearest tear, as a share of the ship's length.
 pieceOf.edge=(x,y,z)=>{pieceOf(x,y,z);return rift}
 const pieces=geometry=>split(refine(geometry,long/(capital?22:12)),pieceOf,count)
 const made={seeds,long,count,bodies:[[pieces(model.geo),model.materials],...model.detail.map(({geo,material})=>[pieces(geo),material])]}
 cuts.set(model,made)
 return made
}

export function wreckModel(model,length,capital,order=1){
 const roll=scatter(order*7919+Math.round(length*100)),scale=length/model.length
 const {seeds,long,count,bodies}=cut(model,capital)
 const pad=Array.from({length:most},()=>new T.Vector3())
 const heart=pad.map((v,i)=>(seeds[i]??v).clone()),heading=pad.map(v=>v.clone()),whirl=pad.map(()=>new T.Vector4(0,1,0,0))
 const pace=capital?.1:1.15
 for(let i=0;i<count;i++){
  const out=seeds[i].clone().multiplyScalar(1/long)
  out.add(new T.Vector3(roll()-.5,roll()-.5,roll()-.5).multiplyScalar(.5))
  heading[i].copy(out).multiplyScalar(long*pace*(.55+1.1*roll()**2))
  const axis=new T.Vector3(roll()-.5,roll()-.5,roll()-.5).normalize()
  whirl[i].set(axis.x,axis.y,axis.z,(capital?.13:2.4)*(.3+1.2*roll())*(roll()<.5?-1:1))
 }
 const uniforms={gone:{value:0},shrink:{value:1},heart:{value:heart},heading:{value:heading},whirl:{value:whirl}}
 const grain=((capital?34:13)/long).toFixed(5),g=new T.Group()
 for(const [geometry,materials] of bodies){
  const m=new T.Mesh(geometry,Array.isArray(materials)?materials.map(m=>charred(m,uniforms,grain)):charred(materials,uniforms,grain))
  m.frustumCulled=false
  g.add(m)
 }
 g.scale.setScalar(scale)
 g.rotation.order='YXZ'
 const turn=new T.Quaternion(),at=new T.Vector3()
 return {g,count,
  set(seconds,life){
   uniforms.gone.value=seconds
   uniforms.shrink.value=1-T.MathUtils.smoothstep(seconds,life-4,life)
  },
  // Where one piece is now, in the world.
  piece(i,out){
   const t=uniforms.gone.value
   return g.localToWorld(out.copy(heart[i]).addScaledVector(heading[i],t))
  }
 }
}
