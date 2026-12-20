// Render the same officer at three points in a transmission, offline.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const code=require('esbuild').buildSync({stdin:{resolveDir:process.cwd(),contents:`
 import * as T from 'three'
 import {headsReady} from './heads.js'
 import {bust,studio,officer} from './officers.js'
 import {createVoices} from './voices.js'
 import {traffic} from './instruments.js'
 import {articulation,transmission} from './comm-video.js'
 window.draw=async()=>{
  await headsReady
  const renderer=new T.WebGLRenderer({antialias:true})
  renderer.setSize(300,300)
  const camera=new T.PerspectiveCamera(20,1,.01,2)
  camera.position.set(-.08,.06,-.73);camera.lookAt(0,.067,0)
  const scene=studio(),canvas=document.createElement('canvas'),c=canvas.getContext('2d')
  canvas.width=900;canvas.height=1200;document.body.append(canvas)
  for(const [row,name] of ['Edmond','Angel','Iqbal','Hobbes'].entries()){
   const root=new T.Group(),pose=bust(root,name)
   scene.add(root)
   const frames=[]
   for(const [col,word] of ['mmm','aaa','ooo'].entries()){
    const mouth=articulation(transmission(name,word,.09))
    pose(1,false,mouth)
    renderer.render(scene,camera)
    c.drawImage(renderer.domElement,col*300,row*300)
    frames.push(c.getImageData(col*300+96,row*300+160,108,90).data)
   }
   if(frames.slice(1).some(frame=>frame.filter((v,i)=>Math.abs(v-frames[0][i])>10).length<300))
    throw Error(name+' mouth did not move')
   scene.remove(root)
  }
  const bridge=new T.Group(),update=[2,3].map(i=>officer(bridge,i))
  const jaw=name=>bridge.getObjectByName(name).children[0].morphTargetInfluences[1]
  const ctx=new AudioContext(),voices=createVoices(ctx)
  await ctx.resume()
  voices.say('Major Edmond','You are cleared to land.')
  const tick=()=>update.forEach(step=>step(1,{since:0},null,false))
  let peak=0
  for(let i=0;i<65;i++){
   await new Promise(resolve=>setTimeout(resolve,20))
   tick()
   if(jaw('Angel'))throw Error('Silent officer moved her jaw')
   if(jaw('Edmond')>peak){
    peak=jaw('Edmond')
    if(traffic({ops:{history:[]}},[],120)?.who!=='Edmond')throw Error('Portrait and bridge disagree')
   }
  }
  voices.stop();tick()
  if(peak<.25||jaw('Edmond'))throw Error('Officer failed to speak or stop')
  await ctx.close()
 }
`},loader:{'.bin':'binary'},bundle:true,write:false}).outputFiles[0].text
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
 try{
  const page=await browser.newPage(),errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.context().setOffline(true)
  await page.addScriptTag({content:code})
  await page.evaluate(()=>window.draw())
  assert.deepEqual(errors,[])
  if(process.argv[2])await page.locator('canvas').screenshot({path:process.argv[2]})
  console.log('Speech poses checked')
 }finally{await browser.close()}
})()
