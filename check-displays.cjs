// Inspect the actual textures uploaded by the bridge, including off-camera stations.
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const fs=require('node:fs')
;(async()=>{
 fs.mkdirSync('test-pictures',{recursive:true})
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.context().setOffline(true)
  await page.addInitScript(()=>{
   window.panels=new Set()
   window.invalid=[]
   const proto=CanvasRenderingContext2D.prototype,draw=proto.fillText
   proto.fillText=function(value,...args){
    if(this.canvas.width===768&&[300,512].includes(this.canvas.height))panels.add(this.canvas)
    if((panels.has(this.canvas)||this.canvas.id==='canopy')&&/NaN|undefined|Infinity/i.test(value))invalid.push(value)
    return draw.call(this,value,...args)
   }
  })
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForSelector('#startup',{state:'hidden',timeout:60000})
  const key=k=>page.keyboard.press(k)
  await key('p');await key('t');await key('t')
  await page.waitForFunction(()=>document.querySelector('#ops').textContent.includes('on station'))
  await key('t');await page.evaluate(()=>panels.clear());await key('2')
  await page.waitForFunction(()=>[...panels].filter(p=>p.height===300).length===6&&
   [...panels].filter(p=>p.height===512).length>=2)
  await page.waitForTimeout(1000)
  const data=await page.evaluate(()=>{
   const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
   canvas.width=1560;canvas.height=1444
   c.fillStyle='#11181e';c.fillRect(0,0,1560,1444)
   const faces=[...panels].sort((a,b)=>a.height-b.height)
   faces.slice(0,8).forEach((p,i)=>c.drawImage(p,8+i%2*776,8+Math.floor(i/2)*308))
   return canvas.toDataURL()
  })
  fs.writeFileSync('test-pictures/MFD-bridge.png',Buffer.from(data.split(',')[1],'base64'))
  await key('1');await key('c');await key('h')
  await page.waitForTimeout(650)
  await page.screenshot({path:'test-pictures/MFD-flight.png'})
  await key('Escape');await key('1')
  assert.deepEqual(await page.evaluate(()=>invalid),[])
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
