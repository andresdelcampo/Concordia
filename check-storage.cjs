// Render deterministic checkpoints of an uninterrupted ten-minute watch.
const {chromium}=require('playwright-core')
const fs=require('node:fs')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:960,height:540}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(-800))}})
  const main=fs.readFileSync('main.js','utf8').replace(/refresh\(\);prepareViews\(\).*/,`
   paused=true;issue('watch');setMode(6);$('ui').hidden=true
   window.renderAt=(t,mode)=>{
    advance(world,t-time())
    if(mode<0)setView(0);pan=mode===-2?1:mode===-3?-1:0;setView(mode<0?1:0);storageView=mode===8;if(mode>=0)setMode(mode===8?4:mode);frame(performance.now())
    return [s.watch.rotations,...craft.map(a=>[a.mode,a.turnaround,a.deck.prep])]
   }`).replace(' requestAnimationFrame(frame)','')
  const code=require('esbuild').buildSync({stdin:{contents:main,resolveDir:process.cwd()},loader:{'.bin':'binary','.obj':'text','.png':'dataurl','.glb':'binary'},bundle:true,minify:true,write:false}).outputFiles[0].text
  await page.setContent(fs.readFileSync('game.template','utf8').replace('<script src="bundle.js"></script>',''))
  await page.addScriptTag({content:code})
  const render=(t,mode)=>page.evaluate(([t,m])=>window.renderAt(t,m),[t,mode])
  await render(0,6)
  await page.waitForTimeout(500)
  for(const [t,mode,name] of [[0,4,'hangar'],[0,8,'storage'],[1.9,6,'crew'],[8.5,4,'turn'],[10.5,-1,'runways'],[12.2,4,'launch'],[37,-2,'port'],[37,-3,'starboard'],[84,4,'return'],[279,8,'reserve'],[281,-3,'priority'],[294,4,'arrival'],[301,6,'repair'],[312,6,'lift'],[315,6,'cross'],[321,6,'withdraw'],[322,6,'guides'],[327,6,'dispatch'],[331,6,'pallet'],[337,6,'stand'],[340,8,'inventory'],[390,6,'relief']]){
   await render(t,mode)
   await page.screenshot({path:require('node:path').join(__dirname,'test-pictures','Carrier-'+name+'.jpg'),quality:94})
   console.log(name)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
