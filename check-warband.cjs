// Kilrathi warbands in offline Chrome. Usage: node check-warband.cjs [warband 0-3 | nav | convoy | spawn | strike | grikath | cover | screen] [flags]
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const band=process.argv[2]??'0',mission=['nav','convoy'].includes(band)
;(async()=>{
 const {fresh,command,step}=await import('./sim.js')
 const {cycle,raiders}=await import('./warband.js')
 // Start from a save with the chosen warband passing Concordia.
 const world=fresh()
 const screen=band==='screen',spawn=band==='spawn',grikath=band==='grikath'||screen,cover=band==='cover'||screen
 const strike=band==='strike'||grikath||cover
 world.tick=mission||spawn||strike?0:Number(band)*cycle*60
 if(strike){
  if(screen){
   assert(command(world,'cv',{type:'watch'}))
   for(let i=0;i<1800;i++)step(world)
  }
  world.ships[0].spawnIndex=grikath?8:1
  command(world,'cv',{type:'spawnKilrathi'})
  const locked=()=>screen?world.ships[0].raid.screenFight:cover?world.ships[0].raid.duel:
   (grikath?world.ships[0].raid.ships:world.ships).some(a=>a.run?.lock>=30&&(grikath||a.battle.torps<4))
  for(let i=0;i<60*90&&!locked();i++)step(world)
  assert(locked())
 }else if(!spawn)command(world,'cv',{type:band==='nav'?'navPatrol':band==='convoy'?'fleet':'patrol',value:band==='convoy'?true:undefined})
 const battle=()=>mission?world.ships[0].skirmish:world.ships[0].raid
 for(let t=0;!spawn&&!strike&&t<220*60&&!battle()?.effects.length;t++)step(world)
 if(!spawn&&!strike)assert(battle()?.effects.length)
 const ships=raiders(world.ships[0]),save=JSON.stringify(world)
 const browser=await chromium.launch({channel:'chrome',args:process.argv.slice(3).filter(arg=>arg!=='--engagement')})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,600))}})
  await page.context().setOffline(true)
  await page.addInitScript(save=>localStorage.setItem('meridian-patrol-1',save),save)
  if(process.argv.includes('--engagement'))await page.addInitScript(()=>{
   window.combatSounds=[]
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
    if(this.context.state==='running'&&this.buffer?.sampleRate===22050){
     const samples=this.buffer.getChannelData(0)
     if(samples.some(v=>Math.abs(v)>.1))window.combatSounds.push(this.buffer.duration)
    }
    return start.apply(this,args)
   }
  })
  await page.goto(pathToFileURL(process.cwd()+'/Concordia.html').href)
  await page.waitForFunction(()=>document.querySelector('#startup')?.hidden,null,{timeout:240000})
  const click=id=>page.$eval('#'+id,e=>e.click())
  const shot=async n=>{await page.waitForTimeout(400);await page.screenshot({path:`test-pictures/warband-${band}-${n}.jpg`,quality:90,timeout:90000})}
  await click('pause')
  await page.keyboard.press('h')
  if(spawn)await page.keyboard.press('Shift+k')
  else await click('director')
  if(cover){
   const cuts=screen?['covering Grikath','intercepting Grikath','Incoming torpedo']:
    ['intercepting Broadsword','covering Broadsword','Torpedo away']
   for(const [text,name] of [[cuts[0],'pursuit'],[cuts[1],'defense'],[cuts[2],'release']]){
    if(name!=='pursuit')await click('pause')
    await page.waitForFunction(label=>document.querySelector('#location').textContent.includes(label),text,{timeout:60000})
    if(name!=='pursuit')await click('pause')
    await shot(name)
   }
   assert.deepEqual(errors,[])
   console.log(band,'interception and fighter cover passed')
   return
  }
  if(strike){
   await shot('lock')
   await click('pause')
   await page.waitForFunction(label=>document.querySelector('#location').textContent.includes(label),grikath?'Incoming torpedo':'Torpedo away',{timeout:60000})
   await click('pause')
   await shot('release')
   {
    const labels=grikath?['Concordia point defense','Torpedo destroyed']:['Kilrathi point defense','Broadsword torpedo destroyed']
    for(const [text,name] of [[labels[0],'turret'],[labels[1],'intercept']]){
     await click('pause')
     await page.waitForFunction(label=>document.querySelector('#location').textContent.includes(label),text,{timeout:60000})
     await click('pause')
     await shot(name)
    }
   }
   assert.deepEqual(errors,[])
   console.log(band,'torpedo camera passed')
   return
  }
  await page.waitForFunction(text=>document.querySelector('#location').textContent.includes(text),
   band==='nav'?'Nav 1 intercept':band==='convoy'?'Convoy defense':'Carrier defense',{timeout:15000})
  await shot('director')
  if((mission||spawn)&&process.argv.includes('--engagement')){
   await click('pause')
   await page.waitForFunction(()=>document.querySelector('#location').textContent.includes('destroyed'),null,{timeout:60000})
   await page.waitForTimeout(550)
   await click('pause')
   await shot('engagement')
   assert.deepEqual(errors,[])
   const sounds=await page.evaluate(()=>window.combatSounds)
   assert(sounds.some(n=>n<.4)&&sounds.some(n=>n>=1.5),JSON.stringify(sounds))
   console.log('Director engagement and combat audio passed',band,sounds)
   return
  }
  for(const ship of ships){
   await click('kilrathi')
   await page.waitForFunction(name=>document.querySelector('#location').textContent.includes(name),ship.name,{timeout:60000})
   await shot(ship.name.slice(9).replace(/[^a-z0-9]+/gi,'-'))
  }
  await page.keyboard.press('h')
  await page.keyboard.press('3');await shot('chart')
  assert.deepEqual(errors,[])
  console.log('Kilrathi camera and chart passed:',ships.map(a=>a.name).join(', '))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
