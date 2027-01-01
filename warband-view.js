import {Group,Vector3} from 'three'
import {weapons} from './weapon-view.js'
import fighters from './Kilrathi-fighters.bin'
import capships from './Kilrathi-capships.bin'
import elite from './Kilrathi-elite.bin'
import {unpackWC2,wc2Mesh} from './wc2-models.js'
import {kilrathiDrive} from './exhaust.js'
import {jumpFlash} from './traffic-view.js'
import {kilrathi,warbands} from './warband.js'
import {battleShow} from './battle-show.js'
import {batter,marks} from './wrecks.js'

const rad=Math.PI/180
// These few appear in one mission each.
const reserve={strakha:3,bloodfang:1,ktithrak:1}
// Camera distance that frames a ship: its longest side, wings included.
export function raiderSpan(a){
 const {size}=model(a.type)
 return a.length/size[2]*Math.max(...size)
}
const model=type=>unpackWC2(kilrathi[type].elite?elite:kilrathi[type].capital?capships:fighters)[type]

// Everything else is fire and light: see battle-show.js.
const modelled=e=>e.torpedo||e.missile
export function warbandModels(scene,carrier){
 const pool={},flash=jumpFlash(scene),eye=new Vector3(),draw=weapons(scene)
 const show=battleShow(scene,{model,carrier})
 function create(type){
   const {capital,length}=kilrathi[type]
   const g=new Group(),packed=model(type),hull=wc2Mesh(packed,length)
   g.rotation.order='YXZ'
   // Every ship wears its own damage.
   const wear=marks(),own=m=>{
    const {onBeforeCompile,customProgramCacheKey}=m
    return batter(Object.assign(m.clone(),{onBeforeCompile,customProgramCacheKey}),wear,Math.max(...packed.size),capital)
   }
   hull.traverse(m=>{if(m.isMesh)m.material=Array.isArray(m.material)?m.material.map(own):own(m.material)})
   g.add(hull);scene.add(g);g.visible=false
   const drive=kilrathiDrive(hull,packed.engines,capital)
   return {g,hull,drive,wear}
 }
 const all=[]
 function add(type){
  const entry=create(type)
  all.push(entry)
  return entry
 }
 for(const [type,{capital}] of Object.entries(kilrathi))
  pool[type]=Array.from({length:reserve[type]??(capital?0:4)+Math.max(...warbands.map(group=>group.filter(k=>k===type).length))},()=>add(type))
 return {
  // Draw every hull once behind the startup screen, so that none stutters in.
  warm(on){for(const {g} of all){g.visible=on;g.traverse(m=>m.frustumCulled=!on)}},
  // Rounds so short that they come and go between two pictures.
  effect:show.effect,
  shake:show.shake,
  get struck(){return show.struck},
  sync(ships,time,camera,s,craft){
   show.update(s,craft,time)
   if(carrier)show.wear(s,carrier.wear)
   draw([s.raid,s.skirmish,s.range].flatMap(g=>g&&(g===s.range||g.system===s.system)?g.effects.filter(modelled):[]))
   for(const {g} of all)g.visible=false
   flash(ships.find(a=>a.jump))
   const used={}
   for(const a of ships){
    const n=used[a.type]=(used[a.type]??-1)+1
    if(a.gone)continue
    const {g,hull,drive,wear}=pool[a.type][n]??=add(a.type)
    g.visible=true
    g.position.set(a.x,a.y,a.z)
    g.rotation.set(a.pitch*rad,-a.h*rad,a.bank*rad)
    // Surface parts are finer than a pixel from afar.
    const near=!camera||eye.copy(camera.position).distanceTo(g.position)<a.length*30
    for(const part of hull.children)if(part.isMesh)part.visible=near
    show.wear(a,wear)
    drive(a,time)
   }
  }
 }
}
