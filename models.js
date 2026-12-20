import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
export function group(parent,x=0,y=0,z=0){
 const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
}
const cache=new Map()
function mesh(g,geo,c,x,y,z){
 if(typeof c==='string'||typeof c==='number'){
 if(!cache.has(c))cache.set(c,typeof c==='string'?new T.MeshBasicMaterial({color:c}):new T.MeshStandardMaterial({color:c,roughness:.65,metalness:.27}))
 c=cache.get(c)
 }
 const m=new T.Mesh(geo,c);g.add(m);m.position.set(x,y,z);m.castShadow=m.receiveShadow=!c.isMeshBasicMaterial;return m
}
export const box=(g,c,x,y,z,w,h,l)=>mesh(g,new T.BoxGeometry(w,h,l),c,x,y,z)
export function tube(g,c,x,y,z,a,b,l,n=16){
 const m=mesh(g,new T.CylinderGeometry(a,b,l,n),c,x,y,z);m.rotation.x=Math.PI/2;return m
}
export function hull(g,c,x,y,sections){
 let verts=[],idx=[]
 sections.forEach(([z,w,h,dy=0],i)=>{
 for(const [a,b] of [[-.73,1],[-1,.48],[-1,-.48],[-.73,-1],[.73,-1],[1,-.48],[1,.48],[.73,1]])verts.push(w*a,h*b+dy,z)
 let k=i*8
 for(let j=0;j<8;j++){
 let a=k+j,b=k+(j+1)%8
 if(i)idx.push(a-8,b-8,b,b,a,a-8)
 if(j>0&&j<7){
 if(!i)idx.push(k,b,a)
 if(i===sections.length-1)idx.push(k,a,b)
 }
 }
 })
 const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(verts,3)).setIndex(idx).toNonIndexed()
 geo.computeVertexNormals();return mesh(g,geo,c,x,y,0)
}
export function batch(g){
 let bins=new Map()
 for(const m of [...g.children]){
 if(!m.isMesh)continue
 m.updateMatrix()
 const geo=(m.geometry.index?m.geometry.toNonIndexed():m.geometry).applyMatrix4(m.matrix)
 if(!m.material.map)geo.deleteAttribute('uv')
 if(!bins.has(m.material))bins.set(m.material,[])
 bins.get(m.material).push(geo);g.remove(m)
 }
 for(const [c,arr] of bins)mesh(g,mergeGeometries(arr),c,0,0,0)
}
function texture(w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 draw(canvas.getContext('2d'));let tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;return tex
}
const halo=texture(128,128,c=>{
 let grad=c.createRadialGradient(64,64,0,64,64,64)
 for(const [r,a] of [[0,1],[.09,.75],[.28,.25],[.6,.06],[1,0]])grad.addColorStop(r,'rgba(255,255,255,'+a+')')
 c.fillStyle=grad;c.fillRect(0,0,128,128)
})
export function glow(g,x,y,z,size,color){
 const s=new T.Sprite(new T.SpriteMaterial({map:halo,color,blending:T.AdditiveBlending,depthWrite:false,transparent:true}))
 g.add(s);s.position.set(x,y,z);s.scale.setScalar(size);return s
}
