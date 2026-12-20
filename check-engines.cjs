const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const code=require('esbuild').buildSync({stdin:{resolveDir:process.cwd(),contents:`
 import {radio} from './comms.js'
 import {engineMix} from './engines.js'
 import {PerspectiveCamera} from 'three'
 import {fresh,advance,command,complement} from './sim.js'
 window.renderWatch=async()=>{
  const rate=22050,ctx=new OfflineAudioContext(2,rate*16,rate)
  const w=fresh(),s=w.ships[0],craft=complement(w,s.id),camera=new PerspectiveCamera()
  const update=engineMix(ctx,craft),speak=radio(ctx)
  const intervals=[]
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(t,...args){
   if(!this.loop)intervals.push([t,t+this.buffer.duration/this.playbackRate.value])
   return start.call(this,t,...args)
  }
  const deckRadio=radio(ctx)
  for(const name of ['watch','departed','waveOff'])deckRadio(name,craft[0])
  deckRadio('landing',craft[0],10)
  deckRadio('landing',craft[1],18)
  const deckCalls=intervals.splice(0).length
  const stops=Array.from({length:15},(_,i)=>ctx.suspend(i+1))
  const result=ctx.startRendering()
  for(const stop of stops){
   await stop
   const t=Math.round(ctx.currentTime)
   camera.position.set(0,26,29)
   if(t===2)camera.position.set(0,8,66)
   if(t===3){camera.position.set(0,8,66);craft[0].fault='repair'}
   if(t===4){camera.position.set(220,120,350);speak('mayday')}
   if(t===8)speak('priority')
   update(s,camera,-1,false,t===1)
   await ctx.resume()
  }
  const data=(await result).getChannelData(0)
  const rms=Array.from({length:16},(_,i)=>{
   const end=(i+1)*rate
   return Math.sqrt(data.slice(end-rate/2,end).reduce((a,b)=>a+b*b,0)*2/rate)
  })
  return {rms,intervals,deckCalls,peak:data.reduce((a,b)=>Math.max(a,Math.abs(b)),0)}
 }
 window.renderFlight=async()=>{
  const rate=22050,ctx=new OfflineAudioContext(2,rate*10,rate)
  const w=fresh(),s=w.ships[0],craft=complement(w,s.id),a=craft[0]
  const camera=new PerspectiveCamera(),update=engineMix(ctx,craft)
  command(w,a.id,{type:'patrol'})
  advance(w,7)
  const stops=Array.from({length:199},(_,i)=>ctx.suspend((i+1)/20))
  const result=ctx.startRendering()
  for(const stop of stops){
   await stop
   advance(w,.05)
   const t=ctx.currentTime
   camera.position.set(a.x+(t>7&&t<8?800:4),a.y+2,a.z+9)
   update(s,camera,t<7?0:-1,t>9)
   await ctx.resume()
  }
  const buffer=await result
  const channels=[buffer.getChannelData(0),buffer.getChannelData(1)]
  const rms=channels.map(c=>Array.from({length:10},(_,i)=>{
   let sum=0
   for(const v of c.subarray(i*rate,(i+1)*rate))sum+=v*v
   return Math.sqrt(sum/rate)
  }))
  const peak=Math.max(...channels.map(c=>c.reduce((x,v)=>Math.max(x,Math.abs(v)),0)))
  const mono=Int16Array.from(channels[0],(v,i)=>(v+channels[1][i])*16383)
  return {rms,peak,pcm:Array.from(mono)}
 }`},loader:{'.bin':'binary'},bundle:true,write:false}).outputFiles[0].text
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage()
  await page.addScriptTag({content:code})
  const {rms,peak,pcm}=await page.evaluate(()=>window.renderFlight())
  const watch=await page.evaluate(()=>window.renderWatch())
  console.log('Room and dialogue levels',watch)
  assert.equal(watch.deckCalls,1)
  assert(watch.peak<1&&watch.peak>.1)
  assert.equal(watch.intervals.length,2)
  assert(watch.intervals[0][1]<watch.intervals[1][0])
  assert(watch.rms[1]>0&&watch.rms[2]>0&&watch.rms[3]>0)
  assert(Math.abs(watch.rms[1]-watch.rms[2])>.0001)
  assert(Math.abs(watch.rms[2]-watch.rms[3])>.0001)
  console.table(rms.map(row=>row.map(v=>v.toFixed(4))))
  console.log('Peak',peak)
  assert(peak<1&&peak>.1)
  for(const row of rms){
   assert(row[4]>row[1]*2)
   assert(row[6]>row[7]*2)
   assert(row[8]>row[9]*2)
  }
  if(process.argv.includes('--preview'))require('fs').writeFileSync('engine-preview.pcm',Buffer.from(Int16Array.from(pcm).buffer))
 }finally{await browser.close()}
})()
