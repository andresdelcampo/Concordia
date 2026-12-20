import * as T from 'three'
import {inflateSync} from 'three/addons/libs/fflate.module.js'
import data from './Fighters.bin'
import {group} from './models.js'
import {separate} from './zfight.js'
import zfight from './zfight-data.js'

// Type 3 is a retired slot. Saved wings keep their type numbers.
const names=['F-44G Rapier II','F-57 Sabre','P-64 Ferret',null,'A-17D Broadsword','F-54C Epee']
// Nozzles as [offset, height, depth, radius] in fighter units. The flame sits
// just inside each rim. A zero offset means one engine on the centreline.
export const nozzles=[
 [[1.95,.5,9.5,.74]],
 [[2,-.87,7.08,.56],[3.78,-1,6.98,.44]],
 [[0,.1,4.55,.48]],
 null,
 [[2.84,-.95,8.3,.68],[4.66,-1.06,7.5,.32]],
 [[1.5,.33,7.35,.62]]
]
const templates=[]
let archive

// Each part stores eight signed shorts per vertex followed by uint32 indices.
// Decode only on first use. Parked and flying craft share geometry and paint.
function geometry({bytes,n}){
 const raw=inflateSync(Uint8Array.from(atob(bytes),c=>c.charCodeAt(0)))
 const src=new Int16Array(raw.buffer,raw.byteOffset,n*8)
 const pos=new Float32Array(3*n),norm=new Int16Array(3*n),uv=new Float32Array(2*n)
 for(let i=0;i<n;i++){
  for(let k=0;k<3;k++){
   pos[i*3+k]=src[i*8+k]/2048
   norm[i*3+k]=src[i*8+3+k]
  }
  for(let k=0;k<2;k++)uv[i*2+k]=src[i*8+6+k]/8192
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(pos,3))
 geo.setAttribute('normal',new T.BufferAttribute(norm,3,true))
 geo.setAttribute('uv',new T.BufferAttribute(uv,2))
 geo.setIndex(new T.BufferAttribute(new Uint32Array(raw.buffer,raw.byteOffset+n*16,(raw.length-n*16)/4),1))
 return geo
}
function texture(url,colorSpace){
 if(!url)return null
 const t=new T.TextureLoader().load(url)
 t.colorSpace=colorSpace;t.flipY=false;t.anisotropy=8
 t.wrapS=t.wrapT=T.RepeatWrapping
 return t
}
// Local stand-ins derived from the supplied textured airframes. Deform the
// vertices, keeping the original UVs, so the deck and VDU use the same hull.
function variant(id){
 const bomber=id===4,base=bomber?1:0
 const root=(templates[base]??=make(base)).clone(),model=root.children[0]
 root.name=names[id]
 const paint=texture(archive[id].albedo,T.SRGBColorSpace)
 const tall=bomber?1.06:.84,long=bomber?1.17:.77
 // Width, lift and sweep by distance from the centreline. The bomber's outer
 // wings rise, which also keeps its torpedoes off the deck.
 const shape=x=>{
  const a=Math.abs(x),outer=T.MathUtils.smoothstep(a,1.9,6.8)
  return bomber?[x*(1.42-.56*outer),T.MathUtils.smoothstep(a,4.6,7.6)*.5,-outer*1.45]:
   [x*(.77+.18*outer),outer*.45,-outer*3.1]
 }
 for(const part of model.children){
  part.geometry=part.geometry.clone()
  part.material=part.material.clone()
  // Each variant has its own paint, made by tools/paint_variants.py.
  part.material.map=paint
  const p=part.geometry.attributes.position,n=part.geometry.attributes.normal,v=new T.Vector3()
  for(let i=0;i<p.count;i++){
   const x=p.getX(i)+model.position.x,y=p.getY(i)+model.position.y,z=p.getZ(i)+model.position.z
   const [u,lift,back]=shape(x),[u2,lift2,back2]=shape(x+.01)
   p.setXYZ(i,u,y*tall+lift,z*long+back)
   // Carry the original normals through the same stretch. Recomputing them
   // turns panels whose triangles face inward black.
   v.fromBufferAttribute(n,i)
   v.set((v.x-v.y*(lift2-lift)*100/tall-v.z*(back2-back)*100/long)/((u2-u)*100),v.y/tall,v.z/long).normalize()
   n.setXYZ(i,v.x,v.y,v.z)
  }
 }
 model.position.set(0,0,0)
 const box=new T.Box3().setFromObject(model,true)
 root.userData.length=box.max.z-box.min.z;root.userData.height=box.max.y-box.min.y
 return root
}
function make(id){
 if(id===4||id===5)return variant(id)
 archive??=JSON.parse(new TextDecoder().decode(inflateSync(data)))
 const {parts,mats}=archive[id],materials={}
 for(const [key,{albedo,normal,color}] of Object.entries(mats)){
  const glass=key==='Glass'
  materials[key]=new T.MeshStandardMaterial({
   color:color||(glass?0x0b1626:0x151c29),map:texture(albedo,T.SRGBColorSpace),
   normalMap:texture(normal,T.NoColorSpace),side:T.DoubleSide,
   roughness:glass?.13:.61,metalness:glass?.65:.28
  })
 }
 materials[''].color.multiplyScalar(1.65)
 const root=new T.Group(),model=group(root)
 root.name=names[id]
 for(const part of parts)model.add(new T.Mesh(geometry(part),materials[part.mat]))
 if(id===2)for(const m of model.children)m.geometry.scale(.72,.72,.72)
 // Stop panels and thin plates that share a plane from flickering.
 model.children.forEach((m,i)=>separate(m,zfight.fighters[id]?.[i]))
 const bounds=new T.Box3().setFromObject(model,true)
 model.position.sub(bounds.getCenter(new T.Vector3()))
 root.userData.height=bounds.max.y-bounds.min.y
 root.userData.length=bounds.max.z-bounds.min.z
 archive[id]=null
 return root
}
// The plumes come from exhaust.js.
export function squadronCraft(parent,id){
 const craft=(templates[id]??=make(id)).clone()
 parent.add(craft)
 return craft
}
