import * as T from 'three'
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js'
import fs from 'node:fs'
const f=fs.readFileSync(process.argv[2]||'node_modules/Concordia-final.fbx')
const g=new FBXLoader().parse(f.buffer.slice(f.byteOffset,f.byteOffset+f.length),'')
g.updateMatrixWorld()

import {deflateRawSync} from 'node:zlib'

// Flatten the FBX hierarchy in ship coordinates. Preserve split normals and
// winding on mirrored parts. Each corner is 3x int16, 3x int8 and a paint ID.
const hull=[],windows=[]
g.traverse(m=>{
 if(!m.isMesh)return
 const geo=m.geometry.clone().applyMatrix4(m.matrixWorld)
 const {position:p,normal:n}=geo.attributes
 if(geo.index||!n||p.count%3)throw Error('Unexpected mesh '+m.name)
 const order=m.matrixWorld.determinant()<0?[0,2,1]:[0,1,2]
 const buf=Buffer.alloc(p.count*10)
 let offset=0
 for(let i=0;i<p.count;i+=3){
  const mean=k=>(p[k](i)+p[k](i+1)+p[k](i+2))/3
  const x=Math.abs(mean('getX')),y=mean('getY'),z=mean('getZ')
  let paint=0
  if(m.name==='Main-Hull001'){
   if(z<-177&&x>85)paint=2
   else if(z<-315&&y>16)paint=1
   else if(z<-290&&x<40)paint=3
   else if(z<-65&&z>-130&&y>38)paint=4
   else if(z>175&&x>60&&y>0)paint=2
   else if(y<-34)paint=3
  }else if(m.name.startsWith('Engines'))paint=3
  else if(m.name==='Forcefields')paint=5
  else paint=4
  for(const j of order){
   const k=i+j
   for(const v of [-p.getX(k),p.getY(k),-p.getZ(k)])offset=buf.writeInt16LE(Math.round(v*64),offset)
   for(const v of [-n.getX(k),n.getY(k),-n.getZ(k)])offset=buf.writeInt8(Math.round(v*127),offset)
   buf[offset++]=paint
  }
 }
 ;(m.name==='Windows'?windows:hull).push(buf)
})
const count=Buffer.alloc(4)
count.writeUInt32LE(Buffer.concat(hull).length/10)
const data=deflateRawSync(Buffer.concat([count,...hull,...windows]),{level:9})
fs.writeFileSync('Concordia.bin',data)
console.log(count.readUInt32LE()/3,'hull triangles,',data.length,'bytes')
