import {Vector3, MathUtils} from 'three'
import {boardingTick,seatedTick} from './deck.js'

const {smoothstep: ease,lerp,clamp}=MathUtils
const v=(...p)=>new Vector3(...p)
export const steps=7
export const treadX=k=>-.11+.15*k/steps
export const boardingStart=boardingTick/60, seated=seatedTick/60

// Coordinates relative to the deck directly below the seat. A whole beat
// ends with a foot plant. Rewinding the same clock also handles stand-down.
// `drop` is the depth of the seat below the sill.
//
// Beats 1-7 climb the steps facing the fighter, hand over hand with the
// opposite foot. Beats 8-9 stand on the top platform and turn to face the
// nose. The inboard (right) leg then swings over the rim onto the seat pan,
// the left follows, and the pilot sits, sliding both boots under the panel.
export function boardingPose(t,h,x=0,z=0,y=0,drop=0,ladderOffset=0){
 const s=t<boardingStart?5*(t/boardingStart-1):t<3.51?(t-boardingStart)/.245:
  8+5*clamp((t-3.51)/(seated-3.51),0,1)
 const rise=h/steps,arc=Math.sin(Math.PI*s)
 const climb=ease(s,-1,.6)*(1-ease(s,6.6,8))
 const turn=ease(s,7.9,9.6),lower=ease(s,11.3,12.9)
 const yaw=-Math.PI/2*(1-turn)
 const inside=h-drop
 const walkX=k=>-.665+.126*k
 const rung=k=>treadX(k)-.48
 const plant=(k,d)=>{
  if(k<=0)return v(walkX(Math.max(-5,k)),0,d*.036)
  if(k<=7)return v(rung(k)-.034,k*rise+.0045,d*.042)
  if(k===8)return v(-.33,h+.0045,.045)
  if(k===9)return v(-.285,h+.0045,-.005)
  if(k===10)return v(.034,inside+.006,.01)
  if(k===11)return v(-.034,inside+.006,.01)
  return v(d*.046,inside-.004,-.205)
 }
 // The left boot leads, so the right one is free to cross the rim first.
 const swingOf=beat=>beat%2===0?1:-1
 const beat=Math.floor(s)+1,u=s-Math.floor(s)
 const swing=swingOf(beat)
 // The walk to the steps rolls from heel to toe.
 const walk=ease(s,-5,-4.2)*(1-ease(s,-1,-.2))
 const step=d=>{
  const k=beat-(swing===d?0:1)
  return {k,p:swing===d?u:1}
 }
 const foot=d=>{
  const {k,p}=step(d)
  const a=plant(k-2,d),b=plant(k,d)
  const lift=Math.sin(Math.PI*p)
  const point=a.clone().lerp(b,ease(p,.04,.96))
  if(k>0&&k<=7){
   // Lift the knee, clear the nosing of the tread, then set the ball of the foot.
   point.x=lerp(a.x,b.x,ease(p,.3,.95))-.07*lift
   point.y=lerp(a.y,b.y,ease(p,.04,.62))+.03*lift
  }else if(k===8||k===9){
   point.y+=.03*lift
  }else if(k===10||k===11){
   // Knee up first, then high over the rim before dropping onto the seat pan.
   point.x=lerp(a.x,b.x,ease(p,.22,.82))
   point.y=lerp(a.y,b.y,ease(p,.6,1))+.115*lift
  }else if(k<=0)point.y+=.031*lift
  else point.y+=.012*lift
  return {point,yaw:-Math.PI/2*(1-ease(k-1+p,8,9.6)),lift,
   pitch:k>0&&k<=7?-.18*lift:k<=0?walk*(swing===d?lerp(-.38,.24,ease(p,.1,.85)):.24*(1-ease(u,0,.22))-.38*ease(u,.52,1)):undefined,
   heel:k<=0?walk*(swing===d?lerp(-.38,0,ease(p,0,.3)):Math.min(0,.24*(1-ease(u,0,.22))-.38*ease(u,.52,1))):0}
 }
 const hip=v(0,0,0)
 if(s<0){
  hip.x=walkX(Math.max(-5,s-.5))
  hip.y=.234+.012*arc*arc
 }else{
  // Weight sits over the lower boot with that leg nearly straight while the
  // upper knee is raised, then the upper leg drives the body up a tread.
  const c=clamp(s,0,7),n=Math.floor(c),u=c-n
  hip.x=lerp(walkX(-.5),rung(c)-.034-.072,ease(s,0,.6))
  hip.y=Math.max(.232,.245-rise+rise*(n+ease(u,0,.6)))
  // Across the platform to stand at the sill facing the nose.
  hip.x=lerp(hip.x,-.31,ease(s,7,8.2))
  hip.x=lerp(hip.x,-.2,ease(s,8.2,9.4))
  hip.y=lerp(hip.y,h+.232,ease(s,6.9,8))
  hip.z=.02*ease(s,8,9.5)
  // Shift over the rim as each leg crosses, then stand on the seat pan.
  hip.x=lerp(hip.x,-.06,ease(s,9.1,10))
  hip.x=lerp(hip.x,0,ease(s,10,11))
  // Fold down to the sill first, so a hand can carry weight on each rim.
  hip.y=lerp(hip.y,h+.12,ease(s,8.7,9.6))
  // Never stand up on the seat: crouch over it with the weight on both
  // hands on the rims, then lower on the arms while the boots slide forward.
  hip.y=lerp(hip.y,inside+.15,ease(s,10.2,11.1))
  hip.y=lerp(hip.y,inside-.006,lower)
  hip.z=lerp(hip.z,.035,lower)
 }
 const lean=.012+.014*climb+.115*ease(s,8.4,9.5)*(1-ease(s,11.2,12.6))+.012*ease(s,10.2,11)*(1-ease(s,11.6,12.7))
  // Each rise on the steps is pushed from the lower leg: tip in, then stand up.
  +.011*climb*Math.sin(Math.PI*u)
 const grip=k=>{
  const y=Math.min(h+.143,.05+(k+2.6)*rise)
  if(y>=h+.143)return {y,x:lerp(-.403,-.36,ease(k,5,6))}
  if(y>h)return {y,x:-.445+.011*(y-h)/.143}
  return {y,x:-.59+.15*y/h}
 }
 const hand=d=>{
  // Each hand moves up the stile with the opposite boot.
  const {k,p}=step(-d)
  const at=k<1?0:Math.min(k,7)
  const from=grip(Math.max(0,Math.min(k-2,7))),to=grip(at)
  const m=ease(p,.05,.7)
  const ladder=v(lerp(from.x,to.x,m),lerp(from.y,to.y,m)+.02*Math.sin(Math.PI*m),d*.135)
  const rest=v(hip.x+.036+d*.058*arc,hip.y-.017,d*.08)
  // Hold the stile no higher than a bent arm can reach.
  ladder.y=Math.min(ladder.y,hip.y+.185)
  const p0=rest.lerp(ladder,ease(s,-1+d*.16,.42+d*.16))
  // Top rails while stepping off, then the canopy rims either side.
  p0.lerp(v(-.37,h+.143,d*.135),ease(s,7.1+d*.2,8+d*.2))
  p0.lerp(v(-.13,h+.014,d<0?-.045:-.13),ease(s,8.2+d*.1,9.2+d*.1))
  if(d>0)p0.lerp(v(.128,h+.014,-.1),ease(s,9.7,10.4))
  p0.lerp(v(d*.13,h-.01,-.055),ease(s,10.5,11.6))
  return p0.lerp(v(d*.062,h+.106-drop,-.11),ease(s,11.8+d*.12,12.9))
 }
 // How the glove meets what it holds: fingers around the stiles and top rails,
 // then a flat palm over each canopy rim, then relaxed on the thighs.
 const grasp=d=>{
  const rail=ease(s,-.4+d*.16,.42+d*.16)*(1-ease(s,8.1+d*.1,8.7+d*.1))
  const over=ease(s,8.4+d*.1,9.1+d*.1)*(1-ease(s,11.7+d*.12,12.5+d*.12))
  const stick=ease(s,12.2,12.9)
  const top=ease(s,5.6,7.4)
  const fingers=v(.86,-.32+.2*top,0),palm=v(.12,-top,-d*(1-.8*top))
  fingers.lerp(v(d*.72,-.25,-.55),over);palm.lerp(v(-d*.1,-1,.12),over)
  fingers.lerp(v(-d*.12,-.35,-1),stick);palm.lerp(v(-d*.45,-1,0),stick)
  // Open the hand between holds.
  const {k,p}=step(-d),open=k>0&&k<=7?Math.sin(Math.PI*clamp(p/.7,0,1)):0
  return {fingers,palm,hold:Math.max(rail,over,stick),grip:over>.5?0:open>.55?0:1}
 }
 const gait=Math.cos(Math.PI*s)*ease(s,-5,-4)*(1-ease(s,0,1))
 // Wider aircraft need the stairs farther out; blend back to the seat as
 // the pilot crosses the sill, keeping the planted boots on the stairs.
 const offset=ladderOffset*(1-ease(s,8,11))
 const origin=v(x,y,z)
 return {hip:hip.clone().add(origin).sub(v(offset,0,0)),lean,yaw,turn,lower,climb,gait,leg:1,helmetTime:t-seated,
  cradle:v(x,y+h+.03,z-.26),restPitch:0,
  grasp,
  foot(d){const boot=foot(d);boot.point.x-=offset;boot.point.add(origin);return boot},
  hand(d){const point=hand(d);point.x-=offset;return point.add(origin)}}
}
