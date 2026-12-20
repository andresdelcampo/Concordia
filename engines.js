import samples from './Engines.bin'
import {position} from './storage.js'
import {stand,local,railAlignment} from './flight.js'
import {ignition} from './deck.js'
import {Vector3} from 'three'

// Armada DAD records retain their original sample rate and signed PCM.
function decode(ctx){
 const header=new DataView(samples.buffer,samples.byteOffset,samples.length)
 const buffers=[]
 for(let offset=0;offset<samples.length;){
  const length=header.getUint32(offset,true),rate=header.getUint16(offset+4,true)
  const pcm=new Int8Array(samples.buffer,samples.byteOffset+offset+32,length)
  const buffer=ctx.createBuffer(1,length,rate),out=buffer.getChannelData(0)
  for(let i=0;i<length;i++)out[i]=pcm[i]/128
  buffers.push(buffer)
  offset+=32+length
 }
 return buffers
}

// In-place radix-2 FFT on separate real and imaginary arrays.
function fft(re,im,inverse=false){
 const n=re.length
 for(let i=1,j=0;i<n;i++){
  let bit=n>>1
  for(;j&bit;bit>>=1)j^=bit
  j^=bit
  if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}
 }
 for(let size=2;size<=n;size<<=1){
  const step=(inverse?2:-2)*Math.PI/size,half=size>>1
  for(let start=0;start<n;start+=size)for(let k=0;k<half;k++){
   const c=Math.cos(step*k),s=Math.sin(step*k),a=start+k,b=a+half
   const r=re[b]*c-im[b]*s,q=re[b]*s+im[b]*c
   re[b]=re[a]-r;im[b]=im[a]-q;re[a]+=r;im[a]+=q
  }
 }
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}
}

// Armada's rumble is a short swelling recording: looping a slice of it
// repeats its loudness swings every second. Instead, resynthesise a long
// loop with the same averaged spectrum and a steady envelope, a different
// one for each engine so formations do not phase against each other.
function spectrum(data,start){
 const size=2048,power=new Float64Array(size/2+1)
 let count=0
 for(let at=start;at+size<=data.length;at+=size/4,count++){
  const re=new Float64Array(size),im=new Float64Array(size)
  for(let i=0;i<size;i++)re[i]=data[at+i]*(.5-.5*Math.cos(2*Math.PI*i/(size-1)))
  fft(re,im)
  for(let k=0;k<=size/2;k++)power[k]+=re[k]*re[k]+im[k]*im[k]
 }
 return power.map(p=>p/count)
}

function steady(ctx,buffer,seed){
 const data=buffer.getChannelData(0),start=20500,n=32768
 const power=spectrum(data,start),target=new Float64Array(n)
 for(let k=0;k<=n/2;k++){
  const at=k/n*2048,i=Math.min(1023,Math.floor(at)),t=at-i
  target[k]=target[(n-k)%n]=Math.sqrt(power[i]*(1-t)+power[i+1]*t)
 }
 target[0]=0
 const re=new Float64Array(n),im=new Float64Array(n)
 const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
 const shape=()=>{
  for(let k=0;k<n;k++){
   const m=Math.hypot(re[k],im[k])||1
   re[k]*=target[k]/m;im[k]*=target[k]/m
  }
 }
 for(let k=1;k<n/2;k++){
  const a=2*Math.PI*random()
  re[k]=re[n-k]=target[k]*Math.cos(a);im[k]=target[k]*Math.sin(a);im[n-k]=-im[k]
 }
 fft(re,im,true)
 // Alternate between flattening the envelope (via the analytic signal)
 // and restoring the spectrum: noise with the same colour, without swells.
 for(let pass=0;pass<6;pass++){
  for(let k=0;k<n;k++)im[k]=0
  fft(re,im)
  shape()
  for(let k=n/2+1;k<n;k++)re[k]=im[k]=0
  for(let k=1;k<n/2;k++){re[k]*=2;im[k]*=2}
  fft(re,im,true)
  for(let k=0;k<n;k++){
   const e=Math.hypot(re[k],im[k])||1
   re[k]/=e;im[k]=0
  }
 }
 fft(re,im);shape();fft(re,im,true)
 let source=0,result=0
 for(let i=start;i<data.length;i++)source+=data[i]*data[i]
 for(let i=0;i<n;i++)result+=re[i]*re[i]
 const scale=Math.sqrt(source/(data.length-start)/(result/n))
 const loop=ctx.createBuffer(1,n,buffer.sampleRate),out=loop.getChannelData(0)
 for(let i=0;i<n;i++)out[i]=re[i]*scale
 return loop
}

export function engineMix(ctx,craft){
 const [launch,pass,brake,rumble]=decode(ctx)
 const loops=[65,977,4021].map(seed=>steady(ctx,rumble,seed))
 const mix=ctx.createGain()
 mix.gain.value=0
 mix.connect(ctx.destination)
 const ease=(param,value,seconds=.1)=>param.setTargetAtTime(value,ctx.currentTime,seconds)
 function voice(index){
  const level=ctx.createGain(),pan=ctx.createStereoPanner(),tone=ctx.createBiquadFilter()
  const drive=ctx.createBufferSource(),bed=ctx.createGain()
  level.gain.value=0
  tone.type='lowpass';tone.Q.value=.4
  const loop=loops[index%loops.length]
  drive.buffer=loop;drive.loop=true
  drive.connect(bed).connect(tone).connect(level).connect(pan).connect(mix)
  drive.start(0,index*.19%loop.duration)
  let burst
  function play(buffer,rate,offset=0){
   if(burst)burst.stop()
   burst=ctx.createBufferSource()
   burst.buffer=buffer;burst.playbackRate.value=rate
   burst.connect(tone);burst.start(0,offset)
  }
  function update(volume,direction,frequency,speed,strength){
   ease(level.gain,volume,.055);ease(pan.pan,direction,.08)
   ease(tone.frequency,frequency);ease(drive.playbackRate,speed,.16)
   ease(bed.gain,strength)
  }
  return {update,play,previous:Infinity,armed:true,phase:''}
 }
 const lift=voice(8),carrier=voice(0),wing=craft.map((a,i)=>voice(i+1))
 // Filtered ventilation fills the quiet gap between engine cycles indoors.
 const air=ctx.createBufferSource(),duct=ctx.createBiquadFilter(),room=ctx.createGain()
 const hiss=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
 let seed=65
 const pcm=hiss.getChannelData(0)
 for(let i=0;i<pcm.length;i++)pcm[i]=((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1)
 air.buffer=hiss;air.loop=true;duct.frequency.value=720;room.gain.value=0
 air.connect(duct).connect(room).connect(mix);air.start()
 const delta=new Vector3(),right=new Vector3()
 return function update(s,camera,focus,paused,bridge=false){
  ease(mix.gain,paused||s.model!==1?0:1,.045)
  if(paused||s.model!==1)return
  right.set(1,0,0).applyQuaternion(camera.quaternion)
  const distance=delta.set(s.x,0,s.z).sub(camera.position).length()
  const z=delta.z*Math.cos(s.h*Math.PI/180)-delta.x*Math.sin(s.h*Math.PI/180)
  const inside=camera.position.y>5&&camera.position.y<16&&z<-46&&z>-87&&distance<95
  const m=s.ops?.move
  if(m&&inside){
   const [x,y,z]=position(m,stand(m.stand))
   const range=delta.copy(local(s,x,y,z)).sub(camera.position).length()
   lift.update(.11/(1+range/16),delta.dot(right)/Math.max(1,range),920,.72+.09*Math.sin(m.elapsed/31),.82)
  }else lift.update(0,0,500,.6,0)
  const maintenance=inside&&craft.some(a=>a.fault==='repair'||a.fault==='inspection')
  ease(room.gain,bridge?.041:maintenance?.079+.018*Math.sin(ctx.currentTime*9):inside?.066:0,.35)
  ease(duct.frequency,bridge?1650:maintenance?2350:720,.25)
  const speed=Math.hypot(s.vx,s.vz),thrust=Math.max(0,Math.min(s.speed,s.power[0]*8)-speed)
  carrier.update((.14+Math.min(.15,thrust*.015))/(1+distance/480),0,440+speed*8,.52+speed*.006,1)
  craft.forEach((a,i)=>{
   const v=wing[i],close=i===focus
   const range=delta.copy(a).sub(camera.position).length()
   const direction=delta.dot(right)/Math.max(1,range)
   const velocity=Math.hypot(a.vx-s.vx,a.vy,a.vz-s.vz)
   const power=Math.min(1,velocity/145)
   const start=railAlignment+(s.model===1?ignition:0)
   const phase=a.mode==='launch'&&a.u>=start?'boost':
    a.mode==='land'&&a.u>=2&&a.u<5?'brake':a.mode
   const near=1/(1+(range/54)**1.65)
   const idle=Math.min(1,Math.max(0,(a.deck.prep-384)/108))
   const gain=a.mode==='away'?0:a.mode==='bay'?idle*(close?.27:.14*near):
    phase==='launch'&&s.model===1?(close?.27:.14*near):close?.32:.25*near
   const surge=a.fault==='surge'?Math.max(0,Math.sin(ctx.currentTime*16)):1
   const occluded=bridge||inside&&range>48
   v.update(gain*(occluded?.23:1)*(.33+.67*surge),direction*.86,occluded?430:850+3900*near,
    (.75+i*.021+power*.55)*(.58+.42*surge),
    .34+power*.67+(close?.19:0))
   if(v.phase!==phase){
    if(phase==='boost'&&a.u<start+.65)v.play(launch,.91+i*.025,a.u-start)
    if(phase==='brake'&&a.u<3.6)v.play(brake,.92,a.u-2)
    v.phase=phase
   }
   if(range>160)v.armed=true
   if(v.armed&&!close&&range<100&&range<v.previous&&velocity>55&&
     (a.mode==='patrol'||a.mode==='return')){
    v.play(pass,1+power*.16,2.25)
    v.armed=false
   }
   v.previous=range
  })
 }
}
