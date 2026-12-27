import {MathUtils} from 'three'
import {deck,keyAt} from './keyboard.js'

// Deterministic typing: bursts of strokes with pauses between them. The same
// clock always gives the same fingers, so replays and paused views agree.
const {smoothstep:ease,lerp}=MathUtils
const noise=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)}
const beat=.168
// Resting columns for the index, middle, ring and little finger of each hand.
const home=(d,f)=>d>0?3.6+f*1.02:6.4-f*1.02
const column=(d,f)=>Math.round(home(d,f))
function stroke(n,d,seed){
 const phrase=Math.floor(n/13)
 // About three phrases in five are typed; the rest are read or considered.
 const busy=noise(phrase*3.7+seed+d*.9)<.68&&n%13<8+noise(phrase+seed)*5
 const pick=noise(n*1.31+seed*7.3+d*19.7)
 if(!busy||pick<.24)return null
 const f=pick<.5?0:pick<.71?1:pick<.88?2:3
 // The little finger does not stretch to the function row.
 const row=Math.min(f===3?3:4,2+[0,0,1,-1,1,0,-1,2][Math.floor(noise(n*2.17+seed+d)*8)])
 const side=f===0&&noise(n*5.3+d)>.62?-d:f===3&&noise(n*4.1)>.7?d:0
 return {f,row,col:column(d,f)+side}
}
export function typing(time,d,seed){
 const t=time/beat+(d>0?.5:0)+seed*3.1,n=Math.floor(t),u=t-n
 const fingers=[0,1,2,3].map(f=>({point:keyAt(d,home(d,f),2+(f===1||f===2?.18:-.05)),lift:.0026+.0012*Math.sin(time*1.7+f+seed),press:0}))
 let id=-1,depth=0,sway=0,advance=0
 // The previous stroke is still returning while the next one travels.
 for(const [k,p] of [[n-1,u+1],[n,u],[n+1,u-1]]){
  const s=stroke(k,d,seed)
  if(!s)continue
  const travel=ease(p,-.5,.12)*(1-ease(p,.62,1.6))
  const down=ease(p,.12,.36)*(1-ease(p,.5,.82)),raise=ease(p,-.55,-.1)*(1-ease(p,.05,.3))
  const finger=fingers[s.f],key=keyAt(d,s.col,s.row)
  finger.point.lerp(key,travel)
  finger.lift=lerp(finger.lift,0,down)+.0105*raise
  finger.press=Math.max(finger.press,down)
  sway+=travel*(s.col-home(d,s.f))*.18;advance+=travel*(s.row-2)*.74
  if(down>depth){depth=down;id=(d>0?100:0)+s.row*deck.cols+s.col}
 }
 for(const f of fingers)f.point.y+=f.lift-.0034*f.press
 return {fingers,id,depth,sway:sway*deck.pitch,advance:advance*deck.pitch}
}
