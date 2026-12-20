// Measure physical meshes, excluding navigation lights, glows and contrails.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const code=require('esbuild').buildSync({stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three'
import {concordia} from './profiles.js'
import {deck} from './flight.js'
import {flagship} from './fleet.js'
import {squadronCraft} from './fighters.js'
function dimensions(root){
 const bounds=new T.Box3()
 root.updateMatrixWorld(true)
 root.traverse(m=>{
  if(!m.isMesh)return
  m.geometry.computeBoundingBox()
  bounds.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld))
 })
 return bounds.getSize(new T.Vector3())
}
window.measure=(()=>{
 const v=concordia,scene=new T.Scene()
 const ship=flagship(scene)
 const model=dimensions(ship.g)
 const rows=[]
 for(const id of [0,1,2,4,5]){
  const plane=squadronCraft(scene,id)
  plane.scale.setScalar(v.craftScale)
  const small=dimensions(plane)
  // Test along both rails up to the threshold at the hangar entrance.
  for(const side of [-1,1])for(const dx of [-small.x/2,0,small.x/2]){
   for(const y of [10-small.y/2,10+small.y/2]){
    const ray=new T.Raycaster(new T.Vector3(side*deck.x+dx,y,deck.front),new T.Vector3(0,0,1))
    const hit=ray.intersectObject(ship.hull)[0]
    if(!hit||hit.point.z<deck.aft-1)throw Error('Concordia rail obstruction '+JSON.stringify(hit?.point))
   }
  }
  rows.push({name:plane.name,length:model.z,fighter:small.z,ratio:model.z/small.z})
 }
 return rows
})()
`},loader:{'.bin':'binary'},bundle:true,write:false}).outputFiles[0].text
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage()
  await page.addScriptTag({content:code})
  const data=await page.evaluate(()=>window.measure)
  console.table(data)
  assert(data.every(row=>row.ratio>65))
 }finally{await browser.close()}
})()
