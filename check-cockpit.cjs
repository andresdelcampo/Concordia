// Render the fighter cockpits at fixed moments.
// Usage: node check-cockpit.cjs [output folder] [fighter type number] [width x height] [original: 1] [shots, comma separated]
const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const out=path.resolve(process.argv[2]??path.join(__dirname,'test-pictures'))
const type=+(process.argv[3]??0),[W,H]=(process.argv[4]??'1440x900').split('x').map(Number)
const original=process.argv[5]==='1',only=process.argv[6]?.split(',')
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:W,height:H}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-900))})
  const main=fs.readFileSync('main.js','utf8').replace('const time=()=>elapsed(world)',"command(world,s.id,{type:'loadout',value:'"+(type>3?'strike':'standard')+"'});$&").replace(/refresh\(\);prepareViews\(\).*/,`
   paused=true;$('ui').hidden=true
   window.order=(kind,value)=>issue(kind,value)
   window.until=(mode,u,limit,kind)=>{
    for(let k=0;k<limit*60;k++){
     const i=craft.findIndex(a=>a.type===kind&&(mode==='prep'?a.deck.prep>=u:a.mode===mode&&a.u>=u))
     if(i>=0)return i
     advance(world,1/60,1)
    }
    return -1
   }
   window.old=()=>pilot.toggle()
   window.look=(i,turns,pose)=>{
    setView(0);setMode(7);followIndex=i
    for(let k=0;k<turns;k++)pilot.cycle()
    const a=craft[i],keep={h:a.h,pitch:a.pitch,bank:a.bank};Object.assign(a,pose)
    const start=performance.now()
    for(let k=0;k<(turns?24:2);k++){frame(performance.now());const t=performance.now();while(performance.now()-t<45&&turns);}
    Object.assign(a,keep)
    return [a.mode,a.u,a.h,a.pitch,a.bank]
   }`).replace(' requestAnimationFrame(frame)','')
  const code=require('esbuild').buildSync({stdin:{contents:main,resolveDir:process.cwd()},define:{WC2_ROOMS:'null',WC2_COCKPITS:'{}'},loader:{'.bin':'binary','.obj':'text','.png':'dataurl','.glb':'binary'},bundle:true,write:false}).outputFiles[0].text
  await page.setContent(fs.readFileSync('game.template','utf8').replace('<script src="bundle.js"></script>',''))
  await page.addScriptTag({content:code})
  if(original)await page.evaluate(()=>window.old())
  const shoot=async(name,...args)=>{
   if(only&&!only.includes(name))return
   const state=await page.evaluate(a=>window.look(...a),args)
   await page.waitForTimeout(80)
   await page.evaluate(a=>window.look(...a),args)
   await page.screenshot({path:path.join(out,'Cockpit-'+type+'-'+name+(original?'-original':'')+'.png')})
   console.log(name,JSON.stringify(state))
  }
  const until=(...args)=>page.evaluate(a=>window.until(...a),args)
  await page.evaluate(()=>window.order('watch'))
  let i=await until('prep',100,900,type)
  await shoot('deck',i,0)
  i=await until('launch',2.6,900,type);await shoot('launch',i,0)
  i=await until('patrol',6,900,type);assert(i>=0)
  await shoot('front',i,0);await shoot('sun',i,0,{h:150,pitch:-8,bank:24});await shoot('toward',i,0,{h:-64,pitch:16,bank:-14})
  await shoot('port',i,1);await shoot('starboard',i,2);await shoot('aft',i,3)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
