const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')

;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:960,height:540}})
  await page.context().setOffline(true)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
   window.stages=[]
   new MutationObserver(()=>{
    const options=document.getElementById('preloads')
    if(!options?.onchange)return
    const stage=document.getElementById('detail').textContent
    if(stages.at(-1)?.stage===stage)return
    stages.push({stage,locked:options.disabled,choices:Array.from(options.elements,b=>b.checked)})
    if(stage==='Loading hangar…'&&!sessionStorage.changed){
     sessionStorage.changed='1'
     options.elements.bridge.click()
     options.elements.cockpits.click()
     options.elements.kilrathi.click()
    }
   }).observe(document,{subtree:true,childList:true})
  })
  const ready=async()=>{
   await page.waitForFunction(()=>document.getElementById('startup')?.hidden,null,{timeout:150000})
   return page.evaluate(()=>stages)
  }
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  const first=await ready()
  assert.deepEqual(first[0].choices,[true,false,false])
  assert.equal(first.find(x=>x.stage==='Loading hangar…').locked,false)
  assert(!first.some(x=>x.stage.includes('bridge')))
  for(const name of ['Kilrathi','cockpits'])assert(first.some(x=>x.stage.includes(name)&&x.locked))
  await page.keyboard.press('2')
  await page.waitForFunction(()=>!document.getElementById('bridgeAngles').hidden,null,{timeout:90000})
  await page.keyboard.press('w')
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  await page.reload()
  const second=await ready()
  assert.deepEqual(second[0].choices,[false,true,true])
  assert(!second.some(x=>x.stage.includes('bridge')))
  assert.deepEqual(errors,[])
  console.log('Preload defaults, live changes, deferred bridge and observation deck, and restored preferences passed')
 }finally{await browser.close()}
})()
