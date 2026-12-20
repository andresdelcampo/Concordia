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
    setView(mode===-1?1:0);if(mode!==-1)setMode(mode);frame(performance.now())
    return [s.watch.rotations,...craft.map(a=>[a.mode,a.turnaround,a.deck.prep])]
   }`).replace(' requestAnimationFrame(frame)','')
  const code=require('esbuild').buildSync({stdin:{contents:main,resolveDir:process.cwd()},define:{WC2_ROOMS:'null',WC2_COCKPITS:'{}'},loader:{'.bin':'binary','.obj':'text','.png':'dataurl','.glb':'binary'},bundle:true,minify:true,write:false}).outputFiles[0].text
  await page.setContent(fs.readFileSync('game.template','utf8').replace('<script src="bundle.js"></script>',''))
  await page.addScriptTag({content:code})
  const render=(t,mode)=>page.evaluate(([t,m])=>window.renderAt(t,m),[t,mode])
  await render(0,6)
  await page.waitForTimeout(500)
  for(const t of [1.2,2.7,3.8,4.95,6.45,8,10.96,24,40,49,60.9,79,85,96,99,100.45,102,103.9,117.7,156,175.6,208.3,260,266,270,275,279,283,288,290,292,294,298,301,308,313,314,325,332,600]){
   const state=await render(t,6)
   console.log(t,state[0],state.slice(1).map(a=>a[0]==='bay'?a[1]?'service':a[2]?'prep':'bay':a[0]).join(' '))
   await page.screenshot({path:require('node:path').join(__dirname,'test-pictures','Concordia-deck'+t+'.jpg'),quality:94})
   if(t===600){
    assert(state[0]>=9)
    for(const mode of [-1,4]){
     await render(t,mode)
     await page.screenshot({path:require('node:path').join(__dirname,'test-pictures','Concordia-room'+mode+'.jpg'),quality:94})
    }
   }
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
