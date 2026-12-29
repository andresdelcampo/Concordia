import {Group,Vector3} from 'three'
import {weapons} from './weapon-view.js'
import fighters from './Kilrathi-fighters.bin'
import capships from './Kilrathi-capships.bin'
import {unpackWC2,wc2Mesh} from './wc2-models.js'
import {kilrathiDrive} from './exhaust.js'
import {jumpFlash} from './traffic-view.js'
import {kilrathi,warbands} from './warband.js'

const rad=Math.PI/180
// Camera distance that frames a ship: its longest side, wings included.
export function raiderSpan(a){
 const {size}=model(a.type)
 return a.length/size[2]*Math.max(...size)
}
const model=type=>unpackWC2(kilrathi[type].capital?capships:fighters)[type]

export function warbandModels(scene){
 const pool={},flash=jumpFlash(scene),eye=new Vector3(),draw=weapons(scene)
 function create(type){
   const {capital,length}=kilrathi[type]
   const g=new Group(),packed=model(type),hull=wc2Mesh(packed,length)
   g.rotation.order='YXZ'
   g.add(hull);scene.add(g);g.visible=false
   const drive=kilrathiDrive(hull,packed.engines,capital)
   return {g,hull,drive}
 }
 const all=[]
 function add(type){
  const entry=create(type)
  all.push(entry)
  return entry
 }
 for(const [type,{capital}] of Object.entries(kilrathi))
  pool[type]=Array.from({length:(capital?0:4)+Math.max(...warbands.map(group=>group.filter(k=>k===type).length))},()=>add(type))
 return {
  // Draw every hull once behind the startup screen, so that none stutters in.
  warm(on){for(const {g} of all){g.visible=on;g.traverse(m=>m.frustumCulled=!on)}},
  sync(ships,time,camera,effects=[]){
   draw(effects,camera)
   for(const {g} of all)g.visible=false
   flash(ships.find(a=>a.jump))
   const used={}
   for(const a of ships){
    const n=used[a.type]=(used[a.type]??-1)+1
    const wreck=a.destroyed&&effects.find(e=>e.blast&&e.name===a.name&&e.life>e.duration*.72)
    if(a.gone&&!wreck)continue
    const {g,hull,drive}=pool[a.type][n]??=add(a.type)
    g.visible=true
    g.position.set(a.x,a.y,a.z)
    const tumble=wreck?1-wreck.life/wreck.duration:0
    g.rotation.set(a.pitch*rad+tumble,-a.h*rad,a.bank*rad+3*tumble)
    // Surface parts are finer than a pixel from afar.
    const near=!camera||eye.copy(camera.position).distanceTo(g.position)<a.length*30
    for(const part of hull.children)if(part.isMesh)part.visible=near
    drive(a,time)
   }
  }
 }
}
