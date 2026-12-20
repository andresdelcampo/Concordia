import {PointLight} from 'three'
import {group} from './models.js'
import {jumpGate,jumpPhase} from './jump-view.js'
import {escortDrive,transportDrive} from './exhaust.js'
import {reliefLength} from './traffic.js'
import capships from './Capships.bin'
import {stationInterior} from './station-deck.js'
import {stationYaw} from './station-flight.js'
import transports from './Transports.bin'
import {unpackWC2,wc2Mesh,transportMesh} from './wc2-models.js'

let library
// Origin's WC2 Clydesdale transport and Confederation space station.
const model=name=>(library??=unpackWC2(transports))[name]
function place(g,name,length){
 const mesh=wc2Mesh(model(name),length)
 g.add(mesh);return mesh
}
function terminal(scene){
 // A Star Base is 1,200 m against Concordia's 855 m: 610 units across.
 const {size}=model('station')
 const g=group(scene),hub=place(g,'station',610*size[2]/size[0])
 const deck=stationInterior(g)
 return {g,animate:(t,a,visit,craft)=>{hub.rotation.y=stationYaw(t);deck(t,visit,craft)}}
}
// Clydesdale-class transports fly every civilian lane: freighter, tender,
// courier and the port's auxiliary.
function transport(scene,length,number){
 const g=group(scene)
 const hull=transportMesh(model('clydesdale'),length,number)
 g.add(hull)
 const drive=transportDrive(hull,model('clydesdale').engines)
 return {g,animate:(t,a)=>drive(a,t)}
}
export const cameraDistances=[1730,174,128,79,415,120]
// A convoy jump: the same star, streams and hull light as Concordia's own,
// scaled to the transport. See traffic.js jumpAt for the surge.
export function jumpFlash(scene){
 const {gate,draw}=jumpGate()
 // Lit from startup so the jump never changes the light count.
 const light=new PointLight(0x78dfff,0,950,2)
 scene.add(gate,light)
 return a=>{
  const j=a?.jump
  gate.visible=!!j
  if(!j){light.intensity=0;return}
  const {t,peak}=jumpPhase(j.p)
  gate.position.set(j.gate.x,j.gate.y,j.gate.z)
  gate.rotation.y=-a.h*Math.PI/180
  gate.scale.setScalar(j.size)
  draw(t,peak)
  light.position.copy(gate.position)
  light.distance=950*j.size*1.6
  light.intensity=t*t*2400000*j.size*j.size
 }
}
export function trafficModels(scene){
 // Keep the Waterloo hull and its engine outlets in the same model frame.
 const cruiser=unpackWC2(capships).waterloo
 const hull=wc2Mesh(cruiser,reliefLength)
 scene.add(hull)
 const drive=escortDrive(hull,true,cruiser.engines)
 const relief={g:hull,animate:(t,a)=>drive(a,t)}
 const models=[terminal(scene),transport(scene,122,82),transport(scene,110,83),transport(scene,64,84),relief,transport(scene,104,85)]
 const sizes=models.map(({g})=>g.scale.x),flashes=models.map((m,i)=>i===1||i===2||i>=4?jumpFlash(scene):()=>{})
 return (ships,t,visit,craft)=>{
  models.forEach(({g,animate},i)=>{
   const a=ships[i]
   flashes[i](a)
   g.visible=!!a&&!a.gone
   if(!g.visible)return
   g.position.set(a.x,a.y,a.z);g.rotation.y=-a.h*Math.PI/180
   g.scale.setScalar(sizes[i])
   animate?.(t,a,visit,craft)
  })
 }
}
