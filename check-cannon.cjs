// The Phase-Transit Cannon from the order to the explosion, in offline Chrome.
// Usage: node check-cannon.cjs [turn|charge|fire|hit] [flags]
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const part=process.argv[2]??'fire'
;(async()=>{
 const {fresh,command,step}=await import('./sim.js')
 let world=fresh()
 assert(command(world,'cv',{type:'patrol'}))
 for(let i=0;i<1500;i++)step(world)
 for(let n=0;n<40;n++){
  const c=JSON.parse(JSON.stringify(world));c.ships[0].spawnIndex=n
  if(command(c,'cv',{type:'spawnKilrathi'})&&c.ships[0].raid.ships.some(a=>a.type==='fralthra')){world=c;break}
 }
 const s=world.ships[0]
 s.order=(s.h+25)%360
 for(let i=0;i<120;i++)step(world)
 assert(command(world,'cv',{type:'captain',value:'cannon'}))
 const due={turn:()=>s.ptc.charge>20,charge:()=>s.ptc.charge>690,fire:()=>s.ptc.charge>822,hit:()=>s.raid.effects.some(e=>e.ptc&&e.life<9)}[part]
 for(let i=0;i<6000&&!due();i++)step(world)
 assert(due())
 const browser=await chromium.launch({channel:'chrome',args:process.argv.slice(3)})
 try{
  const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,600))}})
  await page.context().setOffline(true)
  await page.addInitScript(save=>{localStorage.setItem('meridian-patrol-1',save)
   // One sixtieth of a second a frame keeps every moment of the shot.
   const now=performance.now.bind(performance),raf=window.requestAnimationFrame.bind(window);let fake=0
   window.requestAnimationFrame=f=>raf(t=>window.slow?f(fake+=window.slow):f(t))
   window.addEventListener('slow',()=>{fake=now();window.slow=33})
  },JSON.stringify(world))
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForFunction(()=>document.querySelector('#startup')?.hidden,null,{timeout:90000})
  await page.keyboard.press('h')
  await page.$eval('#director',e=>e.click())
  await page.evaluate(()=>dispatchEvent(new Event('slow')))
  const frames=+(process.env.FRAMES??6)
  for(let i=0;i<frames;i++){
   await page.screenshot({path:`test-pictures/cannon-${part}-${i}.jpg`,quality:85,timeout:90000})
   await page.waitForTimeout(+(process.env.GAP??1500))
  }
  console.log(await page.$eval('#location',e=>e.textContent),'|',await page.$eval('#log',e=>e.textContent))
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
