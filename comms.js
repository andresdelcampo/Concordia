import {names} from './patrol.js'
import {alsCall} from './flight.js'
export const messages={
 mayday:'Losing thrust. Requesting approach.',priority:'You are cleared to land.',reception:'Emergency team to deck',
 escort:'Wingman escorting',final:'On final',shutdown:'Engine offline',diagnosis:'Checking propulsion',
 transfer:'Moving to maintenance',replacement:'Reserve dispatched',assigned:'Relief pilot assigned',overhaul:'Component overhaul',
 repair:'Replacing regulator',tested:'Power check good',restored:'Returned to duty',
 walkout:'Report to the Flight Deck for immediate launch!',boarding:'Boarding',canopy:'Seal canopy',startup:'Ready to taxi',
 clear:'All systems green.',departed:'Launching',inbound:'Requesting landing clearance.',waveOff:'Stay in a parked orbit.',
 landing:'You are cleared to land.',secured:'Glad you made it back alive, sir.',inspection:'Inspecting airframe',ready:'Ready for flight',
 watch:'Scramble fighters!',patrol:'Scramble fighters!',recover:'Return to base.',recallPair:'Return to base.',
 form:'Form on my wing.',formed:'Ready to AutoNav on your mark.',
 engaged:'ALS linked and engaged. Three, two, one, mark!',
 navigate:'Course laid in.',power:'Power transferred.',alert:'Attention, all hands! Battle stations! This is not a drill!',
 jump:'Signal Jump Alert throughout the ship.',jumpReady:'All stations reporting ready for Jump.',
 rescue:'Search and Rescue dispatched.',
 // Caernarvon Station's lower ring. The station's comms officer answers.
 stationInbound:'Requesting landing clearance.',stationCleared:'You are cleared to land.',
 stationParked:'Welcome aboard Caernarvon.',stationLaunch:'You are cleared for launch.',
 gettysburgInbound:'Requesting landing clearance.',gettysburgCleared:'Both lanes clear.',
 gettysburgParked:'Welcome aboard Gettysburg.',gettysburgLaunch:'You are cleared for launch.'
}

// A flight that recovers together makes one set of landing calls: the first
// fighter of the pair asks for clearance and gets the ALS countdown, and its
// wingman follows on the same clearance without repeating them, or being told
// to hold once the flight is cleared.
export const landingCalls=['inbound','waveOff','landing','engaged'],together=30
export function echo(log,e,craft){
 if(!landingCalls.includes(e.type))return false
 const a=craft.find(f=>f.id===e.id),mate=a&&craft.find(f=>f.i===(a.i^1))
 if(!mate)return false
 const at=log.findIndex(f=>f.tick===e.tick&&f.type===e.type&&f.id===e.id)
 return (at<0?log:log.slice(0,at)).some(f=>(f.type===e.type||e.type==='waveOff'&&f.type==='landing')&&f.id===mate.id&&f.tick<=e.tick&&e.tick-f.tick<together*60)
}
export const stationCalls=['stationCleared','stationParked','stationLaunch']
export function speaker(type,a){
 if(type==='gettysburgInbound')return a.pilot.callsign
 if(type.startsWith('gettysburg'))return 'TCS Gettysburg'
 if(stationCalls.includes(type))return a?.visit?.stationName??'Caernarvon Station'
 if(type==='stationInbound')return a.pilot.callsign
 if(['form','formed','clear','mayday','inbound','startup','departed','boarding'].includes(type))return a.pilot.callsign
 if(['patrol','watch','recover','recallPair','walkout'].includes(type))return 'Angel'
 if(['inbound','landing','waveOff','priority','engaged','alert','jumpReady'].includes(type))return 'Major Edmond'
 // Sparks works on the deck. She greets a pilot in person after landing and
 // never uses the radio. Other deck events are status lines without a voice.
 return type==='navigate'?'Costa':type==='power'?'Iqbal':type==='secured'?'Sparks':'Deck'
}
// Radio silence quiets the fighters' own chatter. Deck traffic, landing
// control, Angel's orders and Sparks in person carry on.
export const silenced=(type,s)=>!!s.ops?.silent&&['clear','form','formed'].includes(type)
// Sparks saves "Glad you made it back alive" for close calls: an emergency
// landing or a badly worn airframe, and about one routine landing in eight.
export const closeCall=a=>!!a.fault||(a.frame?.condition??100)<45
export const greets=a=>closeCall(a)||((a.pilot?.sorties??0)*5+(a.i??0)*3)%8===0
export const onRadio=(type,a)=>!['Sparks','Deck','Costa','Iqbal'].includes(speaker(type,a))
const bays=['One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten']
export function phrase(type,a,relay){
 const flight=names[(a?.i??0)>>1]
 if(type==='gettysburgInbound')return 'Gettysburg, this is '+flight+' One, requesting landing clearance.'
 if(type==='gettysburgCleared')return flight+' flight, Gettysburg. Both lanes clear. You are cleared to land.'
 if(type==='gettysburgParked')return 'Welcome aboard Gettysburg, '+flight+' flight.'
 if(type==='gettysburgLaunch')return flight+' flight, cleared for launch. Return to Concordia.'
 const base=a?.visit?.stationName??'Caernarvon'
 if(type==='stationInbound')return base+', this is '+flight+' One, requesting landing clearance.'
 if(type==='stationCleared')return flight+' One, '+base+'. You are cleared to land in Bay '+bays[relay-1]+'.'
 if(type==='stationParked')return 'Welcome aboard '+base+', '+flight+' flight.'
 if(type==='stationLaunch')return flight+' flight, you are cleared for launch. Safe flight back to Concordia.'
 if(type==='inbound')return 'Concordia, this is '+names[a.i>>1]+(a.i%2?' Two':' One')+', requesting landing clearance.'
 if(type==='mayday')return 'Concordia, this is '+a.pilot.callsign+'. '+messages[type]
 return messages[type]
}
// Radio lines wait for each other, and for the ALS countdown, which is booked
// with the landing clearance. A line that would start more than within seconds late
// is stale and skipped. The countdown must start on time, so it may only wait
// for a line already playing, and ignores its own booking.
export const radioQueue=()=>({free:0,lines:[],booked:[]})
export function book(q,from,length){q.booked.push([from,from+length+.15])}
export function slot(q,now,length,{within=4,timed=false}={}){
 q.lines=q.lines.filter(([,to])=>to>now);q.booked=q.booked.filter(([,to])=>to>now)
 let start=Math.max(now,q.free)
 if(timed){
  q.booked=q.booked.filter(([from])=>Math.abs(from-now)>1)
  start=Math.max(now,...q.lines.filter(([from])=>from<=now).map(([,to])=>to))
 }else for(const [from,to] of q.booked.sort((a,b)=>a[0]-b[0]))if(start<to&&start+length+.15>from)start=to
 if(start-now>within)return null
 q.lines.push([start,start+length+.15]);q.free=Math.max(q.free,start+length+.15)
 return start
}
export function radio(ctx,recorded){
 const spoken=new Map()
 let last=-1
 // Off 1× the ALS countdown cannot match the touchdown, so it is neither
 // booked nor played (live is false).
 return (type,a,live=true,relay)=>{
  const now=ctx.currentTime
  if(type==='canopy'||type==='inspection'||type==='boarding'){
   if(now-last<.3)return
   last=now
   const motor=ctx.createOscillator(),gain=ctx.createGain()
   motor.type='triangle';motor.frequency.value=type==='boarding'?210:135
   motor.frequency.exponentialRampToValueAtTime(56,now+.65)
   gain.gain.value=.0001;gain.gain.linearRampToValueAtTime(.055,now+.08)
   gain.gain.exponentialRampToValueAtTime(.0001,now+.73)
   motor.connect(gain).connect(ctx.destination);motor.start();motor.stop(now+.75)
   return
  }
  if(type==='engaged'&&!live)return
  if(type==='secured'&&!greets(a))return
  if(live&&type==='landing'&&a.deck?.als!==undefined)recorded?.book?.('Major Edmond',messages.engaged,alsCall)
  if(!messages[type]||speaker(type,a)==='Deck'||['boarding','startup','departed','escort','final','ready','assigned','transfer','replacement','diagnosis','restored'].includes(type))return
  if(now-(spoken.get(type)??-100)<5)return
  if(type==='walkout'&&(recorded?.busy()||globalThis.speechSynthesis?.pending))return
  spoken.set(type,now)
  // Sparks greets pilots as they climb down, or not at all.
  const name=speaker(type,a),urgent=['mayday','recover','watch','patrol'].includes(type)
  // Allow a complete inbound call before clearance and both lines before
  // formation chatter. Timed ALS still owns its reserved slot.
  const timing=type==='engaged'?{within:.25,timed:true}:type==='secured'?{within:1}:
   type==='landing'||type==='stationCleared'?{within:5.2}:type==='form'||type==='formed'?{within:7.5}:{}
  if(recorded?.say(name,phrase(type,a,relay),urgent,timing))return
  // Nobody has recorded these two stations yet. Their title cards carry the call.
  if(/^(Olympus|Pembroke)/.test(a?.visit?.stationName))return
  // A line without a recording falls back to the browser voice.
  if(!globalThis.speechSynthesis)return
  const line=new SpeechSynthesisUtterance(phrase(type,a,relay))
  const voices=speechSynthesis.getVoices().filter(v=>v.localService&&v.lang.startsWith('en'))
  const n=['Major Edmond','Angel','Sparks','Costa','Iqbal'].indexOf(name)
  const id=n<0?5+a.i:n
  if(voices.length)line.voice=voices[id%voices.length]
  line.lang='en-US';line.rate=[1.13,1.21,.98,1.05,1.16][id%5];line.pitch=.82+(id%6)*.075
  if(urgent)speechSynthesis.cancel()
  recorded?.follow?.(line,name)
  speechSynthesis.speak(line)
 }
}
