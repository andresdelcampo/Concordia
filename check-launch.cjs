// Render the director's launch fly-past frame by frame.
// Usage: node check-launch.cjs [output folder] [loadout] [fighter type number] [every tick: 1] [camera: 6 director, 1 flight deck] [launch or land]
const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path')
const assert=require('node:assert/strict')
const out=path.resolve(process.argv[2]??path.join(__dirname,'test-pictures'))
const loadout=process.argv[3]??'standard',type=process.argv[4],every=+process.argv[5]>0,camera=+(process.argv[6]??6),phase=process.argv[7]??'launch'
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-900))})
  const main=fs.readFileSync('main.js','utf8').replace(/refresh\(\);prepareViews\(\).*/,`
   paused=true;$('ui').hidden=true;setView(0);setMode(CAMERA);issue('watch')
   window.step=n=>{
    for(let k=0;k<n;k++)advance(world,1/60,1)
    return craft.map(a=>[a.mode,a.u,a.stand,a.type])
   }
   window.spans=()=>wing.map((m,i)=>{
    const q=m.quaternion.clone();m.quaternion.identity();m.updateMatrixWorld(true)
    let x=0,low=0
    m.traverse(o=>{if(!o.isMesh||!o.geometry.attributes.uv||o.material.blending===T.AdditiveBlending||o.material.isShaderMaterial)return
     const b=new T.Box3().setFromObject(o,true);x=Math.max(x,b.max.x-m.position.x);low=Math.min(low,b.min.y-m.position.y)})
    m.quaternion.copy(q);return [craft[i].type,+x.toFixed(2),+low.toFixed(2)]})
   window.render=()=>{
    frame(performance.now())
    const ray=new T.Raycaster(),eye=camera.position.clone(),inverse=camera.quaternion.clone().invert()
    ray.far=60;ray.set(eye,new V(0,-1,0))
    const floor=ray.intersectObject(ship.hull,true)[0]?.distance
    return {floor,near:wing.map((m,i)=>craft[i].mode==='bay'?null:+new T.Box3().setFromObject(m).distanceToPoint(eye).toFixed(2)),
     speed:craft.map(a=>Math.round(Math.hypot(a.dx,a.dz))),
     place:craft.map(a=>{const r=new V(a.x-s.x,a.y,a.z-s.z).applyAxisAngle(camera.up,s.h*rad);return [r.x,r.y,r.z].map(Math.round)})}
   }`).replace(' requestAnimationFrame(frame)','').replace('setMode(CAMERA)','setMode('+camera+')')
   .replace("const time=()=>elapsed(world)","command(world,s.id,{type:'loadout',value:'"+loadout+"'})\nconst time=()=>elapsed(world)")
  const code=require('esbuild').buildSync({stdin:{contents:main,resolveDir:process.cwd()},define:{WC2_ROOMS:'null',WC2_COCKPITS:'{}'},loader:{'.bin':'binary','.obj':'text','.png':'dataurl','.glb':'binary'},bundle:true,write:false}).outputFiles[0].text
  await page.setContent(fs.readFileSync('game.template','utf8').replace('<script src="bundle.js"></script>',''))
  await page.addScriptTag({content:code})
  await page.evaluate(()=>window.render());await page.waitForTimeout(600)
  console.log('type, half-span, belly',JSON.stringify(await page.evaluate(()=>window.spans())))
  let state=await page.evaluate(()=>window.step(1)),guard=0
  const {railRelease}=await import('./deck.js')
  const start=phase==='land'?0:railRelease+(every?-.35:.65)
  while(!state.some(a=>a[0]===phase&&a[1]>=start&&(!type||a[3]===+type))&&guard++<12000)state=await page.evaluate(()=>window.step(1))
  for(let k=0;k<=(every?250:60);k++){
   const info=await page.evaluate(()=>window.render())
   await page.screenshot({path:path.join(out,'Launch-'+String(k).padStart(3,'0')+'.jpg'),quality:90})
   console.log(k,state.map((a,i)=>a[0]==='bay'?'':i+a[0]+a[1].toFixed(2)+'@'+a[2]+' d'+info.near[i]+' v'+info.speed[i]+' ['+info.place[i]+']').filter(Boolean).join(' | '),'floor',info.floor?.toFixed(2))
   state=await page.evaluate(n=>window.step(n),every?1:k>=8&&k<58?2:4)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
