const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:960,height:540}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.context().setOffline(true)
  await page.addInitScript(()=>{
   // Each recorded line is decoded once, on its first use.
   const decode=AudioContext.prototype.decodeAudioData
   window.calls=[]
   AudioContext.prototype.decodeAudioData=function(data){window.calls.push(data.byteLength);return decode.call(this,data)}
  })
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForFunction(()=>document.querySelector('#startup').hidden)
  const key=k=>page.keyboard.press(k)
  await key('p');await key('h')
  await page.waitForFunction(()=>document.querySelector('#sound').dataset.state==='playing')
  const until=t=>page.waitForFunction(t=>{
   const [h,m,s]=document.querySelector('time').textContent.split(':').map(Number)
   return 3600*h+60*m+s>=t
  },t,{timeout:360000})
  const shot=async n=>page.screenshot({path:require('node:path').join(__dirname,'test-pictures','Watch-'+n+'.jpg'),quality:94})
  await key('t');await key('t')
  await until(257)
  await key('t')
  await until(266);await shot('fault')
  await until(270);await shot('radio')
  await until(275);await shot('flight')
  await until(279);await shot('team')
  await until(285);await shot('escort')
  await until(291);await shot('final')
  await until(301);await shot('inspection')
  await until(308);await shot('engineering')
  await until(315);await shot('transfer')
  await until(325);await shot('dispatch')
  await until(337);await shot('lowering')
  await until(341);await shot('handoff')
  await key('t');await key('t')
  await until(600)
  await key('Space')
  const state=await page.evaluate(()=>({
   calls:window.calls,ops:document.querySelector('#ops').textContent,
   hidden:document.querySelector('#ui').classList.contains('hidden'),
   watch:JSON.parse(localStorage.getItem('meridian-patrol-1')).ships[0].watch
  }))
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('meridian-patrol-1')))
  const relief=saved.ships.find(a=>a.frame?.id.includes('/reserve/'))
  assert(relief?.frame.sorties>=1&&relief.pilot.assignment===relief.frame.id)
  assert(saved.ships[0].ops.storage.some(f=>f?.history.length))
  console.log(state,relief.frame.id,relief.pilot.id,relief.frame.sorties)
  assert(state.hidden&&state.watch.rotations>=9&&state.calls.length>=6)
  assert(!state.ops.includes('repair'))
  await key('2');await page.waitForTimeout(600);await shot('bridge')
  await key('1');await key('h');await page.click('#hangar');await key('h')
  await page.waitForTimeout(600);await shot('hangar')
  await key('d');await key('e');await key('Space')
  await page.waitForFunction(()=>document.querySelector('#ops').textContent.includes('Engine surge'))
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
