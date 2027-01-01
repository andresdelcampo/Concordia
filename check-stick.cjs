// Battle views and flying a fighter yourself, in offline Chrome.
// Usage: node check-stick.cjs [views|fly] [flags]
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const part=process.argv[2]??'views'
;(async()=>{
 const {fresh,command,step}=await import('./sim.js')
 const world=fresh(),s=world.ships[0]
 assert(command(world,'cv',{type:'patrol'}))
 for(let i=0;i<1800;i++)step(world)
 s.spawnIndex=2
 assert(command(world,'cv',{type:'spawnKilrathi'}))
 for(let i=0;i<60*40&&!(s.raid.split!=null&&s.raid.effects.some(e=>e.mounts)&&world.ships.some(a=>a.intercept));i++)step(world)
 const browser=await chromium.launch({channel:'chrome',args:process.argv.slice(3)})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,600))}})
  await page.context().setOffline(true)
  await page.addInitScript(save=>localStorage.setItem('meridian-patrol-1',save),JSON.stringify(world))
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForFunction(()=>document.querySelector('#startup')?.hidden,null,{timeout:90000})
  const shot=async n=>{await page.waitForTimeout(500);await page.screenshot({path:`test-pictures/stick-${n}.jpg`,quality:88,timeout:90000})}
  const text=id=>page.$eval('#'+id,e=>e.textContent)
  await page.$eval('#pause',e=>e.click())
  if(part==='views'){
   await page.keyboard.press('h')
   await page.keyboard.press('a')
   for(const view of ['chase','tactical','battle','nose']){await shot(view);assert.match(await text('location'),new RegExp(view+' view','i'));await page.keyboard.press('s')}
  }else{
   await page.keyboard.press('z')
   await page.$eval('#pause',e=>e.click())
   await page.mouse.move(760,330)
   await page.keyboard.down(' ')
   await page.waitForTimeout(4000)
   await shot('cockpit')
   await page.keyboard.press('v')
   await page.waitForTimeout(1500)
   await shot('chase-own')
   await page.keyboard.up(' ')
   await page.keyboard.press('f');await page.keyboard.press('x')
   await page.keyboard.press('Escape')
   // A radio call may already have replaced the message in the log.
   await page.waitForFunction(()=>!document.querySelector('#ui').classList.contains('piloting'),null,{timeout:20000})
   await shot('released')
  }
  assert.deepEqual(errors,[])
  console.log('Stick check passed:',part)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
