// How a fighter pilot thinks. The situations, the choices behind them and the
// manoeuvres follow the behaviour of Wing Commander II's own pilots, as
// documented by the wc2-re project: a wing flies in formation until it is
// close, bursts apart, and then every pilot picks a manoeuvre for the
// situation. This is our own implementation at Concordia's scale, about ten
// WC2 metres to the unit.
import {specs} from './wc2-data.js'

const rad=Math.PI/180
const clamp=(v,m)=>Math.max(-m,Math.min(m,v))
const wrap=v=>((v%360)+540)%360-180
// Repeatable dice: the same tick and pilot always give the same number.
export const dice=(t,i,salt=2654435761)=>(Math.imul(t+i*379+1,salt)>>>0)/4294967296

export const nose=a=>{
 const h=a.h*rad,p=(a.pitch??0)*rad
 return [Math.sin(h)*Math.cos(p),Math.sin(p),-Math.cos(h)*Math.cos(p)]
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const gap=(a,b)=>[b.x-a.x,b.y-a.y,b.z-a.z]
const unit=v=>{const n=Math.max(1e-6,Math.hypot(...v));return v.map(k=>k/n)}

// Slower ships turn tighter, so a pilot who cannot bring the nose round eases
// the throttle, and lights the afterburner to close or to get away.
const paces={burn:3.5,full:2.5,cruise:1.65,half:1.15,brake:.7}
export const topSpeed=spec=>spec.speed*paces.full

// Where each pilot stands towards its opponent. The numbers are the rows of
// the INTELSHP table.
export function situation(a,b,hurt){
 const v=gap(a,b),range=Math.hypot(...v),to=unit(v)
 const facing=dot(nose(a),to),aspect=-dot(nose(b),to)
 let event=0
 if(range>620)event=2
 else if(facing>.55&&aspect<-.55)event=5
 else if(facing>.75&&aspect>.75)event=hurt?7:4
 else if(hurt)event=7
 else if(facing<-.7&&aspect>.88&&range<400)event=3
 else if(Math.hypot(b.vx,b.vy??0,b.vz)<20)event=1
 return {event,range,facing,aspect}
}

// Steps of [aim, throttle, seconds, degrees, climb, roll]. A turn is counted
// from the heading at the start of its step, towards the pilot's own side.
const kick=[['on','burn',1.2]]
const strafe=[['lead','attack',1.3]]
const zig=climb=>[['yaw','burn',.8,55,climb],['yaw','burn',1.1,-105,-climb],['yaw','burn',1.1,105,climb]]
const moves={
 2:[['away','burn',1.5]],                                      // veer away
 7:[['yaw','full',1.3,90],...kick],                            // turn and kick
 8:[['yaw','cruise',2,170,.6],['yaw','cruise',2,170,-.6]],     // tight loop
 9:[['on','brake',.8],['lead','half',1.6]],                    // hard brake
 10:[['yaw','burn',.9,20],['lead','brake',2]],                 // sit and spin
 11:[['yaw','full',1,90],['lead','brake',1.8]],                // turn and spin
 12:[['on','burn',1.7],['lead','half',1.8]],                   // burnout
 13:[['yaw','burn',.5,30,.4],['yaw','burn',.5,-40,-.4],['yaw','burn',.6,35]], // wobble
 14:[['on','full',1.1,0,0,360]],                               // roll over
 15:[['yaw','half',2.4,175]],                                  // hard turn
 16:[['yaw','burn',1.5,120],['yaw','brake',.9,-45],...kick],   // fish hook
 17:[['yaw','full',1.2,90,.25],...kick],                       // split
 18:[['lead','sit',1.8]],                                      // sit and fire
 19:kick,
 21:[['away','full',2,0,.2],['yaw','full',1,35],['away','full',2.2,0,-.2]], // run for it
 24:zig(0),34:zig(.6),
 26:[['lead','match',1.6]],                                    // tail and fire
 29:strafe,30:strafe,31:[['lead','attack',1.3,0,0,360]],36:strafe,48:strafe,
 37:[['away','full',1.4]],                                     // get distance
 38:[['yaw','full',1,30,.3,360],['yaw','full',.8,-50,-.3],['yaw','full',1,45,.3,360]], // corkscrew
 39:[['beside','burn',1.8]],                                   // try to tail
 40:[['behind','attack',1.6]],                                 // zip past
 41:[['yaw','burn',.9,12],...kick],
 46:[['yaw','burn',1.3,60,.2,360]]                             // break away
}
const evade=[8,15,17,19,9,7,24,14,12,16,38]

function choose(a,event,t,i,hostile,type,health,temper,skill){
 const roll=dice(t,i)*100,pick=dice(t,i,2246822507)
 const defense=()=>evade[Math.floor(pick*evade.length)]
 // Practised pilots know what they want to do; the others go by the table.
 const own=temper?.[event===5||event===1?null:event===4?'head':event===3||event===7?'evade':event===0?'chase':null]
 if(own&&dice(t,i,374761393)<(hostile?skill:.55))return own[Math.floor(pick*own.length)]
 if(hostile){
  const [chance,left,right]=specs[type].ai[event*3+(health<.35?2:health<.7?1:0)]
  const op=roll<chance?left:right
  if(op===49)return defense()
  if(op===48)return event===5?40:29
  return moves[op]?op:40
 }
 if(event===5)return 26
 if(event===2)return 39
 if(event===4)return roll<85?29:defense()
 if(event===3||event===7)return defense()
 return roll<88?40:defense()
}

// One tick of thought: the direction to fly, the speed and how hard to turn.
// The state f is plain data, so a saved dogfight continues identically.
export function think(f,a,b,t,i,type,{hostile=false,health=1,hurt=false,level=0,temper=null,skill=0}={}){
 const spec=specs[type],{event,range,facing,aspect}=situation(a,b,hurt)
 // Two ships chasing each other's tail round a circle would do it for ever.
 // Whoever loses patience first breaks the circle.
 f.stale=range<450&&Math.abs(facing)<.8&&Math.abs(aspect)<.8?(f.stale??0)+1:Math.max(0,(f.stale??0)-3)
 const start=move=>Object.assign(f,{move,event,step:0,at:t,h:a.h,side:dice(t,i,3266489917)<.5?-1:1})
 let steps=moves[f.move]
 if(f.stale>200+(i%3)*45&&!steps?.[f.step][5]){
  f.stale=0
  start([12,9,16,11][Math.floor(dice(t,i,668265263)*4)])
 }else if(!steps)start(choose(a,event,t,i,hostile,type,health,temper,skill))
 else{
  const [aim,,seconds,angle,,roll]=steps[f.step]
  // A roll is always finished.
  const turned=aim==='yaw'&&!roll&&Math.abs(wrap(f.h+f.side*angle-a.h))<9
  if(turned||t-f.at>=seconds*60){
   if(f.step+1<steps.length)Object.assign(f,{step:f.step+1,at:t,h:a.h})
   else start(choose(a,event,t,i,hostile,type,health,temper,skill))
  }else if(!roll&&event!==f.event&&t-f.at>24&&(event===5||event===3&&f.event!==7||event===7&&f.event!==3))
   start(choose(a,event,t,i,hostile,type,health,temper,skill))
 }
 steps=moves[f.move]
 const [aim,power,seconds,angle=0,climb=0,roll=0]=steps[f.step]
 const lead=Math.min(1.1,range/boltSpeed)
 const at=k=>[b.x+k*b.vx-a.x,b.y+k*(b.vy??0)-a.y,b.z+k*b.vz-a.z]
 let want
 if(aim==='lead')want=at(lead)
 else if(aim==='behind'||aim==='beside'){
  // Come in on the tail quarter instead of flying straight at the target.
  const n=nose(b),back=Math.min(90,range*.45)
  want=at(lead)
  if(aim==='behind'){
   if(aspect>-.6)want=want.map((v,k)=>v-n[k]*back)
  }else{want[0]-=n[2]*f.side*70;want[2]+=n[0]*f.side*70}
 }else if(aim==='away')want=at(0).map(v=>-v)
 else{
  const h=(f.h+(aim==='yaw'?f.side*angle:0))*rad
  want=[Math.sin(h),0,-Math.cos(h)]
 }
 want=unit(want)
 if(climb){want[1]=clamp(want[1]+climb*(i%2?1:-1),.75);want=unit(want)}
 // Nobody spirals away for ever: the further from the plane of the ships, the
 // more a pilot levels out.
 const height=a.y-(level??0)
 if(height*want[1]>0&&Math.abs(height)>150){
  want[1]*=Math.max(-.3,1-(Math.abs(height)-150)/170);want=unit(want)
 }
 const off=Math.acos(clamp(dot(nose(a),want),1))/rad
 let speed=spec.speed*(paces[power]??paces.full)
 if(power==='attack')speed=spec.speed*(off>50&&range<380?paces.half:off>28?paces.cruise:range>330?paces.burn:paces.full)
 else if(power==='match')speed=Math.max(spec.speed*paces.half,
  Math.min(spec.speed*(range>300?paces.burn:paces.full),Math.hypot(b.vx,b.vy??0,b.vz)+(range-105)*.55))
 else if(power==='sit')speed=spec.speed*(range>280?paces.cruise:paces.brake)
 const done=Math.min(1,(t-f.at+1)/(seconds*60))
 f.spin=roll?f.side*roll*done*done*(3-2*done)%360:0
 // Turning with the target needs the nose to move as fast as the target
 // slides across the sky, not to trail behind it.
 return {want,speed,track:aim==='lead'?tracking(a,b):0}
}
// How fast the target slides across the sky, in degrees a second.
export function tracking(a,b){
 const x=b.x-a.x,z=b.z-a.z,r=x*x+z*z
 return r>40*40?clamp((x*(b.vz-a.vz)-z*(b.vx-a.vx))/r/rad,70):0
}
// Turn rate in degrees a second at a given pace.
export const agility=(spec,pace,skill=0)=>(1+.16*skill)*spec.speed*1.9*Math.max(.72,Math.min(1.35,1.75-.75*pace/(spec.speed*paces.cruise)))

export const boltSpeed=540

// A V of fighters, staggered back and down on both sides of the leader.
export function slot(leader,n,wide=30){
 const k=Math.ceil(n/2),side=n%2?1:-1,h=leader.h*rad
 const x=side*wide*k,z=wide*.75*k
 return {x:leader.x+x*Math.cos(h)-z*Math.sin(h),y:leader.y-5*k,z:leader.z+x*Math.sin(h)+z*Math.cos(h)}
}
// The velocity that slides a wingman into its slot and holds it there.
export function keepStation(a,leader,n){
 const p=slot(leader,n),pull=[p.x-a.x,p.y-a.y,p.z-a.z]
 const k=Math.min(.9,55/Math.max(1,Math.hypot(...pull)))
 return [leader.vx+pull[0]*k,(leader.vy??0)+pull[1]*k,leader.vz+pull[2]*k]
}
