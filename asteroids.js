import * as T from 'three'
import {SimplexNoise} from 'three/addons/math/SimplexNoise.js'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

// Each profile maps a unit direction to the unweathered body.
const profiles=[
 ['Basin',0x867b73,(x,y,z)=>[x*1.08,y*.95,z]],
 ['Saddle',0x797581,(x,y,z)=>{
  const waist=1-.39*Math.exp(-12*x*x)+.13*x
  return [1.49*x,.86*y*waist+.2*x*x,z*waist]
 }],
 ['Shelf',0x937864,(x,y,z)=>{
  const s=1/Math.max(1,y*1.55)
  return [1.23*x*s,(y*.72+.16*x)*s,z*1.11*s]
 }],
 ['Wedge',0x817979,(x,y,z)=>[1.39*x,y*(.89-.45*x),z*(.84-.35*x)]],
 ['Block',0x747582,(x,y,z)=>{
  const s=.92/Math.pow(x**6+y**6+z**6,1/6)
  return [x*s,y*s*.85,z*s+.23*y]
 }],
 ['Spire',0x897368,(x,y,z)=>[x*(.79-.19*y)+.26*y*y,1.42*y,.8*z]]
]

function sculpt([name,tint,shape],detail){
 let seed=tint
 const noise=new SimplexNoise({random:()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)})
 const base=new T.IcosahedronGeometry(1,detail)
 base.deleteAttribute('uv')
 base.deleteAttribute('normal')
 const geo=mergeVertices(base)
 geo.name=name
 const pos=geo.attributes.position,colors=[],p=new T.Vector3(),color=new T.Color(tint)
 // Chord distances keep the crater lips continuous across the entire mesh.
 const impacts=[[-.36,.26,1,.43],[.56,-.39,.8,.26],[.2,.9,-.6,.38],[-.7,-.6,-.5,.5],[1,.1,-.3,.24]]
  .map(([x,y,z,r])=>[new T.Vector3(x,y,z).normalize().applyAxisAngle(new T.Vector3(0,1,0),tint%13),r])
 for(let i=0;i<pos.count;i++){
  p.fromBufferAttribute(pos,i)
  const {x,y,z}=p
  const sample=f=>noise.noise3d(x*f,y*f,z*f)
  const bulk=sample(1.16),ridge=.46-Math.abs(sample(2.7)),chips=sample(6.4)
  let radius=1+.18*bulk+.105*ridge+.034*chips
  let value=.82+.29*bulk+.52*ridge+.27*chips+.18*sample(12)
  for(const [center,r] of impacts){
   const d=p.distanceTo(center)/r+.065*chips
   if(d>1.5)continue
   const bowl=Math.max(0,1-d*d),lip=Math.exp(-((d-1)**2)*22)
   radius+=r*(.17*lip-.51*bowl)
   value+=.33*lip-.49*bowl
  }
  const [a,b,c]=shape(x,y,z)
  pos.setXYZ(i,a*radius,b*radius,c*radius)
  // Stepped mineral tones and dark recesses stay readable at sprite sizes.
  const shade=Math.max(.16,Math.round(value*5)/5)
  colors.push(color.r*shade,color.g*shade,color.b*shade)
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.computeVertexNormals()
 return geo
}

export function asteroidField(random){
 const field=new T.Group(),m=new T.Object3D()
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1})
 const batches=profiles.map(()=>[])
 // Preserve the original six draws per rock.
 for(let i=0;i<300;i++){
  const r=2+random()**3*55
  m.position.set(random()*14000-7000,-410-random()*810,random()*11000-8500)
  m.scale.setScalar(r)
  m.rotation.set(random()*6,random()*6,0)
  m.updateMatrix()
  batches[i%profiles.length].push({matrix:m.matrix.clone(),position:m.position.clone(),r,near:false})
 }
 const eye=new T.Vector3()
 const updates=batches.map((rocks,index)=>{
  const levels=[2,15].map(detail=>{
   const mesh=new T.InstancedMesh(sculpt(profiles[index],detail),material,rocks.length)
   field.add(mesh)
   return mesh
  })
  return zoom=>{
   let dirty=zoom===0
   for(const rock of rocks){
    // Hysteresis keeps a stationary camera near the threshold from flickering.
    const limit=rock.r*zoom*(rock.near?38:32)
    const near=eye.distanceToSquared(rock.position)<limit*limit
    if(near!==rock.near){rock.near=near;dirty=true}
   }
   if(!dirty)return
   for(const mesh of levels)mesh.count=0
   for(const rock of rocks){
    const mesh=levels[rock.near?1:0]
    mesh.setMatrixAt(mesh.count++,rock.matrix)
   }
   for(const mesh of levels){
    mesh.visible=mesh.count>0
    mesh.instanceMatrix.needsUpdate=true
    mesh.boundingSphere=null
   }
  }
 })
 for(const update of updates)update(0)
 field.updateDetail=camera=>{
  field.worldToLocal(eye.copy(camera.position))
  for(const update of updates)update(camera.projectionMatrix.elements[5])
 }
 return field
}
