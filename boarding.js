import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {group} from './models.js'

const rubber=0x101821,alloy=0x88959c,gunmetal=0x364553,paint=0xffac20
const finish=new T.MeshStandardMaterial({vertexColors:true,metalness:.43,roughness:.39})
// Keep small fittings in one draw per moving assembly.
function fabrication(parent){
 const pieces=[]
 function add(geo,color){
  const c=new T.Color(color),rgb=new Float32Array(geo.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  geo.deleteAttribute('uv')
  pieces.push(geo.index?geo.toNonIndexed():geo)
 }
 function plate(c,x,y,z,w,h,l,r=0,tilt=0){
  const geo=r?new RoundedBoxGeometry(w,h,l,1,r):new T.BoxGeometry(w,h,l)
  add(geo.rotateZ(tilt).translate(x,y,z),c)
 }
 function pipe(c,r,points,steps=points.length*2){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  add(new T.TubeGeometry(path,steps,r,10),c)
 }
 function pin(c,x,y,z,r,l,side=false){
  const geo=new T.CylinderGeometry(r,r,l,12)
  if(side)geo.rotateZ(Math.PI/2)
  add(geo.translate(x,y,z),c)
 }
 function finishPart(){
  const m=new T.Mesh(mergeGeometries(pieces),finish)
  m.castShadow=m.receiveShadow=true
  parent.add(m)
 }
 return {plate,pipe,pin,finishPart,add,group:parent}
}

// Share of the half width and of the crown along the canopy, t from -1 to 1.
export const outline=(t,tail)=>tail&&t>0?1-.1*t*t:Math.sqrt(1-t**4)
const arch=(t,tail)=>tail&&t>0?1-(1-tail)*t*t:Math.sqrt(1-t*t)
export function glazing(seat,[,,length,wide,crown,tail],trim,drop,depth){
 // A canopy that runs into the spine hinges at its top edge, clear of the hull.
 const pivot=tail*crown
 const hinge=group(group(seat,0,.02+pivot,length)),shell=group(hinge,0,-pivot,0)
 const {plate,pipe,pin,finishPart}=fabrication(shell)
 // Sample the nose and tail more densely where the sill turns sharply.
 function section(t,a,offset=0){
  return [(wide*outline(t,tail)+offset)*Math.cos(a),(crown*arch(t,tail)+offset)*Math.sin(a),length*(t-1)]
 }
 const rows=56,cols=32,xyz=[],indices=[],rim=[]
 for(let i=0;i<=rows;i++){
  const t=-Math.cos(Math.PI*i/rows)
  rim.push(section(t,0))
  for(let j=0;j<=cols;j++){
   xyz.push(...section(t,j*Math.PI/cols))
   const k=i*(cols+1)+j
   if(i&&j)indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geo.setIndex(indices);geo.computeVertexNormals()
 const base=fabrication(seat)
 // Roll the sill into the fuselage along the same outline as the seal.
 const edge=rim.concat(rim.slice(1,tail?undefined:-1).reverse().map(([x,y,z])=>[-x,y,z]))
 const skirt=[],faces=[],count=edge.length
 // The inner rows line the well that the pilot sits in.
 const well=-depth
 for(const [w,l,y] of [[0,0,well],[.62,.86,well],[.9,.95,well*.45],[.94,.97,-.004],[1,1,.001],[1.06,1.016,-.004],
  [1.1,1.03,-.014],[1.14,1.06,-.036],[1.18,1.1,-.07]]){
  const start=skirt.length/3
  edge.forEach(([x,,z],i)=>{
   skirt.push(x*w,y,(z+length)*l)
   const a=start+i,b=start+(i+1)%count
   if(start)faces.push(a-count,b-count,a,b-count,b,a)
  })
 }
 const fairing=new T.BufferGeometry()
 fairing.setAttribute('position',new T.Float32BufferAttribute(skirt,3))
 fairing.setIndex(faces);fairing.computeVertexNormals()
 base.add(fairing,trim)
 if(tail){
  // Bulkhead between the seat and the spine.
  const face=new T.Shape(Array.from({length:25},(_,j)=>{
   const [x,y]=section(1,j*Math.PI/24)
   return new T.Vector2(x,y+.02)
  }))
  base.add(new T.ExtrudeGeometry(face,{depth:.03,bevelEnabled:false}).translate(0,0,length-.004),trim)
 }
 // Seat, panel and consoles keep their layout in the narrower, deeper well.
 const fit=wide/.19,inside=fabrication(group(seat,0,-drop,0))
 inside.group.scale.x=fit
 const panel=-Math.min(.235,length*.57)
 inside.plate(rubber,0,.048,panel,.25,.092,.084,.025)
 inside.plate(gunmetal,0,.089,panel,.262,.024,.098,.011)
 inside.plate(rubber,0,.104,panel,.095,.013,.064,.006)
 inside.plate(0x50737a,0,.131,panel,.081,.05,.004,.002)
 inside.plate(gunmetal,0,.084,.125,.164,.17,.047,.021)
 inside.plate(rubber,0,.167,.124,.122,.082,.067,.019)
 inside.plate(0x635c48,0,.166,.094,.094,.058,.021,.01)
 for(let j=0;j<4;j++)inside.plate(0x49493c,0,.026+j*.03,.095,.122,.028,.03,.01)
 for(const d of [-1,1]){
  const seal=rim.map(([x,,z])=>[d*x,0,z+length])
  base.pipe(trim,.011,seal)
  base.pipe(rubber,.007,seal.map(([x,,z])=>[x,.012,z]))
  for(let i=8;i<rows-6;i+=4){
   const [x,,z]=seal[i]
   base.pin(alloy,x+d*.012,.012,z,.0035,.005)
  }
  inside.plate(gunmetal,.132*d,.023,0,.057,.044,.32,.009)
  inside.plate(rubber,.132*d,.045,0,.05,.006,.29)
  inside.plate(0xb79c67,.047*d,.082,.075,.016,.133,.008,.003,d*.11)
  inside.plate(alloy,.05*d,.098,.069,.023,.02,.006,.002)
  inside.pipe(gunmetal,.009,[[.079*d,.025,.048],[.079*d,.125,.088],[.063*d,.153,.127]])
  base.plate(paint,d*wide*1.1,-.012,-.08,.004,.009,.071)
 }
 base.finishPart();inside.finishPart()
 const lens=new T.MeshPhysicalMaterial({color:0x32657b,transparent:true,opacity:.32,
  roughness:.115,clearcoat:1,clearcoatRoughness:.07,side:T.DoubleSide,depthWrite:false})
 // Simulate the long ceiling fixtures missing from the sky reflection probe.
 const bay={value:1}
 lens.onBeforeCompile=shader=>{
  shader.uniforms.inBay=bay
  shader.fragmentShader='uniform float inBay;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   float edge=pow(1.0-min(1.0,abs(dot(normal,normalize(vViewPosition)))),3.0);
   vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
   vec2 ceiling=ray.xz/max(.08,ray.y);
   float strip=1.0-smoothstep(.018,.056,abs(abs(ceiling.x)-.57));
   strip*=smoothstep(.3,.55,ray.y)*(1.0-smoothstep(.92,1.05,abs(ceiling.y)));
   strip*=smoothstep(.01,.055,abs(fract(ceiling.y*3.0)-.5));
   outgoingLight+=vec3(.48,.75,1.)*(edge*.55+inBay*strip*2.1);
   diffuseColor.a=min(.91,diffuseColor.a+edge*.53+strip*inBay*.34);
   #include <opaque_fragment>`)
 }
 shell.add(new T.Mesh(geo,lens))
 for(const d of [-1,1]){
  const rail=rim.map(([x,y,z])=>[d*x,y,z])
  pipe(rubber,.01,rail)
  pipe(trim,.008,rail.map(([x,y,z])=>[x,y+.008,z]))
  for(let i=4;i<rows;i+=4){
   const [x,,z]=rail[i]
   pin(alloy,x,.02,z,.004,.003)
  }
  pin(gunmetal,d*.082,0,-.025,.022,.091,true)
  pin(alloy,d*.13,0,-.025,.012,.008,true)
 }
 for(const t of tail?[-.5,.32,.985]:[-.57,.54]){
  const bow=(offset,dz)=>Array.from({length:25},(_,j)=>{
   const [x,y,z]=section(t,j*Math.PI/24,offset)
   return [x,y,z+dz]
  })
  pipe(rubber,.009,bow(0,0))
  pipe(trim,.007,bow(.005,0))
  pipe(alloy,.002,bow(.0095,-.005))
 }
 plate(gunmetal,0,0,-2*length+.018,.087,.033,.039,.006)
 finishPart()
 return {hinge,bay}
}

import {steps,treadX} from './boarding-motion.js'
const ladderOffset=amount=>-1.04*T.MathUtils.smoothstep(1-amount,0,.24)
export function boardingSteps(root,x,floor,z,height,reach=3.37){
 const ladder=group(root,x,floor,z)
 const {plate,pipe,pin,finishPart,add}=fabrication(ladder)
 const run=.15,angle=Math.atan2(run,height)
 for(const d of [-1,1]){
  const side=d*.135
  plate(gunmetal,-.035,height/2,side,.038,Math.hypot(run,height),.023,.005,-angle)
  plate(alloy,-.052,height/2,side,.006,Math.hypot(run,height),.025,.002,-angle)
  // Braced rolling base and four casters keep the steps on the deck.
  plate(gunmetal,-.025,.063,side,.275,.032,.029,.006)
  pipe(alloy,.009,[[.089,.066,side],[-.046,height*.42,side]],1)
  for(const dx of [-.133,.086]){
   plate(alloy,dx,.045,side,.032,.034,.023,.004)
   for(const [color,r,w] of [[rubber,.028,.026],[alloy,.015,.029]]){
    add(new T.CylinderGeometry(r,r,w,20).rotateX(Math.PI/2).translate(dx,.028,side),color)
   }
  }
  pipe(paint,.011,[[.012,height-.14,side],[.035,height,side],[.046,height+.112,side],
   [.069,height+.143,side],[.154,height+.143,side],[.181,height+.113,side],[.181,height,side]],32)
  pipe(rubber,.013,[[.078,height+.143,side],[.145,height+.143,side]],2)
  for(const dx of [.036,.181])pin(alloy,dx,height+.008,side,.017,.027)
 }
 for(let k=1;k<=steps;k++){
  const y=k*height/steps,dx=treadX(k),top=k===steps
  const depth=top?.292:.092,cx=dx+(depth-.092)/2
  plate(top?paint:alloy,cx,y-.011,0,depth,.022,.26,.004)
  plate(rubber,cx,y,0,depth-.019,.004,.235)
  for(let j=0;j<(top?20:5);j++)plate(gunmetal,dx-.037+j*.014,y+.003,0,.005,.003,.229)
  plate(paint,dx-.046,y-.006,0,.003,.006,.25)
  for(const d of [-1,1]){
   plate(gunmetal,dx,y-.012,d*.135,.053,.025,.033,.004)
   pin(alloy,dx,y-.012,d*.153,.007,.006,true)
  }
 }
 // Offset the push bar so the handler can steady the steps without
 // standing in the pilot's path. The grip centre drives the arm pose.
 const grip=new T.Vector3(-.15,.397,-.34)
 // Low powered step for the operator, joined to the caster frame.
 plate(gunmetal,-.181,.037,-.212,.27,.016,.047,.005)
 plate(gunmetal,-.298,.033,-.34,.189,.023,.228,.007)
 plate(rubber,-.298,.045,-.34,.173,.004,.215,.002)
 plate(paint,-.39,.036,-.34,.006,.012,.22,.002)
 for(const side of [-.424,-.256]){
  add(new T.CylinderGeometry(.019,.019,.032,16).rotateX(Math.PI/2).translate(-.347,.019,side),rubber)
 }
 pipe(paint,.011,[[-.05,.397,-.135],[-.12,.397,-.16],[-.15,.397,-.21],[-.15,.397,-.46]],16)
 pipe(gunmetal,.009,[[-.117,.076,-.135],[-.15,.397,-.225]],1)
 plate(gunmetal,-.15,.4,-.34,.052,.035,.063,.006)
 plate(paint,-.166,.417,-.34,.018,.009,.038,.002)
 for(const d of [-1,1]){
  const z=grip.z+d*.074
  pipe(rubber,.014,[[grip.x,grip.y,z-.033],[grip.x,grip.y,z+.033]],1)
 }
 finishPart()
 const handle=new T.Vector3()
 return amount=>{
  // Approach ahead of the walking pilot, then tuck in beside the sill.
  const away=1-amount
  ladder.position.x=x-reach*away
  ladder.position.z=z+ladderOffset(amount)
  return handle.copy(ladder.position).add(grip)
 }
}
