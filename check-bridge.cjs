const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1120,height:630}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForFunction(()=>document.querySelector('#startup').hidden)
  const key=k=>page.keyboard.press(k)
  const shot=async n=>{
   await page.waitForTimeout(650)
   await page.screenshot({path:require('node:path').join(__dirname,'test-pictures','Bridge-'+n+'.jpg'),quality:95})
   console.log(n)
  }
  await page.evaluate(()=>window.addEventListener('contextmenu',e=>window.cancelled=e.defaultPrevented))
  await key('h')
  await page.mouse.click(588,260,{button:'right'})
  assert(await page.evaluate(()=>window.cancelled))
  await key('p');await key('t');await key('t')
  await page.waitForFunction(()=>document.querySelector('#ops').textContent.includes('on station'))
  await key('Space');await key('t')
  await key('g');await shot('deck')
  await key('g');await shot('stores')
  await key('2');await shot('runway')
  await key('2');await shot('conn')
  await key('c')
  for(let n=0;n<4;n++){
   if(n)await key('v')
   await shot('canopy'+n)
  }
  await key('c');await shot('wingman')
  await key('d');await page.waitForSelector('#canopy',{state:'hidden',timeout:4000});await key('e');await key('Space')
  for(const [name,label] of [['radio','Priority recovery'],['operations','Deck team ready']]){
   await page.waitForFunction(label=>document.querySelector('#ops').textContent.includes(label),label)
   await shot(name)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
