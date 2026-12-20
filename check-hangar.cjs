// Render the deck maneuvers and the Ferret on its gear. Usage: node check-hangar.cjs [output folder] [loadout] [gallery]
// With a loadout it measures hull clearances over a full launch and recovery instead,
// or photographs each parked aircraft with 'gallery'. Use 'walls' to check
// the whole wingtip sweep against the side structures on both rails.
const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path')
const assert=require('node:assert/strict')
const out=path.resolve(process.argv[2]??path.join(__dirname,'test-pictures'))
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
   const at0=(x,y,z)=>new V().copy(local(s,x,y,z))
   window.order=(type,value,id)=>command(world,id??s.id,{type,value})
   window.until=(i,mode,u,limit=200)=>{
    for(let k=0;k<limit*60;k++){
     const a=craft[i]
     if(mode==='prep'?a.deck.prep>=u:a.mode===mode&&a.u>=u)return true
     advance(world,1/60,1)
    }
    return false
   }
   // Lowest and highest hull point and the smallest gap to a parked neighbour,
   // over a full launch and recovery. Uses a thinned set of vertices.
   const points=m=>{
    const out=[]
    m.updateMatrixWorld(true)
    m.children[0].traverse(o=>{
     const p=o.geometry?.attributes.position
     if(p)for(let k=0;k<p.count;k+=Math.ceil(p.count/500))out.push(new V().fromBufferAttribute(p,k).applyMatrix4(o.matrixWorld))
    })
    return out
   }
   window.walls=()=>{
    const v=new V(),limits=[Infinity,Infinity]
    ship.g.updateWorldMatrix(true,true)
    const inv=ship.g.matrixWorld.clone().invert()
    const vertices=(root,inspect)=>{
     root.traverse(o=>{
      const p=o.geometry?.attributes.position
      if(!p)return
      const matrix=inv.clone().multiply(o.matrixWorld)
      for(let j=0;j<p.count;j++)inspect(v.fromBufferAttribute(p,j).applyMatrix4(matrix))
     })
    }
    // Sample the hangar shell alone, excluding the moving crew and floor.
    vertices(ship.g.getObjectByName('Hangar shell'),({x,y,z})=>{
     if(y<6.25||y>11.8||z<51||z>79||Math.abs(x)<21)return
     const side=x<0?0:1
     limits[side]=Math.min(limits[side],Math.abs(x))
    })
    const sweep=wing.map(m=>{
     m.position.copy(ship.g.position);m.quaternion.copy(ship.g.quaternion)
     m.updateWorldMatrix(true,true)
     let radius=0
     vertices(m.children[0],({x,z})=>{radius=Math.max(radius,Math.hypot(x,z))})
     return 22.5+radius
    })
    return {limits,sweep}
   }
   window.audit=()=>{
    const result={}
    const pose=j=>{const a=craft[j],m=wing[j];m.position.set(a.x-s.x,a.y,a.z-s.z);m.rotation.set(a.pitch*rad,-(a.h-s.h)*rad,(a.bank??0)*rad,'YXZ')}
    const resting=a=>{
     const m=wing[a.i],y=stand(a.stand,a.type)[1];m.rotation.set((settled[a.type]?.pitch??0)*rad,0,0);m.position.set(0,y,0)
     const low=Math.min(...points(m).map(p=>p.y));pose(a.i);return low
    }
    issue('patrol')
    for(let t=0,recalled=false;t<200*60;t++){
     if(!recalled&&craft.every(a=>a.mode==='patrol'&&a.u>3)){issue('recover');recalled=true}
     advance(world,1/60,1)
     if(recalled&&craft.every(a=>a.mode==='bay'))break
     if(t%4)continue
     for(const a of craft){
      if(!(a.mode==='launch'&&a.u<=railAlignment||a.mode==='land'&&a.u>3.9))continue
      pose(a.i)
      const mine=points(wing[a.i]),key=types[a.type]+' stand '+a.stand+' '+a.mode
      const r=result[key]??={parked:resting(a),low:99,high:0,aft:0,gap:99,bank:0,pitch:0}
      r.bank=Math.max(r.bank,Math.abs(a.bank));r.pitch=Math.max(r.pitch,Math.abs(a.pitch))
      for(const p of mine){r.low=Math.min(r.low,p.y);r.high=Math.max(r.high,p.y);r.aft=Math.max(r.aft,p.z)}
      for(const b of craft)if(b!==a&&b.mode==='bay'){
       pose(b.i)
       for(const q of points(wing[b.i]))for(const p of mine)r.gap=Math.min(r.gap,p.distanceTo(q))
      }
     }
    }
    return result
   }
   window.kinds=()=>craft.map((a,i)=>({i,type:a.type,at:stand(a.stand,a.type)})).filter((a,i,all)=>all.findIndex(b=>b.type===a.type)===i)
   window.belly=i=>{
    // Lowest hull point in a grid under the fighter, in its own units.
    const m=wing[i].children[0],rows={},v=new V()
    m.updateWorldMatrix(true,true);const inv=wing[i].matrixWorld.clone().invert()
    for(const o of m.children)if(o.geometry){const p=o.geometry.attributes.position
     for(let k=0;k<p.count;k++){v.fromBufferAttribute(p,k).applyMatrix4(o.matrixWorld).applyMatrix4(inv)
      const key=Math.round(v.z),c=Math.round(Math.abs(v.x)*2)/2;(rows[key]??={})[c]=+Math.min(rows[key][c]??9,v.y).toFixed(2)}}
    return [types[craft[i].type],rows]
   }
   window.renderAt=(i,eye,target,fov,attached)=>{
    setView(0);setMode(4)
    pose=()=>{
     const m=wing[i],place=p=>attached?new V(...p).applyQuaternion(m.quaternion).add(m.position):at0(...p)
     camera.position.copy(place(eye));camera.lookAt(target?place(target):m.position);camera.fov=fov;camera.updateProjectionMatrix()
    }
    frame(performance.now());frame(performance.now())
    const a=craft[i]
    return [a.mode,...[a.u,a.h-s.h,a.pitch,a.bank,a.y].map(n=>n.toFixed(1))].join(' ')
   }`).replace(' requestAnimationFrame(frame)','')
   .replace(/ draw\(scene,camera.*?\)(\r?\n)/,' pose?.();stars.position.copy(camera.position);draw(scene,camera)$1')
   .replace("import {railAlignment,railSide} from './flight.js'","import {railAlignment,railSide,stand,settled} from './flight.js'")
   .replace('const time=()=>elapsed(world)',"command(world,s.id,{type:'loadout',value:'"+(process.argv[3]??'standard')+"'})\nconst time=()=>elapsed(world)")
  assert(main.includes('pose?.()'),'main.js draws differently now')
  const code=require('esbuild').buildSync({stdin:{contents:main,resolveDir:process.cwd()},define:{WC2_ROOMS:'null',WC2_COCKPITS:'{}'},loader:{'.bin':'binary','.obj':'text','.png':'dataurl','.glb':'binary'},bundle:true,write:false}).outputFiles[0].text
  await page.setContent(fs.readFileSync('game.template','utf8').replace('<script src="bundle.js"></script>',''))
  await page.addScriptTag({content:code})
  const shoot=async(name,...args)=>{
   await page.evaluate(a=>window.renderAt(...a),args)
   await page.waitForTimeout(120)
   console.log(name,await page.evaluate(a=>window.renderAt(...a),args))
   await page.screenshot({path:path.join(out,'Hangar-'+name+'.jpg'),quality:93})
  }
  const until=async(...args)=>assert(await page.evaluate(a=>window.until(...a),args),'Never reached '+args)
  if(process.argv[4]==='detail'){
   await shoot('overview',5,[0,12.65,53],[0,8.5,73],59)
   await shoot('bow',5,[-18,9,76],[-23,10,85],44)
   await shoot('repair',5,[0,10,72],[0,10,50],55)
   await shoot('cart',5,[18.17,6.66,61.12],[17.7,6.35,60.38],35)
   assert.deepEqual(errors,[])
   return
  }
  if(process.argv[4]==='walls'){
   const {limits,sweep}=await page.evaluate(()=>window.walls())
   console.log({limits,sweep})
   assert(limits.every(Number.isFinite)&&Math.max(...sweep)>25)
   assert(Math.min(...limits)-Math.max(...sweep)>.3,'Insufficient wingtip clearance')
   assert.deepEqual(errors,[])
   return
  }
  if(process.argv[4]==='boarding'){
   // Standard loadout, aft Ferret. Include the handoff to the flight mesh.
   await shoot('warm',5,[13,7,56],[14,7,58],45)
   await shoot('marshal-rest',5,[14.8,6.54,56.15],[15.49,6.42,55.34],34)
   await page.evaluate(()=>window.order('patrol',null,'cv/6'))
   for(const tick of [68,104,137,156,185,211,228,240,254,265,280,340]){
    await until(5,'prep',tick)
    const x=13.45+Math.max(0,Math.min(1,(tick-175)/90))*.72
    const y=6.43+Math.max(0,Math.min(1,(tick-103)/105))*.41-Math.max(0,Math.min(1,(tick-244)/35))*.15
    await shoot('board-'+tick,5,[x-.58,y+.31,tick<120?59.26:57.22],[x,y,58.24],38)
    if([211,340].includes(tick)){
     const mx=tick===211?15.49:16.18
     await shoot('marshal-'+tick,5,[mx-.69,6.54,56.15],[mx,6.42,55.34],39)
    }
   }
   await until(5,'launch',.02)
   await shoot('board-launch',5,[13.59,7,57.22],[14.17,6.69,58.24],38)
   assert.deepEqual(errors,[])
   return
  }
  if(process.argv[4]==='gallery'){
   // Three portraits of each kind of aircraft in the loadout.
   const list=await page.evaluate(()=>window.kinds())
   await shoot('warm',0,[9,9.5,52],[0,7,64],60);await page.waitForTimeout(900)
   for(const {i,type,at:[x,y,z]} of list){
    const side=x>0?-1:1
    await shoot('type'+type+'-front',i,[x+side*3.4,7.7,z-3.6],[x,y-.1,z],38)
    await shoot('type'+type+'-low',i,[x+side*4.2,6.55,z-1],[x,y-.1,z],38)
    await shoot('type'+type+'-rear',i,[x+side*3.6,8.6,z+3.2],[x,y-.1,z],42)
   }
   // Then each of them with its gear coming down.
   for(const {i,type,at:[x,y,z]} of list){
    const id='cv/'+(i+1)
    await page.evaluate(id=>window.order('patrol',null,id),id);await until(i,'patrol',2)
    await page.evaluate(id=>window.order('recover',null,id),id)
    for(const u of [5.3,6.6]){await until(i,'land',u);await shoot('type'+type+'-in-'+u,i,[x+(x>0?-1:1)*6,7.2,z-5],null,44)}
   }
   assert.deepEqual(errors,[])
   return
  }
  if(process.argv[3]){
   const result=await page.evaluate(()=>window.audit())
   console.table(Object.fromEntries(Object.entries(result).map(([k,r])=>[k,Object.fromEntries(Object.entries(r).map(([n,v])=>[n,+v.toFixed(2)]))])))
   for(const [k,r] of Object.entries(result))assert(r.parked>6.157&&r.low>r.parked-.03&&r.high<13&&r.gap>.3,'Too close: '+k)
   return
  }
  // In the standard loadout the Ferrets are posts 5 and 6, on the aft stands.
  const i=5,id='cv/6',[x,y,z]=[14.21,6.93,58.44]
  await shoot('warm',i,[x-4,8.2,z-5],[x,y,z],36);await page.waitForTimeout(900)
  await shoot('parked',i,[x-2.6,7.5,z-2.3],[x,y-.1,z],34)
  await shoot('side',i,[x-4,6.9,z],[x,y-.1,z],30)
  await shoot('low',i,[x-1.6,6.4,z-2.3],[x,y-.2,z],40)
  await shoot('rear',i,[x+2.4,7.6,z+2.6],[x,y-.1,z],40)
  await page.evaluate(id=>window.order('patrol',null,id),id)
  for(const u of [.3,.6,.9,1.2,1.6,2,2.4,2.8]){
   await until(i,'launch',u);await shoot('out-'+u,i,[x-7,9.6,z+6],null,36)
  }
  await until(i,'patrol',2);await shoot('flight',i,[-3,1.6,-3],[0,0,-.2],40,true)
  await page.evaluate(id=>window.order('recover',null,id),id)
  for(const u of [3.9,4.3,4.7,5.1,5.5,5.9,6.3,6.7,7.1,7.5,7.8,7.98]){
   await until(i,'land',u);await shoot('in-'+u,i,[x-7,9.6,z+6],null,36)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
