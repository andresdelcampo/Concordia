const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const {fresh}=await import('./sim.js')
 const {vistas}=await import('./vistas.js')
 const {systems}=await import('./systems.js')
 const {reserve}=await import('./reserve-vistas.js')
 const html=require('node:fs').readFileSync('Concordia.html','utf8')
 assert.deepEqual(vistas.map(v=>v.name),['Gwynedd rings','Copper dunes','Cobalt deep','Rosewater','Sunlit seas','Viridian giant'])
 assert.deepEqual(vistas.map(v=>v.seed),[0,3,7,10,14,17])
 assert.equal(reserve.length,12)
 for(const v of reserve)assert.ok(!html.includes(v.name),v.name)
 assert.doesNotMatch(html,/skyChoice|local sky|meridian-sky-/i)
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:.6})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
  await page.context().setOffline(true)
  const url=pathToFileURL(process.cwd()+'/Concordia.html').href
  await page.addInitScript(w=>{
   const i=Number(new URLSearchParams(location.search).get('system'))
   w.ships[0].system=i
   localStorage.setItem('meridian-patrol-1',JSON.stringify(w))
   localStorage.setItem('meridian-sky-'+i,'2')
  },fresh())
  for(let i=0;i<systems.length;i++){
   await page.goto(url+'?system='+i)
   await page.waitForFunction(()=>window.bridgeTerminal!==undefined,null,{timeout:120000})
   assert.ok((await page.textContent('#registry')).includes(systems[i].name))
   await page.keyboard.press('k')
   assert.equal(await page.evaluate(i=>localStorage.getItem('meridian-sky-'+i),i),'2')
   console.log(systems[i].name,vistas[i].name)
  }
  await page.waitForSelector('#startup',{state:'hidden',timeout:240000})
  await page.keyboard.press('4')
  await page.waitForFunction(()=>window.bridgeTerminal.star('Gwynedd'))
  await page.waitForFunction(()=>window.bridgeTerminal.keys(1).includes('JUMP NOW'))
  assert.deepEqual(await page.evaluate(()=>window.bridgeTerminal.keys(1).filter(Boolean)),['RECALL FIRST & JUMP','JUMP NOW'])
  await page.waitForTimeout(1400)
  await page.screenshot({path:require('node:path').join(require('node:os').tmpdir(),'systems-terminal.png')})
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
