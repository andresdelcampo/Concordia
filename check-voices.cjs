// Every spoken line must have a recording that decodes and drives the lip-sync.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const bundle=require('esbuild').buildSync({stdin:{resolveDir:__dirname,contents:`
 import {voiceLibrary,createVoices} from './voices.js'
 import {spoken,onAir,speaking} from './comm-video.js'
 import {radio,phrase,speaker} from './comms.js'
 import {pilots} from './campaign.js'
 window.check=async()=>{
  const lines=voiceLibrary(),missing=[],wanted=new Set(),bad=[]
  const want=(type,a,bay)=>{const k=speaker(type,a)+'|'+phrase(type,a,bay);wanted.add(k);if(!lines.has(k))missing.push(k)}
  for(const i of [0,2,4]){
   for(const [,callsign] of pilots)want('stationInbound',{i,pilot:{callsign}})
   for(let bay=1;bay<=10;bay++)want('stationCleared',{i},bay)
   for(const type of ['stationParked','stationLaunch'])want(type,{i})
  }
  // Olympus and Pembroke Stations wait for their recordings (war.json).
  // Gettysburg has her own controller.
  for(const stationName of [])for(const i of [0,2,4]){
   const visit={stationName}
   for(const [,callsign] of pilots)want('stationInbound',{i,visit,pilot:{callsign}})
   for(let bay=1;bay<=10;bay++)want('stationCleared',{i,visit},bay)
   for(const type of ['stationParked','stationLaunch'])want(type,{i,visit})
  }
  for(const i of [0,2,4]){
   for(const [,callsign] of pilots)want('gettysburgInbound',{i,pilot:{callsign}})
   for(const type of ['gettysburgCleared','gettysburgParked','gettysburgLaunch'])want(type,{i})
  }
  for(const callsign of [...pilots.map(p=>p[1]),'Reserve'])for(let i=0;i<6;i++){
   const a={i,pilot:{callsign}}
   for(const type of ['form','formed','clear','mayday','inbound'])want(type,a)
  }
  for(const type of ['patrol','watch','recover','recallPair','walkout','landing','priority','waveOff','engaged','alert','jumpReady','navigate','power','secured'])want(type,{i:0,pilot:{callsign:'Hobbes'}})
  const ctx=new OfflineAudioContext(1,24000,24000)
  for(const [k,v] of lines){
   const clip=await ctx.decodeAudioData(v.slice().buffer),x=clip.getChannelData(0)
   const rms=Math.sqrt(x.reduce((s,n)=>s+n*n,0)/x.length)
   const part=k.includes('|+')
   if(k[0]==='|'?!rms:clip.duration<(part?.2:.8)||clip.duration>9||rms<.03)bad.push([k,clip.duration,rms])
  }
  return {lines:lines.size,wanted:wanted.size,missing,unused:[...lines.keys()].filter(k=>!k.includes('|+')&&!wanted.has(k)),bad}
 }
 window.play=async()=>{
  const ctx=new AudioContext();await ctx.resume()
  const voices=createVoices(ctx),say=radio(ctx,voices),a={i:1,pilot:{callsign:'Jazz'}},log=[]
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(t){log.push([+(t-ctx.currentTime).toFixed(2),+this.buffer.duration.toFixed(2)]);return start.call(this,t)}
  let browser=0;speechSynthesis.speak=()=>browser++
  const before=spoken('Jazz','Form on my wing.').duration
  say('inbound',a);say('landing',a);say('form',a)
  await new Promise(r=>setTimeout(r,700))
  const queued=log.slice(),busy=voices.busy()
  if(onAir()?.who!=='Jazz'||speaking('Edmond'))throw Error('Queued officer spoke too early')
  say('recover',a)
  await new Promise(r=>setTimeout(r,700))
  if(!speaking('Angel')||speaking('Jazz'))throw Error('Urgent speaker mismatch')
  voices.stop()
  if(onAir())throw Error('Speech continued after stop')
  const out={queued,urgent:log.at(-1),busy,quiet:!voices.busy(),browser,before,after:spoken('Jazz','Form on my wing.').duration}
  // A watch report is joined from phrases, and an inbound call that can't wait cuts it off.
  voices.report({by:'Angel',text:'Hobbes and Spirit, convoy escort. Other aircraft unavailable.'},2)
  await new Promise(r=>setTimeout(r,900))
  out.report=log.at(-1)
  voices.say('Major Edmond','You are cleared to land.',false,{within:.1})
  await new Promise(r=>setTimeout(r,500))
  if(!speaking('Edmond')||speaking('Angel'))throw Error('Clearance failed to take over')
  out.cut=log.at(-1);voices.stop()
  voices.report({by:'Shaw',text:'Waiting for Hobbes, Spirit. Reserve the approach lane.'},7)
  await new Promise(r=>setTimeout(r,900))
  out.bridge=log.at(-1);out.browser=browser;voices.stop()
  return out
 }
`},bundle:true,write:false,loader:{'.bin':'binary'}}).outputFiles[0].text
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
 try{
  const page=await browser.newPage()
  await page.goto('about:blank')
  await page.addScriptTag({content:bundle})
  const bank=await page.evaluate(()=>window.check())
  console.log(bank)
 // Takes that name the two renamed stations stay in the bank until new ones exist.
  assert.deepEqual([bank.missing,bank.unused.filter(l=>!/(Mirage|Keel) Terminal/.test(l)),bank.bad],[[],[],[]])
  const play=await page.evaluate(()=>window.play())
  console.log(play)
  assert.equal(play.queued.length,3)
  assert(play.queued[1][0]>=play.queued[0][1]&&play.urgent[0]<.1)
  assert(play.busy&&play.quiet&&play.browser===0&&play.after!==play.before)
  assert(play.report[1]>2.5&&play.report[1]<8&&play.cut[0]<.1&&play.cut[1]<3&&play.bridge[1]>2)
  console.log('Voices checked')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
