const {chromium}=require('playwright-core')
;(async()=>{
let browser=await chromium.launch({channel:'chrome'})
try{
let page=await browser.newPage({viewport:{width:1366,height:768}})
// These checks drive the bottom status panel, which starts hidden.
await page.addInitScript(()=>localStorage.setItem('concordia-status-pane','1'))
let errors=[]
await page.context().setOffline(true)
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>console.log(m.text().slice(-900)))
const url=file=>require('url').pathToFileURL(process.cwd()+'/'+file).href
await page.goto(url('index.html'))
await page.waitForURL(url('Concordia.html'))
await page.waitForFunction(()=>document.querySelector('#startup')?.hidden && document.querySelector('#mission').textContent)
console.log('index redirect and first frame passed')
await page.goto(url('Concordia.html'))
await page.waitForTimeout(1700)
async function shot(name){await page.waitForTimeout(500);await page.screenshot({path:require('node:path').join(__dirname,'test-pictures',name+'.jpg'),quality:90,timeout:60000})}
await shot('exterior')
await page.keyboard.press('Space')
const clock=await page.locator('time').textContent()
{
 const name='TCS Concordia'
 await shot(name)
 await page.click('#cameraToggle');await page.click('#bow');await page.keyboard.press('h')
 await page.setViewportSize({width:1920,height:1080})
 await shot(name+'Bow')
 await page.setViewportSize({width:1366,height:768})
 await page.keyboard.press('h')
 await page.keyboard.press('2');await shot(name+'Bridge')
 await page.keyboard.press('1');await page.click('#cameraToggle');await page.click('#deck');await shot(name+'Deck')
 await page.click('#hangar');await shot(name+'Hangar')
 await page.click('#v0')
}
if(clock!==await page.locator('time').textContent())throw Error('Pause lost')
await page.keyboard.press('Space')
await page.keyboard.press('f')
await page.keyboard.press('2');await shot('bridge')
await page.keyboard.press('3');await shot('chart')
// Steer by clicking the chart on the tactical board, north-east of the carrier.
await page.waitForFunction(()=>window.bridgeTerminal.zone(6,14+420*.8,52+420*.2))
await page.waitForFunction(()=>!document.querySelector('#course').textContent.includes('000'))
await page.keyboard.press('1');await page.click('#cameraToggle');await page.click('#deck');await shot('deck')
await page.click('#warp');await page.click('#warp')
await page.click('#cameraToggle');await page.click('#follow');await shot('wing')
await page.waitForFunction(()=>document.querySelector('#ops').textContent==='Patrol active')
await page.keyboard.press('Space')
for(const name of ['Rapier','Sabre','Ferret']){
 if(name!=='Rapier'){await page.click('#cameraToggle');await page.click('#follow')}
 await page.keyboard.press('h');await shot(name);await page.keyboard.press('h')
}
await page.keyboard.press('Space')
await page.click('#v0');await page.keyboard.press('h');await shot('Patrol');await page.keyboard.press('h')
await page.click('#cameraToggle');await page.click('#glide');await page.keyboard.press('h');await shot('flyby')
await page.keyboard.press('h')
await page.reload()
await page.waitForFunction(()=>document.querySelector('#startup')?.hidden)
if(await page.textContent('#carrier')!=='TCS Concordia')throw Error('Carrier name missing')
await page.waitForFunction(()=>document.querySelector('#ops').textContent==='Patrol active')
await page.click('#warp');await page.click('#warp')
await page.click('#launch')
await page.waitForFunction(()=>document.querySelector('#ops').textContent==='All craft ready')
console.log('Chrome patrol, save, reload, recovery passed')
await page.keyboard.press('Space')
await page.click('[aria-label="Increase Drive"]')
await page.waitForFunction(()=>document.querySelectorAll('#m0 .lit').length===5)
await page.locator('#heading').press('Home')
await page.locator('#speed').press('End')
await page.waitForFunction(()=>document.querySelector('#turn').textContent==='DRIVE LIMIT')
await page.reload()
await page.waitForFunction(()=>document.querySelector('#startup')?.hidden)
if(await page.inputValue('#heading')!=='0'||await page.inputValue('#speed')!=='48')throw Error('Manual helm lost')
console.log('Manual helm, power and persistence passed')
await page.addInitScript(()=>{
 const get=HTMLCanvasElement.prototype.getContext
 HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args)}
})
await page.reload()
await page.waitForFunction(()=>document.querySelector('#detail')?.textContent.includes('WebGL 2 unavailable'))
if(!await page.locator('#startup').isVisible()||!(await page.locator('#detail').textContent()).includes('WebGL 2 unavailable'))throw Error('Missing WebGL warning')
if(errors.at(-1)?.startsWith('WebGL 2 unavailable'))errors.pop()
console.log('WebGL warning passed')
if(errors.length)throw Error(errors.join('\n'))
}finally{await browser.close()}
})()
