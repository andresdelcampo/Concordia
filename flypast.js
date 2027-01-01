import {routeFor} from './missions.js'

// After a fight that was won, the pair with the most kills comes home down the
// length of the deck, over the bridge, with a roll for the crew.
const rad=Math.PI/180
const height=78,start=-1150,finish=430,pace=150
const rolling=[-330,-90]
const local=(s,a)=>{
 const c=Math.cos(s.h*rad),b=Math.sin(s.h*rad),x=a.x-s.x,z=a.z-s.z
 return [x*c+z*b,a.y-(s.y??0),z*c-x*b]
}
const fitToShow=(s,a)=>a.mode==='patrol'&&a.mission==='patrol'&&a.u>1.6&&!a.fault&&!a.battle?.disabled&&a.battle?.limp==null&&
 (a.fuel??100)>18&&!routeFor(s,a)&&s.stick?.i!==a.i

export function honour(s,craft,tally,tick){
 // A treat, not a routine: once in ten minutes at most.
 if(tick-s.flownAt<60*600)return false
 if(s.flypast||s.jump||s.strike||s.ops.incident||s.ops.silent)return false
 const score=n=>(tally[n*2]??0)+(tally[n*2+1]??0)
 const team=[0,1,2].filter(n=>score(n)&&[craft[n*2],craft[n*2+1]].every(a=>fitToShow(s,a))).sort((a,b)=>score(b)-score(a))[0]
 if(team===undefined)return false
 const lead=(tally[team*2+1]??0)>(tally[team*2]??0)?team*2+1:team*2
 s.flypast={lead,since:tick,stage:'join'}
 return true
}
export function runFlypast(s,craft,emit){
 const f=s.flypast
 if(!f)return
 const t=s.sectorTick,pair=[craft[f.lead],craft[f.lead^1]].filter(Boolean)
 const trouble=s.jump||s.ops.incident||s.raid?.contact&&s.raid.ships.some(a=>!a.gone)||s.skirmish&&!s.skirmish.done
 if(trouble||pair.length<2||!pair.every(a=>fitToShow(s,a))||t-f.since>60*75){
  for(const a of pair)delete a.spin
  delete s.flypast
  return
 }
 const c=Math.cos(s.h*rad),b=Math.sin(s.h*rad)
 const places=pair.map(a=>local(s,a))
 f.past??=places.map(p=>p[2])
 for(const [n,a] of pair.entries()){
  const p=places[n],side=n?17:0,behind=n?30:0
  const lane=[side,height+(n?5:0)]
  // Out in front of the bow first, far enough to settle on the line.
  let want
  if(f.stage==='join'){
   const aim=[lane[0]+(Math.abs(p[0])<160&&p[2]>-260?Math.sign(p[0]||1)*260:0),lane[1],start-behind]
   if(p[2]>-260&&Math.abs(p[0])<190)aim[2]=p[2]-200
   want=aim.map((v,i)=>v-p[i])
  }else want=[clamp((lane[0]-p[0])*.9,55),clamp((lane[1]-p[1])*.9,45),n?pace+clamp((places[0][2]-behind-p[2])*.8,45):pace]
  if(f.stage==='join'){
   const d=Math.max(1,Math.hypot(...want)),v=Math.min(150,40+d*.5)
   want=want.map(k=>k/d*v)
  }
  // Come about tightly with the throttle back, then open up for the run.
  const way=(p[2]-f.past[n])*60
  f.past[n]=+p[2].toFixed(4)
  if(f.stage==='run'&&way<60)want=[clamp((lane[0]-p[0])*.5,30),0,82]
  a.agile=f.stage==='join'?58:way<60?95:70
  delete a.track
  a.intercept=[want[0]*c-want[2]*b,want[1],want[0]*b+want[2]*c]
  const u=(p[2]-rolling[0])/(rolling[1]-rolling[0])
  a.spin=f.stage==='run'&&u>0&&u<1?(n?-1:1)*360*u*u*(3-2*u):0
 }
 const lead=places[0]
 if(f.stage==='join'&&lead[2]<start+130&&Math.hypot(lead[0],lead[1]-height)<150){f.stage='run';f.at=t;emit('flypast',pair[0].id)}
 if(f.stage==='run'&&lead[2]>finish){
  for(const a of pair)delete a.spin
  delete s.flypast
  s.flownAt=t
 }
}
const clamp=(v,m)=>Math.max(-m,Math.min(m,v))
export function checkFlypast(s,tick){
 if(s.flownAt!==undefined&&!(Number.isFinite(s.flownAt)&&s.flownAt<=tick))delete s.flownAt
 const f=s.flypast
 if(f===undefined)return
 if(!f||!Number.isInteger(f.lead)||f.lead<0||f.lead>5||!['join','run'].includes(f.stage)||
  !Number.isFinite(f.since)||f.since>tick||f.past&&!(Array.isArray(f.past)&&f.past.every(Number.isFinite)))delete s.flypast
}
