import {bulkheads} from './hangar-detail.js'
import {repeater} from './displays.js'
import {berths} from './berths.js'
import {stand} from './flight.js'
import * as T from 'three'
import {box,batch,group,tube} from './models.js'
import {panelize,detailing} from './surfaces.js'
import {settleInterior} from './zfight.js'

const black=0x10141d,grey=0x67738b,light=0xa9b8cb,white='#edffff',blue=0x273671,amber='#ffba36'
// The enlarged hangar is wider than the hull where the hull narrows: the sloped
// shoulder over the forward bulkhead and the step beside the aft mouth. Map the
// outer skin there, the outermost hull surface on each side for every height and
// station, so the deck cut leaves the skin in place and the shell stays inside it.
const skinY=[6,15.8,.1],skinZ=[[48,56.5,.25],[86.3,88.5,.1]]
function hullSkin(root){
 const rows=Math.round((skinY[1]-skinY[0])/skinY[2])+1
 const spans=skinZ.map(([a,b,d])=>Math.round((b-a)/d)+1),cols=spans[0]+spans[1]
 const data=new Float32Array(rows*cols).fill(99)
 if(!root){const t=new T.DataTexture(data,cols,rows,T.RedFormat,T.FloatType);t.needsUpdate=true;return t}
 const side=[new Float32Array(rows*cols).fill(-1),new Float32Array(rows*cols).fill(-1)]
 root.parent.updateMatrixWorld(true)
 const at=new T.Matrix4().copy(root.parent.matrixWorld).invert().multiply(root.matrixWorld)
 const geo=root.geometry,p=geo.attributes.position,index=geo.index
 const count=(index?index.count:p.count)/3,a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 for(let f=0;f<count;f++){
  const k=n=>index?index.getX(3*f+n):3*f+n
  a.fromBufferAttribute(p,k(0)).applyMatrix4(at);b.fromBufferAttribute(p,k(1)).applyMatrix4(at);c.fromBufferAttribute(p,k(2)).applyMatrix4(at)
  const y0=Math.min(a.y,b.y,c.y),y1=Math.max(a.y,b.y,c.y),z0=Math.min(a.z,b.z,c.z),z1=Math.max(a.z,b.z,c.z)
  if(y1<skinY[0]||y0>skinY[1])continue
  // Barycentric weights of the (y,z) projection; x along the face.
  const det=(b.y-a.y)*(c.z-a.z)-(c.y-a.y)*(b.z-a.z)
  if(Math.abs(det)<1e-9)continue
  let base=0
  skinZ.forEach(([za,zb,dz],s)=>{
   if(z1>=za&&z0<=zb)for(let i=Math.max(0,Math.ceil((z0-za)/dz-1e-6));i<spans[s]&&za+i*dz<=z1+1e-6;i++){
    const z=za+i*dz
    for(let j=Math.max(0,Math.ceil((y0-skinY[0])/skinY[2]-1e-6));j<rows&&skinY[0]+j*skinY[2]<=y1+1e-6;j++){
     const y=skinY[0]+j*skinY[2]
     const u=((y-a.y)*(c.z-a.z)-(c.y-a.y)*(z-a.z))/det,v=((b.y-a.y)*(z-a.z)-(y-a.y)*(b.z-a.z))/det
     if(u<-1e-4||v<-1e-4||u+v>1+1e-4)continue
     const x=a.x+u*(b.x-a.x)+v*(c.x-a.x),n=j*cols+base+i,half=side[x<0?0:1]
     if(Math.abs(x)>half[n])half[n]=Math.abs(x)
    }
   }
   base+=spans[s]
  })
 }
 // The narrower side decides. Stations with no skin at that height impose no limit.
 for(let n=0;n<data.length;n++)data[n]=Math.min(...side.map(h=>h[n]<0?99:h[n]))
 const texture=new T.DataTexture(data,cols,rows,T.RedFormat,T.FloatType)
 texture.needsUpdate=true
 return texture
}
const skinGLSL=`uniform sampler2D hullSkin;
float skin(vec3 p){
 float u,y=clamp((p.y-${skinY[0].toFixed(2)})/${skinY[2].toFixed(2)},0.,${(Math.round((skinY[1]-skinY[0])/skinY[2])).toFixed(1)});
 int last;
 ${skinZ.map(([a,b,d],s)=>{const before=s?Math.round((skinZ[0][1]-skinZ[0][0])/skinZ[0][2])+1:0,n=Math.round((b-a)/d);return `${s?'else ':''}if(p.z>=${a.toFixed(2)}&&p.z<=${b.toFixed(2)}){u=${before}.+(p.z-${a.toFixed(2)})/${d.toFixed(2)};last=${before+n};}`}).join('\n ')}
 else return 99.;
 int i=min(int(u),last-1),j=min(int(y),${Math.round((skinY[1]-skinY[0])/skinY[2])-1});
 // The lowest of the four corners, so the shell never crosses a facet edge.
 return min(min(texelFetch(hullSkin,ivec2(i,j),0).r,texelFetch(hullSkin,ivec2(i+1,j),0).r),min(texelFetch(hullSkin,ivec2(i,j+1),0).r,texelFetch(hullSkin,ivec2(i+1,j+1),0).r));
}
`
// Cut meshes in carrier coordinates, including their shadow pass.
// Keep source meshes intact and preserve each artist material's shader hooks.
function cutAway(root,carrier,cut,tag,skinMap){
 carrier.updateMatrixWorld(true)
 const toCarrier=carrier.matrixWorld.clone().invert()
 root.traverse(m=>{
  if(!m.isMesh)return
  const transform=toCarrier.clone().multiply(m.matrixWorld)
  function clip(mat){
   const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
   const copy=mat.clone()
   copy.customProgramCacheKey=()=>key+tag
   copy.onBeforeCompile=(shader,renderer)=>{
    compile.call(copy,shader,renderer)
    shader.uniforms.deckFrame={value:transform}
    shader.uniforms.hullSkin={value:skinMap}
    shader.vertexShader='uniform mat4 deckFrame; varying vec3 deckPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndeckPos=(deckFrame*vec4(position,1.)).xyz;')
    shader.fragmentShader='varying vec3 deckPos;\n'+skinGLSL+shader.fragmentShader.replace('void main() {','void main() { vec3 p=deckPos; if('+cut+') discard;')
   }
   return copy
  }
  m.material=clip(m.material)
  if(m.castShadow)m.customDepthMaterial=clip(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}))
 })
}
function openDeck(ship,skinMap){
 // The rails rise to y=6.140625. Keep them until the first floor tile at z=49.8112.
 // Never cut the outer skin where it curves in over the hangar's corners.
 const cut='p.y>(p.z<49.85?6.15:6.05) && p.y<15.3 && abs(p.x)<min(29.55,skin(p)-.04) && (p.z<85.5 || (p.z<92.7 && abs(p.x)<18.85)) && (p.z>49.3 || (p.z>45. && abs(abs(p.x)-22.5)<4.3 && p.y<13.8))'
 cutAway(ship.hull??ship.g,ship.g,cut,'-opening-2',skinMap)
}

export function hangar(ship){
 const paint=new T.MeshStandardMaterial({color:0xedffff,emissive:0xc2d1d6})
 const ochre=new T.MeshStandardMaterial({color:0xffbf32,emissive:0xe79819})
 const vermilion=new T.MeshStandardMaterial({color:0xff4320,emissive:0xc72d17})
 const skinMap=hullSkin(ship.hull)
 openDeck(ship,skinMap)
 const scene=group(ship.g),shell=group(scene)
 shell.name='Hangar shell'
 const b=(...args)=>box(shell,...args)
 scene.position.set(0,6.15,69)
 scene.scale.set(.49,.29,.32);scene.rotation.y=Math.PI
 const {plane,recess,part,finish}=detailing(scene)
 function label(str,x,y,z,w,h,floor=false,color='#fffee6'){
  const c=document.createElement('canvas');c.width=512;c.height=256
  const p=c.getContext('2d');p.fillStyle=color;p.font=str.length>3?'bold 100px Arial':'bold 225px Arial';p.textAlign='center';p.fillText(str,256,str.length>3?167:213,505)
  const map=new T.CanvasTexture(c)
  map.anisotropy=8
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  m.position.set(x,y,z);if(floor)m.rotation.x=-Math.PI/2;scene.add(m)
 }
 function lamp(x,y,z,c){
  const l=new T.PointLight(c,27,11);l.position.set(x,y,z);scene.add(l)
 }
 for(let x=-55;x<=55;x+=10)for(let z=-55;z<=55;z+=10)b(0x454e8d,x,-.55,z,9.93,1,9.93)
 const updateStorage=berths(ship.g)
 let lastBoard=-1
 const screen=document.createElement('canvas');screen.width=1536;screen.height=1024
 screen.getContext('2d').scale(2,2)
 const monitor=new T.CanvasTexture(screen);monitor.colorSpace=T.SRGBColorSpace
 const mesh=new T.Mesh(new T.PlaneGeometry(10.2,6.8),new T.MeshBasicMaterial({map:monitor}))
 mesh.rotation.y=Math.PI;mesh.position.set(-20,17,57);scene.add(mesh)
 let serviceLift,alert
 // Extend only the interior. The two mouths and the rail centres stay fixed.
 const wall=60
 b(black,0,32,0,2*wall,1,120)
 for(let j=-5;j<=6;j++){
  b(grey,0,30,j*10,120,2,1.4)
  for(let d of [-1,1]){
   // The old diffuser shared both side faces with its housing for 0.4 units.
   // Keep the entire luminous surface below the housing and crossbeams.
   b(light,d*25,30,j*10,1.5,2.4,10)
   b(white,d*25,28.44,j*10,1.22,.64,6)
   // A thin backing: the hull outside it is left uncut from x=29.55.
   b(blue,d*(wall+.15),15,j*10,.3,30,10)
   plane(d*(wall-.02),15,j*10,0,0,d*Math.PI/2)
   recess(0,5,21,6,.32)
   for(let k=0;k<6;k++)part(k*3-8,5,2.8,5.3,1.23,grey)
   for(let k=0;k<3;k++)b('#89cbeb',d*(wall-1.5),2,j*10+4+k*.7,.4,1.3,.27)
   b(light,d*(wall-1),16,j*10,2,27,2)
   for(let k=0;k<4;k++)b(white,d*(wall-2.3),10+k*5,j*10,.4,4,1.5)
   if(j<6){
    // At full pivot the Sabre reaches 26.89 from the carrier centreline.
    b(grey,d*58.1,4,j*10,1.8,8.8,2).rotation.z=-d*.285
    b(white,d*57.17,4.35,j*10,.28,8.3,1.4).rotation.z=-d*.285
   }
   b(paint,d*14,-.012,j*10,.26,.018,9.9)
  }
 }
 for(let d of [-1,1])for(let z of [-32,5,32])lamp(d*25,14,z,0xa7cfff)
 {
  b(blue,0,15,60,74,31,2)
  b(blue,0,28,60,2*wall,6,2)
  for(const d of [-1,1]){
   // Close the widened corners against the original outer door jambs.
   b(blue,d*57.35,12.5,60,5.3,25,2)
   b(amber,d*37,12,59,1,24,1)
   b(white,d*46,24,59,17,1,2)
   for(let k=0;k<8;k++)b(amber,d*46,.06,21+k*5,.16,.1,3)
  }
  for(const d of [-1,1])b(blue,d*49.5,15,-52,22.35,31,3)
  // Brighter transverse girders and coffered ceiling above the transfer lane.
  for(let n=-2;n<=2;n++){
   b(0x8293bd,n*19,28.72,4,1.08,.42,94)
   b(blue,n*19,29.52,4,1.62,1.12,94)
  }
  for(let j=-4;j<=5;j++)b(0x7684a8,0,28.74,j*10,102,.34,.91)
  // Flanged trusses, paired supply pipes and cable trays above crane clearance.
  for(const d of [-1,1]){
   for(const x of [3,20,36]){
    for(let k=0;k<3;k++){
     const r=k===0?.37:.21
     tube(shell,k===1?0x996641:grey,d*(x+k*.72),28.51,2,r,r,96,12)
    }
    for(let z=-44;z<=46;z+=10){
     b(black,d*(x+.72),28.49,z,2.36,.94,.33)
     b(light,d*(x+.72),28.01,z,2.52,.11,.44)
    }
   }
   for(let z=-40;z<=50;z+=10){
    b(black,d*25,28.85,z,3.4,.63,8.3)
    for(const k of [-1,1]){
     b(grey,d*25+k,28.38,z,.27,.39,7.53)
     b(grey,d*25,28.04,z+k*2,2.13,.19,.15)
    }
    b(black,d*54,24.76,z,1.45,12.4,1.32).rotation.z=d*.84
    for(const k of [-1,1])b(grey,d*54,24.76,z+k*.71,1.79,12.4,.17).rotation.z=d*.84
    b(light,d*54,24.76,z+.89,.31,12.4,.13).rotation.z=d*.84
    for(let k=0;k<7;k++){
     const x=6+k*5.36
     b(black,d*x,29.25,z,5.26,1.48,1.7)
     b(grey,d*x,29.23,z+.92,.22,5.52,.17).rotation.z=k%2?1.34:-1.34
     b(grey,d*x,28.43,z,5.3,.19,2.08)
    }
   }
   // Armoured service trunk and return manifold along the walls.
   for(const y of [14,15,16]){
    tube(shell,y===15?0x996641:grey,d*56.7,y,3,.39,.39,105)
    for(let z=-47;z<=53;z+=5)tube(shell,black,d*56.7,y,z,.49,.49,.36)
   }
   for(let z=-45;z<=55;z+=10){
    b(black,d*57,15,z,.55,4,1.15)
    b(light,d*56.18,15,z,.21,3.83,.47)
   }
  }
  b(black,46,21,-48.9,16.6,12,1)
  for(const d of [-1,1]){
   b(black,d*46,7,-48.8,14,6,1)
   label('VARIABLE',d*46.3,8.15,-47.96,9.3,4.7,false,'#ffdf23')
   label('GRAVITY',d*46.3,5.88,-47.96,8.7,4.7,false,'#ffdf23')
   b(blue,-46+d*6.4,13,-44,1.1,26,6)
   b(grey,-46+d*5.9,13,-40.85,.58,26,.52)
   for(let j=0;j<12;j++)b(amber,-46+d*5.9,1+j*2,-40.48,.46,.39,.2)
  }
  serviceLift=group(scene,-46,14,-43)
  box(serviceLift,grey,0,0,0,11.4,.84,8)
  for(let j=0;j<16;j++)box(serviceLift,j%2?amber:'#c13326',(j-7.5)*.7,0,4.06,.7,.93,.21)
  for(let j=-1;j<2;j++){
   box(serviceLift,grey,j*3,1.77,0,2.83,2.6,3.3)
   box(serviceLift,black,j*3,1.92,1.66,2.64,1.4,.1)
   box(serviceLift,white,j*3,2.19,1.73,1.48,.17,.08)
   for(const d of [-1,1])box(serviceLift,amber,j*3+d,1.8,0,.18,2.72,3.56)
  }
  batch(serviceLift)
  alert=new T.MeshBasicMaterial({color:0x61d8cc})
  for(const d of [-1,1]){
   b(alert,d*46,22.94,58,15,.53,1.8)
  }
  bulkheads(scene,shell,alert)
  for(const d of [-1,1])lamp(d*43,8,-34,0xf5fbff)
  for(let i=0;i<6;i++){
   const pad=stand(i),x=-pad[0]/.49,z=(69-pad[2])/.32
   for(let d of [-1,1]){
    b(paint,x+d*12,-.012,z,.44,.018,24.44)
    b(paint,x,-.012,z+d*12,23.56,.018,.44)
    for(let j=-5;j<=5;j++){
     b(j%2?ochre:vermilion,x+d*11.3,-.012,z+j*2,.56,.018,2)
     const end=Math.abs(j)===5
     b(j%2?ochre:vermilion,x+j*2-(end?Math.sign(j)*.04:0),-.012,z+d*11.3,end?1.92:2,.018,.56)
    }
   }
   label(String(i+1),x-7,.14,z+6.6,8.5,8.4,true)
  }
 }
 batch(shell);panelize(shell,46);finish()
 // Keep the shell's corners inside the hull's outer skin.
 if(ship.hull)cutAway(shell,ship.g,'abs(p.x)>skin(p)-.03','-inside-skin-1',skinMap)
 // Stop the interior's touching panels, and the hull faces under them, from flickering.
 settleInterior(ship)
 const shadows=Array.from({length:6},(_,i)=>{
  const [x,,z]=stand(i)
  const shadow=new T.Mesh(new T.CircleGeometry(1,32),new T.MeshBasicMaterial({color:0x030619,transparent:true,opacity:.58}))
  shadow.rotation.x=-Math.PI/2;shadow.position.set(x,scene.position.y+.06,z)
  shadow.scale.setScalar(2.5);ship.g.add(shadow)
  return shadow
 })
 // Each viewpoint retains its own manual framing in carrier coordinates.
 const manual=new Map()
 const automatic=new Map()
 return {
 resetCamera(storageView){manual.delete(!!storageView)},
 adjustCamera(storageView,dx,dy,slide,wheel=0){
  const rack=!!storageView
  const m=manual.get(rack)??automatic.get(rack)
  if(!m)return
  const clamp=T.MathUtils.clamp
  if(slide){
   const span=16
   m.x=clamp(m.x+dx*.028,-span,span)
   m.y=clamp(m.y+dy*.018,rack?-3:-5,rack?2.5:1)
  }else{
   m.yaw+=dx*m.fov*.00009
   m.pitch=clamp(m.pitch+dy*m.fov*.00009,-1.2,1.2)
  }
  m.fov=clamp(m.fov*Math.exp(wheel*.001),16,88)
  manual.set(rack,m)
 },
 update(craft,time,incident,storage,move,carrier){
  if(carrier&&lastBoard!==Math.floor(time*5)){
   lastBoard=Math.floor(time*5)
   repeater(monitor.image.getContext('2d'),false,carrier,craft,time);monitor.needsUpdate=true
  }
  updateStorage?.(storage,move,incident,craft,time)
  if(serviceLift){
   const age=incident?time-incident.start/60:0
   const down=T.MathUtils.smoothstep(age,6,15)*(1-T.MathUtils.smoothstep(age,29,39))
   serviceLift.position.y=14-down*13.4
   alert.color.set(incident?0xff5322:0x61d8cc)
   if(incident)alert.color.multiplyScalar(.72+.42*Math.sin(time*5))
  }
  shadows.forEach((m,i)=>{
   const a=craft.find(f=>f.stand===i)
   m.material.opacity=.58*Math.max(0,1-Math.abs(a.y-stand(i,a.type)[1])/2)
   m.visible=!!a.frame&&(a.mode==='bay'||((a.mode==='launch'||a.mode==='land')&&m.material.opacity>0&&Math.abs(a.y-scene.position.y)<3))
  })
 },frame(time,camera,at,craft,storageView){
  const m=manual.get(!!storageView)
  if(m){
   const [x,y,z]=m.eye
   camera.position.copy(at(x+m.x,y+m.y,z))
   camera.lookAt(at(x+m.x+Math.sin(m.yaw),y+m.y+Math.tan(m.pitch),z+Math.cos(m.yaw)))
   camera.fov=m.fov
   return
  }
  const sweep=storageView?Math.sin(time*.133)*8:0
  const eye=storageView?[sweep,10.8,59]:
   [3*Math.sin(time*.1),12.65,53]
  const active=!storageView&&craft.find(a=>a.mode==='launch'&&a.u<3.2||a.mode==='land')
  const target=storageView?at(0,10.12,84):at(0,8.5,73)
  let focus=0
  if(active){
   const t=active.mode==='launch'?active.u:8-active.u
   focus=T.MathUtils.smoothstep(t,0,.7)*(1-T.MathUtils.smoothstep(t,1.9,2.95))
   target.lerp(new T.Vector3().copy(active),focus*.72)
  }
  camera.fov=storageView?52:59-focus*7
  camera.position.copy(at(...eye))
  camera.lookAt(target)
  // Take over the last tracking shot without jumping when a fighter passes.
  const aim=target.sub(camera.position).applyQuaternion(ship.g.quaternion.clone().invert()).normalize()
  automatic.set(!!storageView,{eye,x:0,y:0,yaw:Math.atan2(aim.x,aim.z),pitch:Math.asin(aim.y),fov:camera.fov})
 }}
}
