import {Vector3,Group,Mesh,MeshStandardMaterial,LatheGeometry,BoxGeometry,Vector2,
 ConeGeometry,MeshBasicMaterial,AdditiveBlending} from 'three'

// Torpedoes and missiles are solid things. Every other round, and all the fire
// and smoke, is drawn by battle-show.js.

// A heavy anti-ship torpedo, nose along +Z: pale casing, red warhead,
// dark guidance band, four tail fins and a nozzle. About five metres long.
const casing=[[0,2.6],[.13,2.52],[.27,2.25],[.36,1.8],[.38,1.35]]
function torpedoModel(){
 const g=new Group(),part=(geometry,color,extra)=>{
  const m=new Mesh(geometry,new MeshStandardMaterial({color,metalness:.35,roughness:.5,...extra}))
  g.add(m)
  return m
 }
 const lathe=(points,color,extra)=>part(new LatheGeometry(points.map(([r,z])=>new Vector2(r,z)).reverse(),20),color,extra).rotation.x=Math.PI/2
 lathe(casing,0xa3221a)
 lathe([[.38,1.35],[.395,1.33],[.395,1.12],[.38,1.1]],0x24262c)
 lathe([[.38,1.1],[.38,-1.55]],0xb9bdc4)
 lathe([[.395,-.35],[.4,-.37],[.4,-.63],[.395,-.65]],0xd9a520)
 lathe([[.38,-1.55],[.31,-2.05],[.34,-2.3],[.27,-2.3]],0x3a3d45)
 lathe([[.29,-2.22],[0,-2.12]],0xffb050,{emissive:0xff8a30,emissiveIntensity:3,side:2})
 for(let i=0;i<4;i++){
  const fin=part(new BoxGeometry(.05,.62,.85),0x7d2620)
  const a=Math.PI/4+i*Math.PI/2
  fin.position.set(-Math.sin(a)*.62,Math.cos(a)*.62,-1.6)
  fin.rotation.z=a
 }
 // Nested cones of burning gas, hottest in the middle.
 g.plume=new Group()
 g.plume.position.z=-2.25
 for(const [r,length,color,opacity] of [[.31,6.5,0xff4a12,.3],[.23,4.2,0xff8a30,.5],[.13,2.4,0xfff0c0,.9]]){
  const m=new Mesh(new ConeGeometry(r,length,18,1,true),new MeshBasicMaterial({color,opacity,transparent:true,blending:AdditiveBlending,depthWrite:false,side:2}))
  m.rotation.x=-Math.PI/2
  m.position.z=-length/2
  g.plume.add(m)
 }
 g.add(g.plume)
 return g
}

// A dogfight missile, about three metres: slim white body, long strakes, a dark
// seeker head and one hot motor.
const heads={HS:0x1a1c22,IR:0x3a1f5c,DF:0x8c8f96,FF:0x1f5c3a}
function missileModel(kind,enemy){
 const g=new Group(),part=(geometry,color,extra)=>{
  const m=new Mesh(geometry,new MeshStandardMaterial({color,metalness:.3,roughness:.45,...extra}))
  g.add(m)
  return m
 }
 const lathe=(points,color,extra)=>part(new LatheGeometry(points.map(([r,z])=>new Vector2(r,z)).reverse(),14),color,extra).rotation.x=Math.PI/2
 lathe([[0,1.5],[.06,1.44],[.11,1.25],[.13,1.05]],heads[kind]??heads.HS,{roughness:.2})
 lathe([[.13,1.05],[.13,-1.1],[.1,-1.4]],enemy?0x9a6a3c:0xd9dce2)
 lathe([[.136,.5],[.136,.36]],enemy?0x7a1410:0xc23a20)
 lathe([[.095,-1.38],[0,-1.3]],0xffc070,{emissive:0xffa040,emissiveIntensity:5,side:2})
 for(let i=0;i<4;i++){
  const a=Math.PI/4+i*Math.PI/2
  for(const [out,tall,long,z] of [[.25,.26,.5,-1.05],[.17,.1,1,-.1]]){
   const fin=part(new BoxGeometry(.025,tall,long),enemy?0x5c1a14:0x8b9099)
   fin.position.set(-Math.sin(a)*out,Math.cos(a)*out,z);fin.rotation.z=a
  }
 }
 g.plume=new Group()
 g.plume.position.z=-1.4
 for(const [r,length,color,opacity] of [[.14,3.6,0xff7a26,.4],[.085,2.2,0xffd9a0,.9]]){
  const m=new Mesh(new ConeGeometry(r,length,12,1,true),new MeshBasicMaterial({color,opacity,transparent:true,blending:AdditiveBlending,depthWrite:false,side:2}))
  m.rotation.x=-Math.PI/2;m.position.z=-length/2
  g.plume.add(m)
 }
 g.add(g.plume)
 return g
}

export function weapons(scene){
 const pools={},start=new Vector3(),end=new Vector3()
 return effects=>{
  const used={}
  for(const list of Object.values(pools))for(const g of list)g.visible=false
  const take=(key,make)=>{
   const n=used[key]=(used[key]??-1)+1,list=pools[key]??=[]
   if(!list[n])scene.add(list[n]=make())
   list[n].visible=true
   return list[n]
  }
  for(const e of effects){
   if(e.missile){
    const g=take(e.missile+!!e.enemy,()=>missileModel(e.missile,e.enemy))
    g.position.fromArray(e.to);g.lookAt(end.fromArray(e.v).add(g.position))
    g.rotateZ(e.life*.05)
    g.plume.scale.set(1,1,1+.25*Math.sin(e.life*4.7))
   }else{
    const g=take('torpedo',torpedoModel),burn=1+.14*Math.sin(e.life*2.3)
    g.position.copy(start.fromArray(e.from).lerp(end.fromArray(e.to),1-e.life/(e.duration??12)));g.lookAt(end)
    g.plume.scale.set(burn,burn,.85+.3*burn+.1*Math.sin(e.life*5.1))
   }
  }
 }
}
