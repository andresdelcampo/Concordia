// Render the engine plumes at fixed moments. Usage: node check-exhaust.cjs [output folder]
const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path')
const assert=require('node:assert/strict')
const out=path.resolve(process.argv[2]??path.join(__dirname,'test-pictures'))
const loadout=process.argv[3]??'standard'
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-900))})
  const main=fs.readFileSync('main.js','utf8').replace(/refresh\(\);prepareViews\(\).*/,`
   paused=true;$('ui').hidden=true
   let pose=null
   window.order=(type,value)=>issue(type,value)
   window.until=(mode,u,limit,n)=>{
    for(let k=0;k<limit*60;k++){
     const i=craft.findIndex((a,j)=>(n==null||j===n)&&(mode==='prep'?a.deck.prep>=u:a.mode===mode&&a.u>=u))
     if(i>=0)return i
     advance(world,1/60,1)
    }
    return -1
   }
   window.renderAt=(view,eye,target,fov,i)=>{
    setView(0);setMode(view);if(i!=null)followIndex=i
    pose=eye&&(()=>{
     const m=i==null?null:wing[i]
     const place=p=>m?new V(...p).applyQuaternion(m.quaternion).add(m.position):at0(...p)
     camera.position.copy(place(eye));camera.lookAt(place(target));camera.fov=fov;camera.updateProjectionMatrix()
    })
    frame(performance.now());frame(performance.now())
    return craft.map(a=>[types[a.type],a.mode,+a.u.toFixed(2)].join(' '))
   }
   const at0=(x,y,z)=>new V().copy(local(s,x,y,z))`).replace(' requestAnimationFrame(frame)','')
   .replace("const time=()=>elapsed(world)","command(world,s.id,{type:'loadout',value:'"+loadout+"'})\nconst time=()=>elapsed(world)")
   .replace(' draw(scene,camera)',' pose?.();stars.position.copy(camera.position);draw(scene,camera)')
  const code=require('esbuild').buildSync({stdin:{contents:main,resolveDir:process.cwd()},define:{WC2_ROOMS:'null',WC2_COCKPITS:'{}'},loader:{'.bin':'binary','.obj':'text','.png':'dataurl','.glb':'binary'},bundle:true,write:false}).outputFiles[0].text
  await page.setContent(fs.readFileSync('game.template','utf8').replace('<script src="bundle.js"></script>',''))
  await page.addScriptTag({content:code})
  const shoot=async(name,...args)=>{
   const state=await page.evaluate(a=>window.renderAt(...a),args)
   await page.waitForTimeout(150)
   await page.evaluate(a=>window.renderAt(...a),args)
   await page.screenshot({path:path.join(out,'Exhaust-'+name+'.jpg'),quality:93})
   console.log(name,state.join(' | '))
  }
  const until=(...args)=>page.evaluate(a=>window.until(...a),args)
  await shoot('carrier-idle',0,[170,50,400],[0,0,120],44)
  await page.waitForTimeout(600)
  await page.evaluate(()=>{window.order('speed',0)});await until('none',0,90)
  await shoot('carrier-stopped',0,[170,50,400],[0,0,120],44)
  await page.evaluate(()=>{window.order('speed',40);window.order('watch')})
  let i=await until('prep',415,30)
  await shoot('deck-start',0,[1.7,.75,4.6],[0,0,1.5],55,i)
  i=await until('launch',3.6,20)
  await shoot('launch',0,[3.2,2.2,12],[0,0,2],50,i)
  await shoot('launch-side',0,[9,2.4,3.5],[0,0,2.4],50,i)
  i=await until('patrol',6,30)
  await shoot('carrier-close',0,[95,22,300],[0,0,190],44)
  await shoot('carrier-quarter',0,[170,50,400],[0,0,120],44)
  await shoot('carrier-stern',0,[20,30,520],[0,0,200],40)
  await shoot('carrier-bow',5)
  await shoot('carrier-far',0,[-900,260,1100],[0,0,0],44)
  await shoot('fighter-wingcam',2,null,null,0,i)
  await shoot('fighter-behind',0,[2.2,1.7,11],[0,0,1.5],44,i)
  await shoot('fighter-side',0,[10,1.6,5],[0,0,2.5],44,i)
  await shoot('fighter-far',0,[26,10,60],[0,0,0],44,i)
  await shoot('cockpit',7,null,null,0,i)
  for(const n of [0,2,4]){
   if(await until('patrol',8,200,n)<0)continue
   await shoot(loadout+'-type'+n,0,[3,1.6,7],[0,0,1.5],44,n)
   await shoot(loadout+'-aft'+n,0,[.8,.5,6],[0,0,1.5],44,n)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
