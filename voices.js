// Recorded lines. Voices.bin is a JSON index followed by MP3 clips, built by
// tools/pack-voices.py. Radio clips already carry the radio treatment.
import bank from './Voices.bin'
import {hear,connectPlayback,transmission} from './comm-video.js'
import {radioQueue,slot,book as reserve} from './comms.js'
import {compose} from './voice-lines.js'

// These officers speak across the bridge. Everyone else comes over the radio.
const inPerson=['Sparks','Costa','Iqbal','Park','Shaw']

export function voiceLibrary(bytes=bank){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),size=view.getUint32(0,true)
 const lines=new Map()
 let at=4+size
 for(const [who,text,length] of JSON.parse(new TextDecoder().decode(bytes.subarray(4,at)))){
  lines.set(who+'|'+text,bytes.subarray(at,at+=length))
 }
 if(at!==bytes.byteLength)throw Error('Invalid voice bank')
 return lines
}
export function createVoices(ctx,lines=voiceLibrary()){
 const decoded=new Map(),out=ctx.createGain()
 out.gain.value=.8;out.connect(ctx.destination)
 let playing=[],turn=0,localLine,synthetic,queue=Promise.resolve()
 connectPlayback(()=>{
  const now=ctx.currentTime
  const source=playing.find(p=>now>=p.startTime&&now<p.startTime+p.buffer.duration)
  if(source)return transmission(source.who,source.text,now-source.startTime)
  return synthetic?transmission(synthetic.who,synthetic.text,now-synthetic.start):null
 })
 function follow(voice,who){
  voice.onstart=()=>{synthetic={voice,who,text:voice.text,start:ctx.currentTime}}
  voice.onend=voice.onerror=()=>{
   if(synthetic?.voice===voice)synthetic=null
   if(localLine===voice)localLine=null
  }
 }
 function silence(){
  if(localLine)globalThis.speechSynthesis?.cancel()
  localLine=synthetic=null
 }
 const q=radioQueue()
 const load=key=>ctx.decodeAudioData(lines.get(key).slice().buffer)
 // Join phrases into one call. Radio calls get one key click, one bed of static
 // and one squelch tail, as a line recorded whole has.
 async function join(who,text){
  const parts=compose(lines,who,text),air=!inPerson.includes(who)
  const clips=await Promise.all([...parts.map(p=>p.key),...(air?['|+open','|+bed','|+close']:[])].map(load))
  // MP3 pads each clip with silence. The static is quieter than any voice.
  const sound=clips.map((c,i)=>{
   const x=c.getChannelData(0),floor=i===parts.length+1?.0002:.0015
   let a=0,b=x.length
   while(a<b&&Math.abs(x[a])<floor)a++
   while(b>a&&Math.abs(x[b-1])<floor)b--
   return x.subarray(a,b)
  })
  const rate=clips[0].sampleRate,[open,bed,close]=sound.slice(parts.length)
  let end=open?.length??0
  const starts=parts.map((p,i)=>{const at=end;end+=sound[i].length+Math.round(p.pause*rate);return at})
  const clip=ctx.createBuffer(1,end+(close?.length??0),rate),out=clip.getChannelData(0)
  starts.forEach((at,i)=>out.set(sound[i],at))
  if(air){
   for(let i=open.length;i<end;i++)out[i]+=bed[i%bed.length]
   out.set(open);out.set(close,end)
  }
  return clip
 }
 const recorded=(who,text)=>lines.has(who+'|'+text)||!!compose(lines,who,text)
 const decode=key=>{
  const [who,text]=key.split('|')
  if(!decoded.has(key))decoded.set(key,(lines.has(key)?load(key):join(who,text)).then(clip=>{
   hear(who.replace('Major ',''),text,{samples:clip.getChannelData(0),rate:clip.sampleRate})
   return clip
  }))
  return decoded.get(key)
 }
 function stop(){
  silence()
  turn++;queue=Promise.resolve()
  for(const p of playing)p.stop()
  playing=[];q.lines=[];q.free=0
 }
 // Lines wait for each other, as radio calls do. An urgent one cuts in, and a
 // stale or timed one may be skipped (see slot in comms.js). Traffic that can't
 // wait for a watch report cuts it off.
 function say(who,text,urgent=false,timing,watch=false){
  const key=who+'|'+text
  if(!recorded(who,text))return false
  if(urgent)stop()
  const mine=turn
  // Decode in parallel, but reserve air time in request order. Otherwise
  // a short clearance can overtake its longer inbound request.
  const pending=decode(key)
  queue=queue.then(()=>pending).then(clip=>{
   if(mine!==turn)return
   let start=slot(q,ctx.currentTime,clip.duration,timing)
   const reports=playing.filter(p=>p.watch)
   if(start===null&&!watch&&reports.length){
    for(const p of reports)p.stop()
    playing=playing.filter(p=>!p.watch)
    q.lines=q.lines.filter(l=>!reports.some(p=>p.air===l))
    q.free=Math.max(0,...q.lines.map(([,to])=>to))
    start=slot(q,ctx.currentTime,clip.duration,timing)
   }
   if(start===null)return
   // Recorded traffic and timed landing calls always have precedence.
   silence()
   const source=ctx.createBufferSource()
   source.buffer=clip;source.connect(out);source.start(start)
   source.watch=watch;source.air=q.lines.at(-1)
   source.who=who;source.text=text;source.startTime=start
   playing.push(source)
   source.onended=()=>{playing=playing.filter(p=>p!==source)}
  }).catch(e=>console.warn('Voice line failed',key,e))
  return true
 }
 // Keep the air clear for a line due in delay seconds.
 function book(who,text,delay){
  const key=who+'|'+text,asked=ctx.currentTime
  if(lines.has(key))decode(key).then(clip=>reserve(q,asked+delay,clip.duration)).catch(()=>{})
 }
 function report(line,index){
  if(say(line.by,line.text,false,{within:2.5},true))return
  // Not recorded: a shorter version, or a caption alone.
  if(line.short!==undefined&&(!line.short||say(line.by,line.short,false,{within:2.5},true)))return
  if(q.free>ctx.currentTime||playing.length)return
  const synth=globalThis.speechSynthesis
  const local=synth?.getVoices().filter(v=>v.localService&&v.lang.startsWith('en'))
  if(!local?.length||synth.speaking||synth.pending||q.booked.some(([from,to])=>from<ctx.currentTime+5&&to>ctx.currentTime))return
  const voice=localLine=new SpeechSynthesisUtterance(line.text)
  voice.voice=local[index%local.length];voice.rate=1.16;voice.pitch=.87+index*.04
  follow(voice,line.by)
  synth.speak(voice)
 }
 return {say,stop,book,report,follow,has:recorded,busy:()=>q.free>ctx.currentTime}
}
