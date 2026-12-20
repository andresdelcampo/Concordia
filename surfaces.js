import * as T from 'three'

// Superelliptic frames along a longitudinal spline retain broad flat decks
// while rounding the chines and the transitions between hull stations.
export function fairing(parent,color,x,y,sections){
 const knots=sections.map(([z,w,h,dy=0])=>new T.Vector3(w,h,dy))
 const curve=new T.CatmullRomCurve3(knots,false,'catmullrom',.36)
 const points=[],indices=[],n=48,last=6*(knots.length-1)
 const signed=t=>Math.sign(t)*Math.pow(Math.abs(t),.51)
 for(let row=0;row<=last;row++){
  const {x:w,y:h,z:lift}=curve.getPoint(row/last)
  const k=Math.min(knots.length-2,Math.floor(row/6))
  const z=T.MathUtils.lerp(sections[k][0],sections[k+1][0],row/6-k)
  for(let i=0;i<n;i++){
   const a=i*2*Math.PI/n,p=row*n+i,q=row*n+(i+1)%n
   points.push(w*signed(Math.cos(a)),lift+h*signed(Math.sin(a)),z)
   if(row)indices.push(p-n,q-n,q,p-n,q,p)
  }
 }
 // Keep end-cap normals separate from the curved skin.
 const caps=points.length/3
 points.push(...points.slice(0,n*3),...points.slice(-n*3))
 for(let j=1;j<n-1;j++)indices.push(caps,caps+j+1,caps+j,caps+n,caps+n+j,caps+n+j+1)
 const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3)).setIndex(indices)
 geo.computeVertexNormals()
 const m=new T.Mesh(geo,new T.MeshStandardMaterial({color}))
 m.position.set(x,y,0);parent.add(m);return m
}

// Paint large maintenance panels, smaller access hatches and seams at different scales.
let atlas
function makeAtlas(){
 const c=document.createElement('canvas'),N=2048
 c.width=c.height=N
 const p=c.getContext('2d',{willReadFrequently:true})
 let seed=381
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 function rect(x,y,w,h,t){
  p.fillStyle='rgb('+t+','+t+','+t+')';p.fillRect(x,y,w,h)
 }
 function plate(x,y,w,h,shade,level){
  if(level>0&&Math.max(w,h)>50&&rand()>.09){
   const split=w>h,cut=Math.floor((split?w:h)*(.23+.54*rand()))
   plate(x,y,split?cut:w,split?h:cut,shade+rand()*18-8,level-1)
   plate(split?x+cut:x,split?y:y+cut,split?w-cut:w,split?h:h-cut,shade-rand()*20+8,level-1)
   return
  }
  const tone=Math.floor(shade+rand()*47-29)
  rect(x,y,w,h,rand()>.5?90:154)
  rect(x+1,y+1,w-1,h-1,245)
  rect(x+2,y+2,w-2,h-2,tone)
  if(w<17||h<19)return
  if(rand()<.24){
   const span=Math.min(38,w-9)
   rect(x+5,y+5,span,12,105)
   for(let j=0;j<4;j++)rect(x+6,y+6+j*3,span-2,1,199)
  }
  if(rand()<.34){
   rect(x+w-13,y+h-12,9,7,126);rect(x+w-12,y+h-11,7,5,205)
  }
  for(let k=4;k<h-4;k+=12)rect(x+4,y+k,1,2,70)
  if(rand()<.25)rect(x+4,y+h-7,w*.37,2,240)
 }
 for(let j=0;j<4;j++)for(let i=0;i<4;i++)plate(i*512,j*512,512,512,180+rand()*47,9)
 for(let j=0;j<430;j++){
  const x=rand()*N,y=rand()*N,w=8+rand()*70,h=14+rand()*140
  const stain=p.createLinearGradient(x,y,x,y+h)
  stain.addColorStop(0,'rgba(24,18,16,.22)');stain.addColorStop(1,'rgba(28,22,18,0)')
  p.fillStyle=stain;p.fillRect(x,y,w,h)
  rect(x,y,w,1,91)
 }
 for(let i=0;i<12000;i++){
  const x=rand()*N,y=rand()*N
  p.fillStyle='rgba(20,25,30,.065)';p.fillRect(x,y,rand()*3,rand()*60)
 }
 const pixels=p.getImageData(0,0,N,N)
 for(let i=0;i<pixels.data.length;i+=4){
  const n=(rand()-.5)*24
  for(let j=0;j<3;j++)pixels.data[i+j]+=n
 }
 p.putImageData(pixels,0,0)
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace
 map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4
 return map
}
export function platingTexture(){
 return atlas??=makeAtlas()
}
export function panelize(g,size=112){
 platingTexture()
 for(const m of g.children){
  if(!m.material?.isMeshStandardMaterial)continue
  const {position:p,normal:n}=m.geometry.attributes,uv=new Float32Array(p.count*2)
  for(let i=0;i<p.count;i++){
   const face=i-i%3
   const x=Math.abs(n.getX(face)),y=Math.abs(n.getY(face)),z=Math.abs(n.getZ(face))
   uv[i*2]=(x>y&&x>z?p.getZ(i):p.getX(i))/size
   uv[i*2+1]=(y>x&&y>z?p.getZ(i):p.getY(i))/size
  }
  m.geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  m.material=m.material.clone()
  Object.assign(m.material,{map:atlas,bumpMap:atlas,roughnessMap:atlas,bumpScale:.0018*size,roughness:.91,metalness:.38})
  // Break up uniform specular highlights with fine, independent scale detail.
  m.material.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    vec3 armor=texture2D(map,vMapUv).rgb;
    diffuseColor.rgb*=mix(vec3(.81),armor,.68);
    vec3 chips=texture2D(map,vMapUv*4.77).rgb;
    diffuseColor.rgb*=.81+.45*chips;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.21,.72,.07))),.21);
   `)
  }
 }
}

// Bake thousands of chamfered surface parts into a single draw call per ship.
// Each station has its own local frame so plating follows the slope of the hull.
export function detailing(parent){
 const positions=[],colors=[]
 let seed=13827
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const frame=new T.Matrix4(),v=new T.Vector3(),rgb=new T.Color()
 function plane(x,y,z,rx=0,ry=0,rz=0){
  frame.makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z)
 }
 function part(x,z,w,l,h,c,base=0){
  const edge=Math.min(.35,w*.16,l*.16,h*.45)
  const ring=(r,y)=>[[-w/2+r,y,-l/2+r],[w/2-r,y,-l/2+r],[w/2-r,y,l/2-r],[-w/2+r,y,l/2-r]]
  const low=ring(0,base-.12),mid=ring(0,base+h-edge),top=ring(edge,base+h)
  rgb.setHex(c)
  function face(a,b,c,d,shade){
   for(const t of [a,b,c,a,c,d]){
    v.set(x+t[0],t[1],z+t[2]).applyMatrix4(frame)
    positions.push(v.x,v.y,v.z)
    colors.push(rgb.r*shade,rgb.g*shade,rgb.b*shade)
   }
  }
  face(top[0],top[3],top[2],top[1],1)
  for(let i=0;i<4;i++){
   let k=(i+1)%4
   face(low[i],mid[i],mid[k],low[k],.67)
   face(mid[i],top[i],top[k],mid[k],1.18)
  }
 }
 function recess(x,z,w,l,density=1){
  part(x,z,w,l,.19,0x151f2a)
  const n=Math.ceil(w*l*.25*density)
  for(let i=0;i<n;i++){
   const a=rand()*.21+.045,b=rand()*.18+.035
   part(x+(rand()-.5)*w*(1-a),z+(rand()-.5)*l*(1-b),w*a,l*b,.24+rand()*.86,
    [0x49525f,0x99a3ae,0x303743,0x6d7680][i%4],.13)
  }
  for(let j=0;j<3;j++)part(x+w*(.23+j*.08),z,w*.045,l*.91,.38+j*.08,0xa0a8af,.37)
 }
 function finish(){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.59}))
  mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh)
 }
 return {plane,part,recess,finish,rand}
}
