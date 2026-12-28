import {Group,Vector3} from 'three'
import fighters from './Kilrathi-fighters.bin'
import capships from './Kilrathi-capships.bin'
import {unpackWC2,wc2Mesh} from './wc2-models.js'
import {kilrathiDrive} from './exhaust.js'
import {jumpFlash} from './traffic-view.js'
import {kilrathi} from './warband.js'

const rad=Math.PI/180
// Camera distance that frames a ship: its longest side, wings included.
export function raiderSpan(a){
 const {size}=model(a.type)
 return a.length/size[2]*Math.max(...size)
}
const model=type=>unpackWC2(kilrathi[type].capital?capships:fighters)[type]

// Origin's Kilrathi hulls (tools/pack-kilrathi.py). One capital ship of each
// class and one pair of each fighter cover every warband.
export function warbandModels(scene){
 const pool={},flash=jumpFlash(scene),eye=new Vector3()
 for(const [type,{capital,length}] of Object.entries(kilrathi))
  pool[type]=Array.from({length:capital?1:2},()=>{
   const g=new Group(),packed=model(type),hull=wc2Mesh(packed,length)
   g.rotation.order='YXZ'
   g.add(hull);scene.add(g);g.visible=false
   const drive=kilrathiDrive(hull,packed.engines,capital)
   return {g,hull,drive}
  })
 const all=Object.values(pool).flat()
 return {
  // Draw every hull once behind the startup screen, so that none stutters in.
  warm(on){for(const {g} of all){g.visible=on;g.traverse(m=>m.frustumCulled=!on)}},
  sync(ships,time,camera){
   for(const {g} of all)g.visible=false
   flash(ships[0])
   const used={}
   for(const a of ships){
    const n=used[a.type]=(used[a.type]??-1)+1
    if(a.gone)continue
    const {g,hull,drive}=pool[a.type][n]
    g.visible=true
    g.position.set(a.x,a.y,a.z)
    g.rotation.set(a.pitch*rad,-a.h*rad,a.bank*rad)
    // Surface parts are finer than a pixel from afar.
    const near=!camera||eye.copy(camera.position).distanceTo(g.position)<a.length*30
    for(const part of hull.children)if(part.isMesh)part.visible=near
    drive(a,time)
   }
  }
 }
}
