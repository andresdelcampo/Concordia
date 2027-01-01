import * as T from 'three'
import {castaway,adrift} from './war.js'

// A pilot adrift in the ejection seat, the yellow distress beacon of WC2's
// radar, and the tractor beam from the Broadsword's rear turret.
const back=new T.Vector3(0,.9,6.5)
const ease=u=>u*u*(3-2*u)
const from=new T.Vector3(),tail=new T.Vector3()
// The gunner has the pilot until the beam has closed the distance.
export function podAt(s,wing,out=new T.Vector3()){
 const p=castaway(s)
 if(!p)return null
 out.set(p.x,p.y,p.z)
 if(p.team!=null){
  const plane=wing[p.team*2]
  out.lerp(plane.localToWorld(tail.copy(back)),ease(Math.min(1,p.reel)))
 }
 return out
}
export function rescueView(scene){
 const g=new T.Group(),seat=new T.Group(),metal=new T.MeshStandardMaterial({color:0x59616a,roughness:.55,metalness:.5})
 const suit=new T.MeshStandardMaterial({color:0xb9552b,roughness:.85}),white=new T.MeshStandardMaterial({color:0xd8dcda,roughness:.35})
 const visor=new T.MeshStandardMaterial({color:0x141d27,roughness:.1,metalness:.6})
 const add=(shape,material,x,y,z,rx=0,rz=0)=>{const m=new T.Mesh(shape,material);m.position.set(x,y,z);m.rotation.set(rx,0,rz);seat.add(m);return m}
 add(new T.BoxGeometry(.34,.62,.09),metal,0,.02,.15)
 add(new T.BoxGeometry(.34,.08,.34),metal,0,-.27,-.02)
 add(new T.BoxGeometry(.24,.14,.1),metal,0,.38,.15)
 for(const x of [-.19,.19])add(new T.CylinderGeometry(.025,.025,.74,8),metal,x,.02,.19)
 add(new T.CapsuleGeometry(.115,.22,4,12),suit,0,-.02,.02)
 add(new T.SphereGeometry(.105,18,14),white,0,.29,0)
 add(new T.SphereGeometry(.088,18,14),visor,0,.285,-.035)
 for(const x of [-1,1]){
  add(new T.CapsuleGeometry(.042,.2,4,8),suit,x*.155,-.03,-.03,.55,x*.2)
  add(new T.CapsuleGeometry(.04,.17,4,8),suit,x*.12,-.15,-.17,1.5,x*.1)
  add(new T.CapsuleGeometry(.055,.2,4,8),suit,x*.075,-.19,-.14,1.35)
  add(new T.CapsuleGeometry(.05,.2,4,8),suit,x*.085,-.34,-.29,.25)
  add(new T.BoxGeometry(.075,.06,.14),metal,x*.085,-.49,-.33)
 }
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64
 const c=canvas.getContext('2d'),glow=c.createRadialGradient(32,32,0,32,32,32)
 glow.addColorStop(0,'#fff');glow.addColorStop(.18,'#ffe15acc');glow.addColorStop(1,'#ffb40000')
 c.fillStyle=glow;c.fillRect(0,0,64,64)
 const lamp=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
 lamp.position.set(0,.5,.16)
 g.add(seat);seat.add(lamp)
 // Bands of light run down the beam towards the turret.
 const stripes=document.createElement('canvas');stripes.width=4;stripes.height=64
 const d=stripes.getContext('2d'),band=d.createLinearGradient(0,0,0,64)
 band.addColorStop(0,'#333');band.addColorStop(.5,'#fff');band.addColorStop(1,'#333')
 d.fillStyle=band;d.fillRect(0,0,4,64)
 const map=new T.CanvasTexture(stripes);map.wrapT=T.RepeatWrapping
 const beam=new T.Mesh(new T.CylinderGeometry(.62,.07,1,28,1,true).translate(0,.5,0),
  new T.MeshBasicMaterial({color:0x66c8ff,map,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false}))
 scene.add(g,beam)
 g.visible=beam.visible=false
 const up=new T.Vector3(0,1,0),along=new T.Vector3()
 return (s,wing,camera,time)=>{
  const p=castaway(s)
  g.visible=!!p;beam.visible=p?.team!=null
  if(!p)return
  podAt(s,wing,g.position)
  // A slow tumble that the beam steadies.
  const calm=1-ease(Math.min(1,p.reel*2))
  seat.rotation.set(.5*calm*Math.sin(time*.31),time*.22*(p.reel?0:1),.6*calm*Math.sin(time*.23))
  const flash=Math.max(0,1-(time%1.2)/.3),far=camera.position.distanceTo(g.position)
  lamp.scale.setScalar((.12+flash)*Math.max(.35,far*.022))
  if(!beam.visible)return
  wing[p.team*2].localToWorld(from.copy(back))
  along.copy(g.position).sub(from)
  const length=along.length()
  beam.position.copy(from)
  beam.quaternion.setFromUnitVectors(up,along.normalize())
  const width=Math.min(1,.35+length/30)
  beam.scale.set(width,Math.max(.01,length),width)
  map.repeat.y=Math.max(1,length/9);map.offset.y=time*1.6%1
 }
}
// Out at the beacon, and then down the beam with the Broadsword at the far end.
export function rescueShot(s,r,wing,time,shot){
 const pod=podAt(s,wing),op=adrift(s)
 if(!pod||!op)return null
 const i=r.team*2,plane=wing[i].position
 const back=pod.clone().sub(plane)
 const far=back.length()
 back.normalize()
 const side=new T.Vector3(-back.z,0,back.x).normalize()
 if(r.scan){
  const eye=pod.clone().addScaledVector(back,4.2).addScaledVector(side,2.1-.7*r.scan/480).add(new T.Vector3(0,.6,0))
  shot(eye,pod.clone().lerp(plane,Math.min(.4,1.2/far)),46)
  return {focus:i,escort:'Tractor beam  ·  '+Math.floor(r.scan/4.8)+'%'}
 }
 const t=time()-r.start/60
 if(t%12<5)return null
 const angle=t*.07
 shot(pod.clone().add(new T.Vector3(Math.sin(angle)*2.6,.35,Math.cos(angle)*2.6)),pod,36)
 const left=Math.max(0,Math.ceil((op.until-s.sectorTick)/60))
 return {focus:i,escort:'Distress beacon  ·  Life support '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0')}
}
