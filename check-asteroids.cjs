const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const code=require('esbuild').buildSync({stdin:{resolveDir:process.cwd(),contents:`
 import * as T from 'three'
 import {asteroidField} from './asteroids.js'
 import {cinema} from './cinema.js'
 let seed=38
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<3189;i++)random()
 const field=asteroidField(random)
 const renderer=new T.WebGLRenderer({antialias:true})
 renderer.setSize(960,640)
 document.body.append(renderer.domElement)
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-4.8,4.8,3.2,-3.2,.1,20)
 camera.position.z=8
 scene.background=new T.Color(0x040611)
 const sun=new T.DirectionalLight(0xfff0de,5.9),rim=new T.DirectionalLight(0xaacbff,1.42)
 sun.position.set(-495,292,236)
 rim.position.set(6,1.25,2)
 scene.add(sun,rim,new T.HemisphereLight(0x9db6df,0x5c6478,.56))
 const models=new Map()
 let count=0,triangles=0
 for(const mesh of field.children){
  count+=mesh.count
  triangles+=mesh.count*mesh.geometry.index.count/3
  models.set(mesh.geometry.name,mesh)
 }
 Array.from(models.values()).forEach(({geometry,material},i)=>{
  const rock=new T.Mesh(geometry,material)
  rock.position.set(3.2*(i%3-1),i<3?1.6:-1.6,0)
  rock.rotation.set(.22,.38,-.24)
  rock.scale.setScalar(.91)
  scene.add(rock)
 })
 cinema(renderer)(scene,camera)
 const lens=new T.PerspectiveCamera(44,1,.28,30000)
 field.rotation.y=1.17
 field.updateDetail(lens)
 const active=()=>field.children.reduce((sum,m)=>sum+m.count,0)
 const normal=field.children.reduce((sum,m)=>sum+m.count*m.geometry.index.count/3,0)
 const sample=new T.Matrix4()
 field.children[0].getMatrixAt(0,sample)
 lens.position.setFromMatrixPosition(sample).applyMatrix4(field.matrixWorld)
 field.updateDetail(lens)
 window.stats={count,triangles,models:models.size,normal,after:active(),close:field.children[1].count}
`},bundle:true,write:false}).outputFiles[0].text
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:960,height:640}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.context().setOffline(true)
  await page.setContent('<body style="margin:0">')
  await page.addScriptTag({content:code})
  const stats=await page.evaluate(()=>window.stats)
  console.log(stats,errors)
  assert.equal(stats.count,300)
  assert.equal(stats.models,6)
  assert.equal(stats.after,300)
  assert.ok(stats.close>0)
  await page.screenshot({path:'test-pictures/asteroids.png'})
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForSelector('#startup',{state:'hidden',timeout:60000})
  await page.keyboard.press('4')
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
