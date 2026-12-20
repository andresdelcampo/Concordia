// Render the Briefing and Observation Deck rooms. node check-rooms.cjs <roomsDir> <outPrefix> [hook js]
const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const [roomsDir,out,hook='']=process.argv.slice(2)
;(async()=>{
 const main=fs.readFileSync('main.js','utf8').replace(/refresh\(\);prepareViews\(\).*/,()=>`
   paused=true;window.$$=()=>({s,craft,world,ship,interiors,frame,advance,time,T,scene,camera,traffic,lounge,screenGroup,look:(p,t,w)=>{loungePan=p;loungeTilt=t;loungeSpot=w??0}});
   refresh();frame(performance.now())`).replace(/requestAnimationFrame\(frame\)\n\}/,'}')
 const code=require('esbuild').buildSync({stdin:{contents:main,resolveDir:process.cwd()},define:{WC2_ROOMS:roomsDir?'"/rooms/"':'null',WC2_COCKPITS:'{}'},loader:{'.bin':'binary','.obj':'text','.png':'dataurl','.glb':'binary'},bundle:true,minify:true,write:false}).outputFiles[0].text
 const html=fs.readFileSync('game.template','utf8').replace('<script src="bundle.js"></script>','<script src="/bundle.js"></script>')
 const server=http.createServer((q,r)=>{
  if(q.url==='/')return r.end(html)
  if(q.url==='/bundle.js'){r.setHeader('content-type','text/javascript');return r.end(code)}
  if(q.url.startsWith('/rooms/')&&roomsDir){r.setHeader('content-type','image/png');return r.end(fs.readFileSync(path.join(roomsDir,path.basename(q.url))))}
  r.statusCode=404;r.end()
 }).listen(8765)
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.on('pageerror',e=>console.log('ERR',e.message))
  page.on('console',m=>{{if(!/AudioContext|GL Driver/.test(m.text()))console.log(m.text().slice(0,800))}})
  await page.goto('http://localhost:8765/',{timeout:120000})
  await page.waitForFunction(()=>window.$$,null,{timeout:60000})
  if(hook)console.log(await page.evaluate(hook))
  if(process.env.LOUNGE){
   await page.evaluate(()=>document.getElementById('lounge').click())
   for(const [k,[p,t,w]] of [[0,0,0],[Math.PI,-.05,0],[2.4,-.1,0],[-1.2,-.05,0],[0,-.3,1]].entries()){
    await page.evaluate(([p,t,w])=>{const g=$$();g.look(p,t,w);for(let j=0;j<2;j++){window.__t=(window.__t??1e9)+1e5;g.frame(window.__t)}},[p,t,w])
    await page.waitForTimeout(3000);await page.screenshot({path:out+'-lounge'+k+'.png',timeout:180000})
   }
  }
  for(const room of (process.env.ROOMS??'0,2').split(',').map(Number)){
   await page.evaluate(r=>{const g=$$();g.interiors.show(r)},room)
   await page.waitForTimeout(1500)
   for(let k=0;k<3;k++){await page.evaluate(()=>{const g=$$();g.world.tick+=20;window.__t=(window.__t??1e9)+1e5;g.frame(window.__t)});await page.waitForTimeout(300)}
   await page.waitForTimeout(3000);await page.screenshot({path:out+'-room'+room+'.png',timeout:180000})
   if(room===2)for(let k=1;k<=Number(process.env.SUBJECTS??0);k++){
    await page.evaluate(()=>{document.querySelector('#quarters canvas').click();const g=$$();for(let j=0;j<2;j++){window.__t+=1e5;g.frame(window.__t)}})
    await page.waitForTimeout(3000);await page.screenshot({path:out+'-room2-'+k+'.png',timeout:180000})
   }
  }
 }finally{await browser.close();server.close()}
})()
