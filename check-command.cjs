const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const {fresh,advance,command}=await import('./sim.js')
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  await page.context().setOffline(true)
  const open=async w=>{
   if(w)await page.addInitScript(json=>localStorage.setItem('meridian-patrol-1',json),JSON.stringify(w))
   await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
   await page.waitForSelector('#startup',{state:'hidden',timeout:60000})
  }
  const key=k=>page.keyboard.press(k)
  const shot=async n=>{await page.waitForTimeout(380);await page.screenshot({path:'test-pictures/command-'+n+'.jpg',quality:90})}
  // Each order is a key on the officer's own bridge terminal.
  const keys={report:[2,'SITUATION REPORT'],meet:[2,'CONVOY RENDEZVOUS'],escort:[2,'DIVERT FLIGHT'],power:[4,'DELEGATE POWER'],delay:[5,'DEPARTURE DELAYS']}
  const order=value=>page.waitForFunction(([i,label])=>{window.bridgeTerminal.open(i);return window.bridgeTerminal.press(i,label)},keys[value])
  await open()
  await order('report')
  await key('Escape');await key('d');await key('h');await shot('edmond')
  await key('h')
  await order('meet');await order('power');await order('delay')
  await shot('bridge')
  // Repair priority is chosen on the hangar deck.
  await key('Escape');await key('g')
  await page.click('#repairToggle');await page.click('#repairList [data-tail="cv/3"]')
  await page.getByText(/Priority to/).first().waitFor()
  await key('d');await key('h')
  await page.waitForFunction(()=>document.querySelector('#ops').textContent.toLowerCase().includes('repair'),null,{timeout:60000})
  await shot('repair')
  const w=fresh(),s=w.ships[0]
  command(w,'cv',{type:'fleet',value:true})
  for(let i=0;i<4000&&!s.command.distress;i++)advance(w,1)
  assert.ok(s.command.distress)
  await open(w)
  await key('d');await key('h');await shot('convoy')
  await key('h');await page.click('#orders');await shot('distress')
  await order('escort');await page.waitForSelector('#orders',{state:'hidden'})
  await key('Escape');await key('i');await page.getByText('Crew reports',{exact:true}).click()
  await shot('careers')
  assert.deepEqual(errors,[])
  console.log('Offline Chrome orders, repair, distress diversion and careers passed')
 }finally{await browser.close()}
})()
