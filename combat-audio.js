// Short mono effects in the style of DOS FM synthesis. Render once per
// audio context so a full salvo needs only sample playback at runtime.
// Seconds, initial/final pitch, modulation ratio, depth and noise mix.
const patches={
 laser:[.19,1450,270,2,1.5,.04],
 neutron:[.28,640,86,1.5,3.8,.14],
 particle:[.24,1090,170,2.4,2.2,.09],
 mass:[.15,250,62,3.4,4,.65],
 flak:[.24,340,65,2.6,3,.52],
 torpedo:[.62,125,420,1.3,1.6,.38],
 // A whine that climbs for as long as the cannon takes to charge.
 charge:[14,42,42,1.5,2.4,.12],
 phase:[2.6,310,24,1.5,5,.55],
 impact:[.17,580,105,4,4,.75],
 explosion:[1.5,128,32,1.2,3,.85],
 heavy:[2.15,102,25,1.2,4,.9]
}

export function sample(name,rate=22050){
 const [duration,from,to,ratio,depth,mix]=patches[name]
 const data=new Float32Array(Math.ceil(duration*rate))
 const blast=name==='explosion'||name==='heavy'
 let seed=127,phase=0,rumble=0,hiss=0
 for(let i=0;i<data.length;i++){
  const t=i/rate,x=t/duration
  const noise=(seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1
  const pitch=name==='charge'?42*2**(4.2*x*x):to+(from-to)*Math.exp(-x*4.5)
  phase+=pitch*2*Math.PI/rate
  rumble+=.028*(noise-rumble)
  hiss+=(noise-hiss)*(blast?.055+.72*Math.exp(-t*15):.65)
  const tone=Math.sin(phase+depth*(1-x)*Math.sin(phase*ratio))
  const grit=blast?rumble*5+hiss*1.35:noise
  const attack=Math.min(1,t*500)
  const env=name==='charge'?.15+.85*x*x*Math.min(1,(1-x)*60):attack*(1-x)**2*(blast?1+.3*Math.sin(t*37)*Math.exp(-t*3):1)
  data[i]=Math.round(127*Math.min(1,env)*Math.tanh((1-mix)*tone+mix*grit))/127
 }
 return data
}

export function combatAudio(audio){
 const buffers=new Map(),last=new Map(),active=new Set()
 const bus=audio.createGain()
 bus.connect(audio.destination)
 function play(name,level){
  const now=audio.currentTime
  if(now-(last.get(name)??-1)<.045)return
  last.set(name,now)
  if(!buffers.has(name)){
   const data=sample(name),buffer=audio.createBuffer(1,data.length,22050)
   buffer.copyToChannel(data,0)
   buffers.set(name,buffer)
  }
  const voice=audio.createBufferSource(),gain=audio.createGain()
  voice.buffer=buffers.get(name)
  gain.gain.value=level
  voice.connect(gain).connect(bus)
  active.add(voice)
  voice.onended=()=>{active.delete(voice);voice.disconnect();gain.disconnect()}
  voice.start()
 }
 function effect(e){
  if(audio.state!=='running')return
  if(e.hum)play('charge',.16)
  else if(e.ptc)play('phase',.6)
  else if(e.stoppedBlast)play('explosion',.32)
  else if(e.airburst)play('impact',.07)
  else if(e.missile)play('torpedo',.2)
  else if(e.burst)play('explosion',.2)
  else if(e.impact)play('heavy',.36)
  else if(e.blast)play(e.blast>40?'heavy':'explosion',.46)
  else if(e.spark)play('impact',.11)
  else if(e.mounts){
   const banks=new Set(e.mounts.map(([gun])=>gun))
   for(const gun of banks)play(gun,(e.shell?.07:e.enemy?.13:.16)/banks.size)
  }
 }
 function stop(){
  for(const voice of active)voice.stop()
  active.clear()
  last.clear()
 }
 return {effect,stop}
}
