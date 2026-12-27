// Offline cast sheet, using the same rig and textures as the bridge and deck.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const code=require('esbuild').buildSync({stdin:{resolveDir:process.cwd(),contents:`
 import * as T from 'three'
 import {watch,headsReady} from './heads.js'
 import {bust,studio} from './officers.js'
 import {pilots} from './campaign.js'
 import {fresh,complement} from './sim.js'
 import {deckCrew} from './crew.js'
 import {squadronCraft} from './fighters.js'
 import portraits from './Portraits.bin'
 import {unzipSync} from 'three/addons/libs/fflate.module.js'
 window.checkAssignments=()=>{
  const world=fresh(),carrier=world.ships[0],craft=complement(world,carrier.id)
  const deck=new T.Group(),flight=new T.Group()
  const wing=craft.map(a=>{
   const m=squadronCraft(flight,a.type)
   m.userData.type=a.type
   return m
  })
  const update=deckCrew(deck,wing,craft)
  const first=craft[0],old=first.pilot.callsign,relief=carrier.ops.pool[0]
  const seen=(root,name)=>{
   let count=0
   root.traverseVisible(m=>{if(m.name===name)count++})
   return count
  }
  update(craft,0,carrier.ops)
  if(!seen(deck,old)||seen(deck,'Sparks')!==1)throw Error('Incorrect deck crew')
  first.pilot=relief
  first.deck.prep=348
  update(craft,6,carrier.ops)
  const name=relief.callsign,face=deck.getObjectByName(name)
  if(!face||seen(deck,old)||!seen(deck,name+' helmet'))throw Error('Incorrect relief pilot')
  first.mode='launch'
  update(craft,7,carrier.ops)
  if(wing[0].getObjectByName(name)!==face||!seen(wing[0],name+' helmet')||seen(deck,name))throw Error('Cockpit handoff')
  first.mode='bay';first.deck.prep=0
  update(craft,8,carrier.ops)
  if(deck.getObjectByName(name)!==face||seen(flight,name))throw Error('Deck handoff')
  return true
 }
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
 renderer.setSize(300,314)
 const camera=new T.PerspectiveCamera(32,300/314,.01,2)
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 const scene=studio()
 const names=['Edmond','Angel','Sparks','Tolwyn',...pilots.map(p=>p[1]),...watch.filter(n=>!['Edmond','Angel'].includes(n))]
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
 canvas.width=1200;canvas.height=4*342
 document.body.style='margin:0';document.body.append(canvas)
 const actors=names.map(name=>{
  const head=new T.Group(),blink=bust(head,name)
  scene.add(head);head.visible=false
  let face=false,projected=false
  head.traverse(m=>{
   if(!m.geometry)return
   const {attributes,morphAttributes}=m.geometry
   if(attributes.portrait){
    const uv=attributes.portrait
    if(uv.count!==attributes.position.count||uv.itemSize!==3||
      uv.array.some(v=>v<0||v>1))throw Error(name+' has invalid portrait coordinates')
    for(let i=0;i<uv.count;i++)if(uv.getZ(i)>.9)projected=true
   }
   for(const a of [...Object.values(attributes),...Object.values(morphAttributes).flat()]){
    if(a.array.some(v=>!Number.isFinite(v)))throw Error(name+' has invalid geometry')
   }
   if(morphAttributes.normal){
    const n=attributes.position.count
    if(n<16000||attributes.color.count!==n||morphAttributes.position[0].count!==n||
     morphAttributes.normal[0].count!==n)throw Error(name+' has incomplete face or blink data')
    face=true
   }
  })
  if(name!=='Hobbes'&&!face)throw Error(name+' missing subdivided face')
  if(name!=='Hobbes'&&!head.getObjectByName('hair')?.geometry.attributes.groom)
   throw Error(name+' missing fitted hair')
  if(['Sparks','Edmond','Costa','Shadow'].includes(name)){
   const p=head.getObjectByName('hair').getObjectByName('locks').geometry.attributes.position
   for(const side of [-1,1]){
    let width=0
    for(let i=0;i<p.count;i++)if(p.getY(i)<.07)width=Math.max(width,side*p.getX(i))
    if(width<(name==='Sparks'?.095:.07))throw Error(name+' missing hair below ear')
   }
  }
  if(!projected)throw Error(name+' missing portrait projection')
  return {head,blink,name}
 })
 window.draw=async angle=>{
  await headsReady
  const close=angle==='detail'||angle==='blink',yaw=close?-.24:angle===0?-.26:angle
  camera.zoom=close?1.95:.945;camera.updateProjectionMatrix()
  camera.position.set(.73*Math.sin(yaw),.086,-.73*Math.cos(yaw));camera.lookAt(0,close?.08:.028,0)
  actors.forEach(({head,blink,name},i)=>{
   const x=i%4*300,y=Math.floor(i/4)*342
   head.visible=true
   const phase=[...name].reduce((s,c)=>s+c.charCodeAt(0),0)
   const closed=name==='Hobbes'?.4:.07-phase*.131
   blink(angle==='blink'?closed:1,angle===0)
   if(angle==='blink')head.traverse(m=>{
    if(m.morphTargetInfluences&&m.morphTargetInfluences[0]<.99)throw Error(name+' incomplete blink')
   })
   renderer.render(scene,camera)
   c.drawImage(renderer.domElement,x,y);head.visible=false
   c.fillStyle='#101c27';c.fillRect(x,y+314,300,28)
   c.fillStyle='#faf1dc';c.font='16px Arial';c.textAlign='center';c.fillText(name,x+150,y+334)
  })
  return names
 }
 window.haircuts=async()=>{
  await headsReady
  const rows=['Sparks','Edmond','Angel','Tolwyn','Shadow','Costa']
  const w=300,h=264
  canvas.width=4*w;canvas.height=rows.length*h
  renderer.setSize(2*w,2*h)
  camera.aspect=w/h;camera.zoom=2.98;camera.updateProjectionMatrix()
  c.imageSmoothingQuality='high'
  rows.forEach((name,j)=>{
   const {head,blink}=actors.find(a=>a.name===name)
   head.visible=true;blink(1,false)
   const angles=[0,-.55,1.42,-2.36]
   angles.forEach((a,i)=>{
    camera.position.set(1.48*Math.sin(a),.105,-1.48*Math.cos(a));camera.lookAt(0,.098,0)
    renderer.render(scene,camera)
    c.drawImage(renderer.domElement,i*w,j*h,w,h)
   })
   head.visible=false
  })
 }
 window.compare=async(front=false)=>{
  await headsReady
  const files=unzipSync(portraits)
  const panels=front?
   [['Edmond','command',0],['Angel','command',1],['Tolwyn','command',3],['Maverick','wing',2]]:
   [['Angel','command',1],['Tolwyn','command',3],['Maverick','wing',2],['Hobbes','wing',3]]
  const w=320,h=344
  canvas.width=w*4;canvas.height=2*(h+32)
  renderer.setSize(2*w,2*h)
  camera.aspect=w/h;camera.far=4;camera.zoom=front?4.72:1.65;camera.updateProjectionMatrix()
  c.imageSmoothingQuality='high';c.font='bold 14px Arial';c.textAlign='center'
  for(const [i,[name,key,cell]] of panels.entries()){
   const {head,blink}=actors.find(a=>a.name===name)
   const sheet=await createImageBitmap(new Blob([files[key+'.webp']],{type:'image/webp'}))
   const x=i%2*w*2,y=Math.floor(i/2)*(h+32),s=sheet.width/2
   c.drawImage(sheet,s*(cell%2)+s*(1-w/h)/2,s*Math.floor(cell/2),s*w/h,s,x,y,w,h)
   sheet.close()
   const a=front?0:i%2?.34:-.31,distance=front?1.76:.73
   camera.position.set(distance*Math.sin(a),.086,-distance*Math.cos(a));camera.lookAt(0,.08,0)
   head.visible=true;blink(1,false)
   renderer.render(scene,camera)
   c.drawImage(renderer.domElement,x+w,y,w,h);head.visible=false
   c.fillStyle='#101c27';c.fillRect(x,y+h,2*w,32)
   c.fillStyle='#bdcad5';c.fillText(name+'    /    SOURCE',x+w/2,y+h+21)
   c.fillStyle='#7ef3da';c.fillText(name+'    /    3D MODEL',x+w*1.5,y+h+21)
  }
 }
`},loader:{'.bin':'binary'},bundle:true,write:false}).outputFiles[0].text
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1200,height:1368}})
  await page.context().setOffline(true)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addScriptTag({content:code})
  for(const angle of [.32,1.32,0,'detail','blink']){
   const names=await page.evaluate(a=>window.draw(a),angle)
   assert.equal(new Set(names).size,16)
   await page.screenshot({path:'test-pictures/Cast-'+angle+'.jpg',quality:96})
  }
  assert(await page.evaluate(()=>window.checkAssignments()))
  await page.evaluate(()=>window.haircuts())
  await page.locator('canvas').screenshot({path:'test-pictures/Cast-hair.jpg',quality:98})
  await page.setViewportSize({width:1280,height:752})
  await page.evaluate(()=>window.compare())
  await page.locator('canvas').screenshot({path:'test-pictures/Portrait-fit.jpg',quality:98})
  await page.evaluate(()=>window.compare(true))
  await page.locator('canvas').screenshot({path:'test-pictures/Portrait-front.jpg',quality:98})
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
