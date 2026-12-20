const fs=require('node:fs')
const {chromium}=require('playwright-core')
const code=require('esbuild').buildSync({stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three'
import {watchroom} from './watchroom.js'
import {studio} from './officers.js'
import {headsReady,watch} from './heads.js'
import {fresh,complement} from './sim.js'
import {direct} from './director.js'
import {flagship} from './fleet.js'
const scene=studio(),room=watchroom(scene),cam=new T.PerspectiveCamera(37,1.8,.045,10)
flagship(scene).g.position.set(0,-26,-29)
const r=new T.WebGLRenderer({antialias:true})
r.setSize(432,240)
const w=fresh(),s=w.ships[0],craft=complement(w,s.id)
const c=document.createElement('canvas');c.width=864;c.height=720
function visible(head){
 for(let node=head;node;node=node.parent)if(!node.visible)return false
 return true
}
window.checkGlides=()=>{
 const chair=new T.Quaternion().setFromEuler(new T.Euler(-.085,0,0))
 for(const aspect of [4/3,16/9,21/9]){
  cam.aspect=aspect
  for(const [i,name] of watch.entries()){
   const head=room.g.getObjectByName(name)
   const pose=room.frame(cam,i,64/1080)
   for(let j=0;j<=80;j++){
    const f=1-Math.abs(j-40)/40
    cam.position.copy(pose.position).multiplyScalar(f)
    cam.quaternion.slerpQuaternions(chair,pose.quaternion,f)
    cam.near=T.MathUtils.lerp(.045,pose.near,f)
    room.frameCrew(cam)
    if(!head||f===0&&!visible(head)||f===1&&visible(head))throw Error(name+' glide '+j)
    if(visible(head)){
     const center=head.localToWorld(new T.Vector3(0,.07,0))
     if(-cam.worldToLocal(center).z<cam.near+.04)throw Error(name+' clipped at '+j)
    }
   }
  }
 }
}
const wing=craft.map(()=>new T.Group())
function directorFrame(i,t,incident=false){
 const age=incident?[0,0,4,8,0,0][i]+t:t
 s.ops.incident=incident?{slot:0,start:0,since:0}:null
 craft[0].mode=incident&&i<4?'patrol':'bay'
 craft[0].fault=incident&&i===4?'inspection':null
 s.command.log=[{role:s.ops.officers[i].role,text:'Test',air:Math.round((age-t)*60)}]
 const cut=direct(s,craft,wing,()=>age,cam,(x,y,z)=>new T.Vector3(x,y-26,z-29))
 if(!cut.bridge)throw Error('Missing Director bridge cut for '+watch[i])
 room.update(s,craft,age,null)
 room.frameCrew(cam)
 cam.updateProjectionMatrix()
}
// Project the actual head, hair and headset. A single enclosing box has
// empty corners that can cross the frame when the officer turns.
window.checkDirector=()=>{
 const aspects=[4/3,16/9,21/9]
 cam.near=.045
 let clearance=1,frames=0
 for(const [i,name] of watch.entries()){
  const head=room.g.getObjectByName(name).parent
  head.updateWorldMatrix(true,true)
  const inverse=head.matrixWorld.clone().invert(),points=[]
  head.traverse(m=>{
   if(!m.isMesh)return
   const local=new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld)
   const pos=m.geometry.attributes.position
   for(let j=0;j<pos.count;j++)points.push(new T.Vector3().fromBufferAttribute(pos,j).applyMatrix4(local))
  })
  for(const incident of i<2?[false]:[false,true]){
   for(let tick=0;tick<240;tick+=3){
    const t=tick/60
    for(const aspect of aspects){
     cam.aspect=aspect
     directorFrame(i,t,incident)
     if(!visible(head))throw Error(name+' hidden at '+t)
     head.updateWorldMatrix(true,false)
     const view=new T.Matrix4().multiplyMatrices(cam.matrixWorldInverse,head.matrixWorld)
     const clip=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,view)
     const box=new T.Box3(),v=new T.Vector3()
     for(const point of points)box.expandByPoint(v.copy(point).applyMatrix4(clip))
     const margin=Math.min(1-box.max.x,1+box.min.x,1-box.max.y,1+box.min.y)/2
     if(!(margin>.15&&box.min.z>-1&&box.max.z<1))throw Error(name+' outside safe area at '+t+' aspect '+aspect+JSON.stringify({box,incident}))
     clearance=Math.min(clearance,margin)
     frames++
    }
   }
  }
 }
 return {frames,clearance}
}
window.go=async ({t,incident=false,terminal=false})=>{
 await headsReady
 s.model=1
 for(let i=0;i<6;i++){
  if(!terminal)directorFrame(i,t,incident&&i>=2)
  else{
   const pose=room.frame(cam,i,64/1080)
   cam.position.copy(pose.position);cam.quaternion.copy(pose.quaternion)
   cam.near=pose.near;cam.fov=pose.fov
  }
  room.frameCrew(cam)
  const head=room.g.getObjectByName(watch[i])
  if(!head||visible(head)===terminal)throw Error(watch[i]+' visibility at '+t)
  cam.updateProjectionMatrix();r.render(scene,cam)
  c.getContext('2d').drawImage(r.domElement,i%2*432,Math.floor(i/2)*240)
 }
 return c.toDataURL('image/jpeg',.92)
}
`},bundle:true,loader:{'.bin':'binary'},write:false}).outputFiles[0].text
;(async()=>{
 fs.mkdirSync('test-pictures',{recursive:true})
 const b=await chromium.launch({channel:'chrome'})
 try{
  const p=await b.newPage();p.on('pageerror',console.error)
  await p.addScriptTag({content:code})
  for(const shot of [{t:0},{t:2},{t:3.99},{t:0,incident:true},{t:3.99,incident:true},{t:5,terminal:true}]){
   const name=(shot.incident?'incident-':'')+shot.t
   const data=await p.evaluate(shot=>go(shot),shot)
   fs.writeFileSync('test-pictures/speakers-'+name+'.jpg',Buffer.from(data.split(',')[1],'base64'))
  }
  await p.evaluate(()=>checkGlides())
  console.log(await p.evaluate(()=>checkDirector()))
 }finally{await b.close()}
})()
