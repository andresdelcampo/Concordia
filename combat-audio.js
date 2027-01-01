// Battle sound. Every effect is synthesised once, in layers: a hard transient,
// a body that falls in pitch, filtered noise and, for the big ones, a long
// rumble with debris crackling in it. All of it is original.
//
// Each sound is then placed in the scene: quieter, duller and wetter with
// distance, to the left or right of the lens, and muffled from indoors.
const rate=44100
const tau=2*Math.PI

// --- building blocks -------------------------------------------------------
const noiseFrom=seed=>()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1
// State-variable filter: low, band and high in one.
function filter(){
 let low=0,band=0
 return (x,hz,q=.9)=>{
  const f=2*Math.sin(Math.PI*Math.min(hz,rate/6.5)/rate)
  const high=x-low-q*band
  band+=f*high;low+=f*band
  return [low,band,high]
 }
}
const fall=(t,a,b,speed)=>b+(a-b)*Math.exp(-t*speed)
const hit=(t,attack,decay)=>Math.min(1,t/attack)*Math.exp(-Math.max(0,t-attack)/decay)

// name: [seconds, variants, build(noise, variant) => sample(t, i)]
const recipes={
 laser:[.34,3,(noise,v)=>{
  let a=0,b=0;const f=filter(),k=1+v*.06
  return t=>{
   const hz=fall(t,2350*k,260,24)
   a+=tau*hz/rate;b+=tau*hz*1.506/rate
   const tone=Math.sin(a+2.6*Math.exp(-t*16)*Math.sin(b))
   const [,zap]=f(noise(),fall(t,5200,900,18),.5)
   return Math.tanh(1.7*(tone*hit(t,.0015,.07)+zap*.55*hit(t,.0008,.03)+.55*Math.sin(tau*fall(t,170,70,30)*t)*hit(t,.002,.05)))
  }
 }],
 neutron:[.62,3,(noise,v)=>{
  let a=0,b=0;const f=filter(),k=1+v*.07
  return t=>{
   const hz=fall(t,520*k,66,11)
   a+=tau*hz/rate;b+=tau*hz*.498/rate
   const growl=Math.sin(a+3.4*Math.exp(-t*6)*Math.sin(b)+.8*Math.sin(a*2.01))
   const [low]=f(noise(),fall(t,2600,300,9),.7)
   return Math.tanh(1.9*(growl*(.75+.25*Math.sin(tau*41*t))*hit(t,.003,.13)+low*.8*hit(t,.001,.07)))
  }
 }],
 particle:[.5,3,(noise,v)=>{
  let a=0;const f=filter(),k=1+v*.05
  return t=>{
   const hz=fall(t,1500*k,330,13)
   a+=tau*hz/rate
   const ring=Math.sin(a)*Math.sin(a*2.73+1.5*Math.sin(tau*93*t))
   const [,fizz]=f(noise(),fall(t,6800,1800,7),.35)
   return Math.tanh(1.8*(ring*hit(t,.002,.1)+fizz*.42*hit(t,.001,.09)*(.6+.4*Math.sin(tau*120*t))+.5*Math.sin(tau*fall(t,140,60,20)*t)*hit(t,.002,.06)))
  }
 }],
 mass:[.42,3,(noise,v)=>{
  const f=filter(),g=filter(),k=1+v*.08
  return t=>{
   const [,crack]=f(noise(),1900*k,.8),[low]=g(noise(),fall(t,900,160,25),.8)
   const ring=(Math.sin(tau*713*k*t)+.7*Math.sin(tau*1187*k*t)+.5*Math.sin(tau*1931*k*t))*.24*hit(t,.001,.045)
   return Math.tanh(2.2*(crack*.9*hit(t,.0006,.022)+low*hit(t,.001,.05)+ring+Math.sin(tau*fall(t,190,52,26)*t)*hit(t,.002,.09)))
  }
 }],
 flak:[.95,3,(noise,v)=>{
  const f=filter(),g=filter()
  return t=>{
   const [,crack]=f(noise(),2300-v*260,.9),[low]=g(noise(),fall(t,1300,110,13),.8)
   return Math.tanh(2.4*(crack*hit(t,.0005,.02)+low*1.25*hit(t,.0015,.15)+Math.sin(tau*fall(t,118,38,15)*t)*hit(t,.002,.2)))
  }
 }],
 // A battery on a capital ship.
 cannon:[1.9,3,(noise,v)=>{
  const f=filter(),g=filter(),h=filter()
  return t=>{
   const [,crack]=f(noise(),1700,.9),[low]=g(noise(),fall(t,1000,70,7),.8),[tail]=h(noise(),240,.9)
   return Math.tanh(2.6*(crack*.8*hit(t,.0008,.03)+low*1.3*hit(t,.002,.24)+Math.sin(tau*fall(t,96-v*6,28,8)*t)*1.1*hit(t,.003,.36)+tail*.5*hit(t,.05,.5)))
  }
 }],
 torpedo:[2.3,2,(noise,v)=>{
  const f=filter(),g=filter(),h=filter()
  return t=>{
   const [,jet]=f(noise(),500+2100*Math.min(1,t*2.4)*Math.exp(-t*.9),.55),[low]=g(noise(),170,.8),[,kick]=h(noise(),900,.9)
   return Math.tanh(1.7*(jet*.85*hit(t,.09,.75)+low*1.5*hit(t,.03,.8)+kick*hit(t,.001,.05)+Math.sin(tau*fall(t,110,44,9)*t)*.8*hit(t,.002,.16)))
  }
 }],
 missile:[1.5,3,(noise,v)=>{
  const f=filter(),g=filter(),h=filter()
  return t=>{
   const [,jet]=f(noise(),900+3000*Math.min(1,t*5)*Math.exp(-t*1.6),.4),[low]=g(noise(),260,.8),[,kick]=h(noise(),1500,.9)
   return Math.tanh(1.8*(jet*.95*hit(t,.03,.42)+low*1.1*hit(t,.01,.4)+kick*hit(t,.0008,.04)+Math.sin(tau*(640-v*60)*Math.exp(-t*1.1)*t)*.1*hit(t,.05,.5)))
  }
 }],
 chaff:[1.3,2,noise=>{
  const f=filter(),bits=Array.from({length:34},()=>[.03+Math.abs(noise())**1.6*.95,2600+5200*Math.abs(noise()),.25+.75*Math.abs(noise())])
  return t=>{
   const [,pop]=f(noise(),760,.8);let ring=0
   for(const [at,hz,level] of bits)if(t>at&&t<at+.12)ring+=level*Math.sin(tau*hz*(t-at))*Math.exp((at-t)*55)
   return Math.tanh(1.5*(pop*1.3*hit(t,.001,.05)+ring*.34*(1-t/1.3)+Math.sin(tau*fall(t,210,70,20)*t)*.8*hit(t,.002,.06)))
  }
 }],
 // The Phase-Transit Cannon draws on the whole ship for fourteen seconds.
 charge:[15,1,noise=>{
  let a=0,b=0,c=0;const f=filter(),g=filter()
  return t=>{
   const u=Math.min(1,t/14),hz=34+62*u*u
   a+=tau*hz/rate;b+=tau*hz*2.006/rate;c+=tau*(180+1500*u**3)/rate
   const beat=.72+.28*Math.sin(tau*(1.4*t+.28*t*t))
   const [,air]=f(noise(),300+2700*u*u,.16),[low]=g(noise(),90,.7)
   return Math.tanh(.5+1.9*(Math.sin(a+.9*Math.sin(b))*(.3+.6*u)*beat+Math.sin(b)*.3*u+Math.sin(c+2*Math.sin(b))*.22*u*u+air*.4*u*u+low*.7*u))-.46
  }
 }],
 phase:[7,1,noise=>{
  let a=0,b=0;const f=filter(),g=filter(),h=filter()
  return t=>{
   a+=tau*fall(t,1700,38,9)/rate;b+=tau*fall(t,74,19,1.9)/rate
   const [,tear]=f(noise(),fall(t,5200,240,3.2),.3),[low]=g(noise(),fall(t,900,60,1.8),.8),[,tail]=h(noise(),150,.5)
   return Math.tanh(2.6*(Math.sin(a+4*Math.exp(-t*5)*Math.sin(a*.503))*hit(t,.001,.22)+tear*1.1*hit(t,.002,.5)+Math.sin(b)*1.3*hit(t,.004,1.3)+low*1.3*hit(t,.004,.7)+tail*.9*hit(t,.1,1.9)))*Math.min(1,(7-t)*1.5)
  }
 }],
 shield:[.72,4,(noise,v)=>{
  const f=filter(),g=filter(),k=1+v*.11
  return t=>{
   const [,splash]=f(noise(),fall(t,4300*k,620,8),.22),[low]=g(noise(),340,.8)
   const hum=Math.sin(tau*318*k*t+2.2*Math.sin(tau*57*t))+.6*Math.sin(tau*479*k*t+1.7*Math.sin(tau*83*t))
   return Math.tanh(1.5*(splash*.62*hit(t,.001,.13)+hum*.34*hit(t,.004,.17)*(.7+.3*Math.sin(tau*29*t))+low*.7*hit(t,.001,.05)+.5*Math.sin(tau*fall(t,150,62,18)*t)*hit(t,.002,.08)))
  }
 }],
 hull:[.85,4,(noise,v)=>{
  const f=filter(),g=filter(),k=1+(v-1.5)*.13
  const bars=[[207,.3],[341,.26],[563,.2],[887,.13],[1423,.08],[2110,.05]]
  return t=>{
   const [,crunch]=f(noise(),fall(t,3100,700,16),.7),[low]=g(noise(),fall(t,700,120,14),.8)
   let clang=0
   for(const [i,[hz,s]] of bars.entries())clang+=Math.sin(tau*hz*k*t+i*1.7)*Math.exp(-t/s)*(.42-.045*i)
   return Math.tanh(2*(crunch*hit(t,.0005,.035)+low*1.1*hit(t,.001,.07)+clang*.62*Math.min(1,t/.001)+Math.sin(tau*fall(t,140,48,20)*t)*.9*hit(t,.002,.1)))
  }
 }],
 burst:[1.1,4,(noise,v)=>{
  const f=filter(),g=filter()
  return t=>{
   const [,crack]=f(noise(),1500+v*240,.9),[low]=g(noise(),fall(t,820,90,8),.8)
   return Math.tanh(2.2*(crack*.6*hit(t,.0008,.025)+low*1.5*hit(t,.002,.2)+Math.sin(tau*fall(t,92,36,10)*t)*.8*hit(t,.003,.2)))
  }
 }],
 explosion:[3.6,3,(noise,v)=>blast(noise,{crack:1900-v*200,sub:[88-v*7,27],body:.52,tail:.95,pops:26+v*5,length:3.6})],
 heavy:[6.5,2,(noise,v)=>blast(noise,{crack:1300,sub:[62-v*5,20],body:1,tail:1.9,pops:54,length:6.5,after:[.19,.47,.86]})],
 // Steel close at hand: what a hit sounds like from inside the ship.
 quake:[2.8,2,(noise,v)=>{
  const f=filter(),g=filter(),h=filter()
  return t=>{
   const [low]=f(noise(),fall(t,260,60,2.5),.7),[,rattle]=g(noise(),1250,.25),[,groan]=h(noise(),fall(t,190,95,1.3)+14*Math.sin(tau*2.3*t),.07)
   return Math.tanh(2*(low*1.7*hit(t,.004,.5)+Math.sin(tau*fall(t,58,24,4)*t)*hit(t,.004,.55)+rattle*.1*hit(t,.05,.5)*(Math.sin(tau*(23+v*4)*t)>.3?1:.15)+groan*.35*hit(t,.25,.7)))
  }
 }],
 // A round or a fighter going past the lens.
 whizz:[.5,4,(noise,v)=>{
  const f=filter()
  return t=>{
   const u=(t-.2)/.075,near=1/(1+u*u),hz=(1500+v*330)*(1-.33*Math.tanh(u*1.1))
   const [,air]=f(noise(),hz,.16)
   return Math.tanh(1.4*(air*.8+.22*Math.sin(tau*hz*.5*t))*near)*Math.min(1,(.5-t)*12)
  }
 }],
 flyby:[2.2,3,(noise,v)=>{
  let a=0;const f=filter(),g=filter()
  return t=>{
   const u=(t-.85)/.26,near=1/(1+u*u),bend=1-.24*Math.tanh(u*.9)
   a+=tau*(112+v*17)*bend/rate
   const roar=Math.sin(a+1.9*Math.sin(a*.5))+.5*Math.sin(a*3.02)+.3*Math.sin(a*5.1)
   const [low,air]=f(noise(),1150*bend,.5),[deep]=g(noise(),210*bend,.7)
   return Math.tanh(1.5*(roar*.38+air*.55+low*.3+deep*.9))*near*Math.min(1,t*5,(2.2-t)*3)
  }
 }],
 // Concordia's alarm: three rising calls.
 alarm:[2.7,1,()=>{
  let a=0;const f=filter()
  return t=>{
   const u=t%.9,hz=u<.62?330+250*(u/.62)**1.4:0
   a+=tau*hz/rate
   const reed=Math.tanh(3*Math.sin(a))+.4*Math.tanh(3*Math.sin(a*1.5))
   const [low]=f(reed,2100,.7)
   return .6*low*Math.min(1,u*40,Math.max(0,(.62-u)*24))
  }
 }]
}
function blast(noise,{crack,sub,body,tail,pops,length,after=[]}){
 const f=filter(),g=filter(),h=filter(),d=filter()
 // Debris: short ticks, thinning out as the fire dies down.
 const bits=Array.from({length:pops},()=>[.12+Math.abs(noise())**1.7*length*.72,.25+.75*Math.abs(noise()),.002+.014*Math.abs(noise())]).sort((a,b)=>a[0]-b[0])
 let phase=0,first=0
 return t=>{
  const [,snap]=f(noise(),crack,.9),[low]=g(noise(),fall(t,1500,85,4.2/body),.75),[rumble]=h(noise(),fall(t,210,48,1.1),.8)
  phase+=tau*fall(t,sub[0],sub[1],5/body)/rate
  let ticks=0
  while(first<bits.length&&bits[first][0]<t-.09)first++
  for(let i=first;i<bits.length&&bits[i][0]<t;i++)ticks+=bits[i][1]*Math.exp((bits[i][0]-t)/bits[i][2])
  let again=0
  for(const [i,at] of after.entries())if(t>at)again+=hit(t-at,.003,.22+.1*i)*(.75-.12*i)
  const [,sizzle]=d(noise(),2600,.8)
  const swell=.72+.28*Math.sin(tau*3.1*t+1.4*Math.sin(tau*1.3*t))
  const out=snap*.9*hit(t,.0006,.03)+low*1.5*(hit(t,.003,.3*body)+again)+Math.sin(phase)*1.05*(hit(t,.004,.55*body)+again*.5)+
   rumble*6*hit(t,.05,tail)*swell+sizzle*.34*ticks+low*.5*ticks
  return Math.tanh(2.1*out)*Math.min(1,(length-t)*2)
 }
}

// Worked out a slice at a time, so that the picture never waits for it.
function* render(name,variant){
 const [seconds,,build]=recipes[name],n=Math.ceil(seconds*rate),data=new Float32Array(n)
 const play=build(noiseFrom(127+variant*7793),variant)
 let top=0
 for(let i=0;i<n;i++){
  top=Math.max(top,Math.abs(data[i]=play(i/rate,i)))
  if(i%2048===2047)yield
 }
 // No clicks at the ends, and the same peak for all.
 for(let i=0;i<n;i++)data[i]*=.92/(top||1)*Math.min(1,(n-1-i)/400)
 return data
}
export function sample(name,variant=0){
 const job=render(name,variant)
 for(;;){const {done,value}=job.next();if(done)return value}
}
export const sounds=Object.fromEntries(Object.entries(recipes).map(([k,[seconds,variants]])=>[k,{seconds,variants}]))

// A large dark hall: what the ear expects from something very big.
function hall(audio){
 const n=Math.ceil(audio.sampleRate*2.6),buffer=audio.createBuffer(2,n,audio.sampleRate)
 for(let c=0;c<2;c++){
  const noise=noiseFrom(4021+c*977),data=buffer.getChannelData(c)
  let low=0
  for(let i=0;i<n;i++){
   const t=i/audio.sampleRate
   low+=(.42*Math.exp(-t*1.5)+.03)*(noise()-low)
   data[i]=low*Math.exp(-t*2.3)*Math.min(1,t*60)
  }
 }
 return buffer
}

// [name, level, distance at which it starts to fade, share of reverb]
const mix={
 laser:[.3,34,.1],neutron:[.34,36,.12],particle:[.3,34,.12],mass:[.34,34,.08],flak:[.34,110,.25],cannon:[.62,190,.35],
 torpedo:[.55,90,.25],shield:[.36,40,.16],hull:[.5,42,.14],burst:[.4,80,.3],explosion:[.95,130,.4],heavy:[1.25,620,.5],
 quake:[.9,1e9,.25],whizz:[.34,1e9,.06],flyby:[.42,1e9,.1],alarm:[.2,1e9,.3],
 missile:[.46,60,.18],chaff:[.34,45,.2],charge:[.55,900,.2],phase:[1.5,1500,.5]
}
const voicesAtOnce=30

export function combatAudio(audio){
 const buffers=new Map(),last=new Map(),active=new Set(),turns={}
 const bus=audio.createGain(),wall=audio.createBiquadFilter(),squeeze=audio.createDynamicsCompressor(),wet=audio.createGain()
 wall.type='lowpass';wall.frequency.value=18000
 squeeze.threshold.value=-15;squeeze.ratio.value=5;squeeze.attack.value=.004;squeeze.release.value=.24
 bus.connect(wall).connect(squeeze).connect(audio.destination)
 let room=null
 // Prepare the sounds in the quiet moments after startup, most urgent first.
 const todo=Object.entries(sounds).flatMap(([name,{variants}])=>Array.from({length:variants},(_,i)=>[i,name])).sort((a,b)=>a[0]-b[0])
 const idle=globalThis.requestIdleCallback??(f=>setTimeout(()=>f(),30))
 let job=null
 const prepare=deadline=>{
  if(!room){
   room=audio.createConvolver();room.buffer=hall(audio)
   wet.connect(room).connect(wall)
  }
  const end=performance.now()+Math.min(9,Math.max(3,deadline?.timeRemaining?.()??5))
  while(performance.now()<end&&(job||todo.length)){
   if(!job){const [variant,name]=todo.shift();job={key:name+variant,steps:render(name,variant)}}
   const {done,value}=job.steps.next()
   if(!done)continue
   const b=audio.createBuffer(1,value.length,rate)
   b.copyToChannel(value,0)
   buffers.set(job.key,b)
   job=null
  }
  if(job||todo.length)idle(prepare,{timeout:200})
 }
 idle(prepare)

 // Where the listener is: the lens, and whether there is a hull around it.
 let ear={x:0,y:0,z:0},right={x:1,y:0,z:0},inside='open'
 const place=at=>{
  if(!at)return [0,0]
  const x=at[0]-ear.x,y=at[1]-ear.y,z=at[2]-ear.z,d=Math.hypot(x,y,z)
  return [d,d>1?(x*right.x+y*right.y+z*right.z)/d*Math.min(1,d/14):0]
 }
 function play(name,at,{gain=1,wait=0,speed=1,gap=.04,exact=false}={}){
  if(audio.state!=='running')return
  const now=audio.currentTime,[level,near,echo]=mix[name],[d,side]=place(at)
  if(now+wait-(last.get(name)??-9)<gap)return
  const loud=level*gain/(1+Math.max(0,d-near)/near*.85)
  if(loud<.006)return
  // When it gets crowded, small distant sounds are the first to go.
  if(active.size>=voicesAtOnce&&loud<.12)return
  let turn=((turns[name]??-1)+1)%sounds[name].variants
  if(!buffers.has(name+turn))turn=0
  if(!buffers.has(name+turn))return
  turns[name]=turn
  last.set(name,now+wait)
  const voice=audio.createBufferSource(),amp=audio.createGain(),dull=audio.createBiquadFilter(),pan=audio.createStereoPanner()
  voice.buffer=buffers.get(name+turn)
  voice.playbackRate.value=speed*(exact?1:.95+.1*Math.random())
  amp.gain.value=loud
  dull.type='lowpass';dull.frequency.value=Math.max(420,17000/(1+d/Math.max(160,near*1.6)))
  pan.pan.value=Math.max(-.85,Math.min(.85,side))
  voice.connect(dull).connect(amp).connect(pan).connect(bus)
  const send=audio.createGain()
  send.gain.value=echo*(1+Math.min(1.5,d/600))
  pan.connect(send).connect(wet)
  active.add(voice)
  voice.onended=()=>{active.delete(voice);for(const n of [voice,amp,dull,pan,send])n.disconnect()}
  voice.start(now+wait)
  return {stop(){amp.gain.setTargetAtTime(0,audio.currentTime,.12);voice.stop(audio.currentTime+.6)}}
 }
 let hum=null
 const passed=new Map()
 function effect(e){
  if(audio.state!=='running')return
  if(e.missile){if(e.life>=e.duration-1)play('missile',e.from??e.to,{speed:e.enemy?.85:1})}
  else if(e.chaff)play('chaff',e.to)
  else if(e.hum){hum?.stop();hum=play('charge',e.to,{exact:true})}
  else if(e.ptc){
   hum?.stop();hum=null
   play('phase',e.from,{exact:true})
   if(inside!=='open')play('quake',null,{gain:1.2})
  }
  else if(e.stoppedBlast)play('explosion',e.to,{gain:.9})
  else if(e.airburst)play('burst',e.to,{gain:.45+e.airburst*.02,gap:.05})
  else if(e.impact){
   play('heavy',e.to,{gain:.8,speed:1.25})
   if(inside!=='open'&&e.on==='carrier')play('quake',null,{gain:1.1})
  }else if(e.blast){
   if(e.length>=500){
    // A starbase burns from the outside in for three seconds first.
    for(let i=0;i<9;i++)play('explosion',e.to,{gain:.85,wait:i*.34,speed:.72+.05*(i%4),gap:.05})
    play('heavy',e.to,{wait:3.15,speed:.7,gain:1.5})
    play('heavy',e.to,{wait:3.9,speed:.55,gain:1.2})
    play('phase',e.to,{wait:3.2,speed:.5,gain:.7,exact:true})
   }else if(e.blast>=70){
    // The hull gives way along its length, then the core lets go.
    for(let i=0;i<5;i++)play('explosion',e.to,{gain:.8,wait:i*.16,speed:.8+.07*i,gap:.05})
    play('heavy',e.to,{wait:.76,speed:.92})
   }else play('explosion',e.to,{gain:.95,speed:e.blast>24?.88:1})
  }else if(e.spark){
   if(e.burst)play('explosion',e.to,{gain:.6,speed:1.25})
   else if(e.size)play('explosion',e.to,{gain:e.size>12?.62:.3,speed:e.size>12?.9:1.35,gap:.09})
   else if(e.on!=null){
    play(e.shield?'shield':'hull',e.to)
    if(e.on==='carrier'&&inside==='bridge')play('quake',null,{gain:.16,gap:.5})
   }
  }else if(e.torpedo){if(e.life>=e.duration-1)play('torpedo',e.from)}
  else if(e.mounts&&!e.stray){
   const gun=e.mounts[0][0],banks=new Set(e.mounts.map(([g])=>g))
   if(e.defense)play('flak',e.from,{gain:1.2})
   else if(e.shell)play('flak',e.from,{gain:.7,speed:1.15,gap:.07})
   else if(e.amg){
    play('cannon',e.from,{gain:1.35,speed:.72,gap:.06})
    if(inside==='bridge'&&e.by==='carrier')play('quake',null,{gain:.13,speed:1.3,gap:.3})
   }else if(gun==='flak')play('cannon',e.from,{gap:.06})
   else for(const g of banks)play(g,e.from,{gain:(e.enemy?.9:1)/Math.sqrt(banks.size),speed:e.enemy?.86:1})
   pass(e)
  }
 }
 // A round that goes by close to the lens can be heard doing so.
 function pass(e){
  const v=e.to.map((k,i)=>k-e.from[i]),p=[ear.x-e.from[0],ear.y-e.from[1],ear.z-e.from[2]]
  const u=(p[0]*v[0]+p[1]*v[1]+p[2]*v[2])/(v[0]**2+v[1]**2+v[2]**2||1)
  if(u<.12||u>1.6)return
  const at=e.from.map((k,i)=>k+v[i]*u),[d]=place(at)
  if(d<16)play('whizz',at,{gain:1/(1+d/5),wait:Math.max(0,u*e.duration/60-.2),gap:.06})
 }
 return {
  effect,
  play,
  alarm(){play('alarm',null,{gain:inside==='open'?.4:1,gap:20})},
  // Once a frame, before the sounds of the next one.
  listen(camera,where,ships=[],charging=true){
   if(hum&&!charging){hum.stop();hum=null}
   ear=camera.position
   const m=camera.matrixWorld.elements
   right={x:m[0],y:m[1],z:m[2]}
   if(where!==inside){
    inside=where
    const t=audio.currentTime
    wall.frequency.setTargetAtTime({open:18000,cockpit:5200,bridge:1500,hangar:900}[where]??18000,t,.06)
    bus.gain.setTargetAtTime({open:1,cockpit:.85,bridge:.7,hangar:.5}[where]??1,t,.06)
   }
   if(where!=='open'&&where!=='cockpit'||audio.state!=='running')return
   for(const a of ships){
    const d=Math.hypot(a.x-ear.x,a.y-ear.y,a.z-ear.z),p=passed.get(a)
    const closing=p?p.d-d:0
    // Start early enough that the loudest moment falls on the nearest one.
    if(p&&!p.done&&d<95&&closing>.35&&!a.capital){
     p.done=true
     play('flyby',[a.x,a.y,a.z],{gain:1.1/(1+d/70),gap:.35,speed:a.length>9?.8:1})
    }
    if(d>190)passed.set(a,{d,done:false});else passed.set(a,{d,done:p?.done??true})
   }
   if(passed.size>60)passed.clear()
  },
  stop(){
   for(const voice of active)voice.stop()
   active.clear();last.clear()
  }
 }
}
