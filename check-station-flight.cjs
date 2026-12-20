const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1152,height:648}})
  // These checks drive the bottom status panel, which starts hidden.
  await page.addInitScript(()=>localStorage.setItem('concordia-status-pane','1'))
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForSelector('#startup',{state:'hidden',timeout:90000})
  await page.keyboard.press('m')
  await page.keyboard.press('h')
  await page.keyboard.press('t')
  await page.keyboard.press('t')
  const read=()=>page.evaluate(()=>{
   window.dispatchEvent(new Event('pagehide'))
   const w=JSON.parse(localStorage.getItem('meridian-patrol-1')),s=w.ships[0],r=s.routes?.[0]
   return {t:r?.visit?(w.tick-r.visit.gate)/60:null,done:s.debrief?.reason}
  })
  const shots=[['landing',10],['exit-seat',19],['ladder',23],['hold',30],['boarding',38],['seated',42],['go',54.68],['wing-go',58.68],['exit',60]]
  let slow=false
  for(let i=0;i<600;i++){
   const {t,done}=await read()
   if(done){
    assert.equal(done,'Complete');assert.equal(shots.length,0);assert.deepEqual(errors,[])
    console.log('Caernarvon flight recovered');return
   }
   if(t>51&&!slow){
    await page.keyboard.press('t')
    slow=true
   }
   if(t!=null&&shots.length&&t>=shots[0][1]){
    const [name]=shots.shift()
    console.log(name,t)
    await page.screenshot({path:'test-pictures/station-'+name+'.jpg',quality:92})
    if(name==='exit'){
     await page.keyboard.press('t')
     await page.keyboard.press('t')
    }
   }
   await page.waitForTimeout(100)
  }
  throw Error('Station flight did not finish')
 }finally{await browser.close()}
})()
