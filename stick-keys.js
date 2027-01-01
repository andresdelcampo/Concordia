// Keyboard and mouse at the stick. The mouse is a stick held at the middle of
// the screen: the further the pointer is from it, the harder the turn.
import {press,atStick} from './stick.js'

const steer={arrowleft:['yaw',-1],arrowright:['yaw',1],arrowup:['pitch',1],arrowdown:['pitch',-1],q:['roll',-1],e:['roll',1]}
const orders={t:'target',r:'sight',w:'weapon',x:'chaff',enter:'missile',b:'free',f:'form',a:'mine',h:'help',g:'report',y:'taunt'}
export function stickControls(canvas,{s,craft,say,emit,act,centre}){
 const held=new Set()
 let mouse=null,firing=false,invert=false
 try{invert=localStorage.getItem('concordia-invert')==='1'}catch{}
 const on=()=>!!s.stick
 const order=key=>{const reply=press(s,craft,key,emit);if(reply)say(reply)}
 window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()))
 window.addEventListener('blur',()=>{held.clear();firing=false})
 canvas.addEventListener('pointermove',e=>{if(on())mouse=[e.clientX,e.clientY]})
 canvas.addEventListener('pointerdown',e=>{
  if(!on()||!atStick(s,craft[s.stick.i]))return
  if(e.button===0)firing=true
  if(e.button===2)order('missile')
 })
 window.addEventListener('pointerup',e=>{if(e.button===0)firing=false})
 canvas.addEventListener('wheel',e=>{if(on()){e.preventDefault();s.stick.throttle=Math.max(0,Math.min(1,s.stick.throttle-Math.sign(e.deltaY)*.08))}},{passive:false})
 return {
  get pointer(){return mouse},
  start(){mouse=null;firing=false;held.clear()},
  // Returns true for every key that belongs to the stick.
  key(e){
   if(!on()||e.ctrlKey||e.metaKey||e.altKey)return false
   const k=e.key.toLowerCase()
   if(/^f\d+$/.test(k))return false
   e.preventDefault()
   if(e.repeat&&!['=','+','-','_'].includes(k))return true
   held.add(k)
   if(steer[k]&&k.startsWith('arrow'))mouse=null
   if(k==='='||k==='+')s.stick.throttle=Math.min(1,s.stick.throttle+.1)
   else if(k==='-'||k==='_')s.stick.throttle=Math.max(0,s.stick.throttle-.1)
   else if(k==='0')s.stick.throttle=0
   else if(k==='i'){invert=!invert;try{localStorage.setItem('concordia-invert',invert?'1':'0')}catch{};say(invert?'Up and down reversed':'Up and down normal')}
   else if(orders[k])order(orders[k])
   else if(k==='v')act('view')
   else if(k==='c')act('look')
   else if(k==='p')act('pause')
   else if(k==='l')act('home')
   else if(k==='?')act('help')
   else if(k==='escape'||k==='z')act('release')
   return true
  },
  // Once a frame, before the simulation advances.
  update(){
   const k=s.stick
   if(!k)return
   let yaw=0,pitch=0,roll=0
   for(const key of held)if(steer[key]){const [axis,v]=steer[key];if(axis==='yaw')yaw+=v;else if(axis==='pitch')pitch+=v;else roll+=v}
   if(mouse&&!yaw&&!pitch){
    const x=(mouse[0]-centre[0])/(innerHeight*.36),y=-(mouse[1]-centre[1])/(innerHeight*.36),d=Math.hypot(x,y)
    if(d>.07){const f=Math.min(1,(d-.07)/.93)**1.35/d;yaw=x*f;pitch=y*f}
   }
   if(invert)pitch=-pitch
   Object.assign(k,{yaw:+yaw.toFixed(3),pitch:+pitch.toFixed(3),roll,burn:held.has('shift')||held.has('tab'),fire:firing||held.has(' ')})
  }
 }
}
