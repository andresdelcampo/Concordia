// Kilrathi warbands in offline Chrome. Usage: node check-warband.cjs [warband 0-3] [flags]
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const band=Number(process.argv[2]??0)
;(async()=>{
 const {fresh,advance}=await import('./sim.js')
 const {arrives,stays,cycle,raiders}=await import('./warband.js')
 // Start from a save with the chosen warband passing Concordia.
 const world=fresh()
 world.tick=Math.round((arrives+band*cycle+stays/2-4)*60)
 advance(world,1)
 const ships=raiders(world.ships[0]),save=JSON.stringify(world)
 const browser=await chromium.launch({channel:'chrome',args:process.argv.slice(3)})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,600))}})
  await page.context().setOffline(true)
  await page.addInitScript(save=>localStorage.setItem('meridian-patrol-1',save),save)
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForFunction(()=>document.querySelector('#startup')?.hidden,null,{timeout:120000})
  const click=id=>page.$eval('#'+id,e=>e.click())
  const shot=async n=>{await page.waitForTimeout(400);await page.screenshot({path:`test-pictures/warband-${band}-${n}.jpg`,quality:90,timeout:90000})}
  await click('pause')
  await page.keyboard.press('h')
  for(const ship of ships){
   await click('kilrathi')
   await page.waitForFunction(name=>document.querySelector('#location').textContent.includes(name),ship.name,{timeout:60000})
   await shot(ship.name.slice(9).replace(' ','-'))
  }
  await page.keyboard.press('h')
  await page.keyboard.press('3');await shot('chart')
  assert.deepEqual(errors,[])
  console.log('Kilrathi camera and chart passed:',ships.map(a=>a.name).join(', '))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
