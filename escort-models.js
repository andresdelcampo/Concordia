import * as T from 'three'
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js'
import {jumpFlash} from './traffic-view.js'
import {gettysburgHangar} from './gettysburg.js'
import {escorts} from './campaign.js'
import {escortDrive} from './exhaust.js'
import {inflateSync} from 'three/addons/libs/fflate.module.js'
import waterloo from './Waterloo.bin'
import capships from './Capships.bin'
import {unpackWC2,wc2Mesh} from './wc2-models.js'
import {separate} from './zfight.js'
import {platingTexture} from './surfaces.js'
import zfight from './zfight-data.js'

// See pack-escorts.py: Klavs' Waterloo for the cruiser.
function unpack(bytes,length,plan){
 const group=new T.Group(),loader=new T.TextureLoader()
 const file=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const end=4+file.getUint32(0,true),raw=inflateSync(bytes.subarray(4,end))
 const data=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
 const maps=[]
 for(let i=end;i<bytes.length;){
  const n=file.getUint32(i,true);i+=4
  const url=URL.createObjectURL(new Blob([bytes.subarray(i,i+n)],{type:'image/webp'}))
  const release=()=>URL.revokeObjectURL(url)
  const map=loader.load(url,release,undefined,release)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4;map.colorSpace=T.SRGBColorSpace
  maps.push(map);i+=n
 }
 let i=0
 const uint=()=>{i+=4;return data.getUint32(i-4,true)}
 while(i<data.byteLength){
  const material=uint(),count=uint(),size=uint()
  const geo=new T.BufferGeometry(),positions=new Float32Array(count*3)
  const normals=new Int8Array(count*3),uv=new Float32Array(count*2)
  for(let j=0;j<count;j++){
   for(let k=0;k<3;k++,i+=2)positions[3*j+k]=data.getInt16(i,true)*.01
   for(let k=0;k<3;k++)normals[3*j+k]=data.getInt8(i++)
   for(let k=0;k<2;k++,i+=4)uv[2*j+k]=data.getFloat32(i,true)
  }
  const indices=count>65535?new Uint32Array(size):new Uint16Array(size)
  for(let j=0;j<size;j++)indices[j]=uint()
  geo.setAttribute('position',new T.BufferAttribute(positions,3))
  geo.setAttribute('normal',new T.BufferAttribute(normals,3,true))
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  geo.setIndex(new T.BufferAttribute(indices,1))
  const map=maps[material*2],glow=maps[material*2+1]
  const paint=new T.MeshStandardMaterial({map:map??null,color:map?0xffffff:0x788589,
   roughness:.74,metalness:.18,emissiveMap:glow??null,emissive:glow?0xffffff:0x000000})
  const mesh=new T.Mesh(geo,paint)
  // Lift the panels that share a plane with the plating, so they do not flicker.
  separate(mesh,plan?.[group.children.length])
  group.add(mesh)
 }
 const bounds=new T.Box3().setFromObject(group)
 const center=bounds.getCenter(new T.Vector3())
 for(const m of group.children)m.geometry.translate(-center.x,-center.y,-center.z)
 group.scale.setScalar(length/(bounds.max.z-bounds.min.z))
 return group
}

// Origin's own WC2 Gilgamesh destroyer (tools/pack-transports.py), with the same
// redrawn textures, plating and shading as the traffic and Concordia.
function wc2Destroyer(length){
 const model=unpackWC2(capships).gilgamesh
 const group=new T.Group(),hull=wc2Mesh(model,model.length)
 group.add(hull)
 group.userData={scale:length/model.length,engines:model.engines,size:model.size}
 return group
}

// Apply paint over Klavs' grayscale plating in hull space, across UV seams.
function cruiserPaint(hull,tile){
 // Concordia's look: her plating as bump and wear, and Klavs' drawn panel lines
 // softened into gentle tone changes instead of hard outlines.
 Object.assign(hull.material,{bumpMap:platingTexture(),bumpScale:1.3,roughness:.62,metalness:.36})
 hull.material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 hullPoint;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\nhullPoint=position;')
  shader.fragmentShader='varying vec3 hullPoint;\nvec2 plateUv;\n'+shader.fragmentShader
   .replace('void main() {',`void main() {
    vec3 faceAxis=abs(normalize(cross(dFdx(hullPoint),dFdy(hullPoint))));
    plateUv=(faceAxis.x>faceAxis.y&&faceAxis.x>faceAxis.z?hullPoint.zy:faceAxis.y>faceAxis.z?hullPoint.xz:hullPoint.xy)/${tile.toFixed(2)};`)
   .replaceAll('vBumpMapUv','plateUv')
   .replace('#include <map_fragment>',`
   float sharp=dot(texture2D(map,vMapUv).rgb,vec3(.3,.59,.11));
   float broad=dot(texture2D(map,vMapUv,3.5).rgb,vec3(.3,.59,.11));
   diffuseColor.rgb*=vec3(.18+.82*mix(broad,sharp,.3));
   float beam=abs(hullPoint.x), deck=hullPoint.y, aft=hullPoint.z;
   // Concordia's green, slate and deck blue.
   vec3 paint=vec3(.15,.31,.085);
   if(deck < -26. || (deck < -14. && beam>48.))paint=vec3(.25,.29,.38);
   if(beam<17. && aft>-64. && aft<54. && deck>-10.)paint=vec3(.15,.19,.42);
   if(deck>20. || (beam>49. && deck<0. && deck>-8.))paint=vec3(.2,.36,.13);
   if(aft>154. && beam<30.)paint=vec3(.25,.29,.34);
   float band=abs(aft+87.);
   if((band<5. || (band>8. && band<10.)) && deck>-26.)paint=vec3(1.,.94,.72);
   if(beam>82. && beam<94.)paint=beam<90.?vec3(1.,.53,.1):vec3(.96,.93,.8);
   if(beam>21. && beam<25. && aft>-40. && aft<51. && deck>-12.)paint=vec3(.95,.91,.72);
   diffuseColor.rgb*=paint*1.5;
   vec3 armor=texture2D(bumpMap,plateUv).rgb;
   diffuseColor.rgb*=mix(vec3(.81),armor,.68);
   vec3 chips=texture2D(bumpMap,plateUv*4.77).rgb;
   diffuseColor.rgb*=.81+.45*chips;`)
 }
}

// Match the bridge contact codes without changing the shared hull texture.
function markHull(ship,code){
 const canvas=document.createElement('canvas')
 canvas.width=512;canvas.height=192
 const c=canvas.getContext('2d')
 c.fillStyle=code==='AG'?'#78e6fc':'#ffbf57'
 c.fillRect(12,21,24,150);c.fillRect(54,21,12,150)
 c.fillStyle='#ebe8d8';c.font='bold 158px monospace'
 c.fillText(code,93,154)
 c.font='bold 51px monospace'
 c.fillText('TCS',314,81);c.fillText('14 FLT',314,145)
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 const paint=new T.MeshStandardMaterial({map,transparent:true,opacity:.88,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 const cruiser=code==='GB'
 for(const side of [-1,1]){
  if(!cruiser){
   // Find the destroyer's flank in its own frame and lay the code along it.
   const [w,h,l]=ship.userData.size,hull=ship.children[0]
   hull.updateMatrixWorld(true)
   const hit=new T.Raycaster(new T.Vector3(side*w,-.2*h,-.2*l),new T.Vector3(-side,0,0)).intersectObject(hull)[0]
   if(!hit)continue
   const n=hit.face.normal.clone().setY(0).normalize()
   const orient=new T.Euler().setFromRotationMatrix(new T.Matrix4().lookAt(new T.Vector3(),n.clone().negate(),new T.Vector3(0,1,0)))
   const decal=new DecalGeometry(hull,hit.point,orient,new T.Vector3(.22*l,.0825*l,.02*l))
   ship.add(new T.Mesh(decal,paint))
   continue
  }
  const center=new T.Vector3(side*36,-7.4,-21)
  const decal=new DecalGeometry(ship.children[0],center,
   new T.Euler(-Math.PI/2,0,side*Math.PI/2),new T.Vector3(31,11.6,4))
  ship.add(new T.Mesh(decal,paint))
 }
}

export function escortModels(scene){
 const models=[unpack(waterloo,240,zfight.waterloo),wc2Destroyer(150),wc2Destroyer(150)]
 cruiserPaint(models[0].children[0],112/models[0].scale.x)
 const drives=models.map((g,i)=>{
  markHull(g,escorts[i].code)
  const drive=escortDrive(g,i===0,g.userData.engines)
  if(g.userData.scale)g.scale.setScalar(g.userData.scale)
  return drive
 })
 const flashes=models.map(()=>jumpFlash(scene))
 scene.add(...models)
 const hangar=gettysburgHangar(models[0])
 function sync(contacts,shift,visible,time){
  models.forEach((g,i)=>{
   const a=contacts.find(ship=>ship.code===escorts[i].code)
   flashes[i](a)
   g.visible=!!a&&!a.gone&&visible
   if(!g.visible)return
   g.name=a.name
   g.position.set(a.x,a.y,a.z).add(shift)
   g.rotation.y=-a.h*Math.PI/180
   drives[i](a,time)
  })
 }
 return {sync,hangar}
}
