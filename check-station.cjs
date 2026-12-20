const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1152,height:648}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForSelector('#startup',{state:'hidden',timeout:60000})
  await page.keyboard.press('h')
  for(const name of ['bay','line','approach','departure','outside']){
   await page.keyboard.press(name==='outside'?'y':'Shift+y')
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
   await page.screenshot({path:'test-pictures/station-'+name+'.jpg',quality:92})
   if(name==='bay'){
    // Sample the central door leaves in the co-rotating camera.
    const changed=await page.evaluate(async()=>{
     const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
     const canvas=document.querySelector('#world')
     let previous,max=0
     for(let i=0;i<8;i++){
      const pixels=await new Promise(resolve=>requestAnimationFrame(()=>{
       const w=canvas.width/1152,h=canvas.height/648
       c.drawImage(canvas,599*w,325*h,170*w,110*h,0,0,170,110)
       resolve(c.getImageData(0,0,170,110).data)
      }))
      if(pixels[0]<40)throw Error('Missing door surface')
      let n=0
      if(previous)for(let k=0;k<pixels.length;k+=4)if(Math.abs(pixels[k]-previous[k])>12)n++
      max=Math.max(max,n);previous=pixels
     }
     return max
    })
    console.log('Peak door pixel changes above 12/255:',changed,'of 18700')
    assert(changed<187)
   }
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
