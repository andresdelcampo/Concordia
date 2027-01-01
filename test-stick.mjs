import assert from 'node:assert/strict'
import {fresh,step,command,complement,restore} from './sim.js'
import {takeStick,releaseStick,press,targetOf,leadPoint,axes,rotate,atStick} from './stick.js'
import {nose} from './dogfight.js'

// Turning about the ship's own axes: a full loop comes back to the start.
{
 const a={h:30,pitch:0,bank:0}
 for(let i=0;i<360;i++)rotate(a,0,1,0)
 assert(Math.abs(a.h-30)<1e-6&&Math.abs(a.pitch)<1e-6&&Math.abs(a.bank)<1e-6)
 rotate(a,0,120,0);assert(Math.abs(Math.abs(a.bank)-180)<1e-6&&Math.abs(a.pitch-60)<1e-6)
 const b={h:0,pitch:0,bank:0};rotate(b,90,0,0);assert(Math.abs(b.h-90)<1e-9)
 const {ahead,right,up}=axes({h:77,pitch:31,bank:-50}),dot=(p,q)=>p.reduce((n,v,i)=>n+v*q[i],0)
 assert(Math.abs(dot(ahead,right))<1e-9&&Math.abs(dot(ahead,up))<1e-9)
 ahead.forEach((v,i)=>assert(Math.abs(v-nose({h:77,pitch:31})[i])<1e-9))
}
// A captain who can aim: put the nose on the lead point and shoot.
function fly(s,a){
 const k=s.stick,aim=targetOf(s)
 if(!aim||!atStick(s,a)){k.fire=false;return}
 const p=leadPoint(a,aim.b),x=axes(a),v=[p[0]-a.x,p[1]-a.y,p[2]-a.z],d=Math.hypot(...v)
 const on=q=>(q[0]*v[0]+q[1]*v[1]+q[2]*v[2])/d,turn=n=>Math.max(-1,Math.min(1,n*4))
 k.yaw=turn(on(x.right)+(on(x.ahead)<0?1:0));k.pitch=turn(on(x.up));k.fire=on(x.ahead)>.995&&d<420;k.burn=d>700
}
const w=fresh(),s=w.ships[0],craft=complement(w,'cv'),a=craft[0]
assert(!takeStick(s,craft,0))
assert(command(w,'cv',{type:'launchPair',value:0}))
assert(takeStick(s,craft,0))
const seen={},count=e=>{seen[e.type]=(seen[e.type]??0)+1}
for(let i=0;i<60*25;i++)step(w,count)
assert(atStick(s,a))
s.spawnIndex=0;assert(command(w,'cv',{type:'spawnKilrathi'}))
let launched=0,copy=null,path=0,limit=0
for(let i=0;i<60*130&&s.stick;i++){
 fly(s,a)
 if(s.stick.ready&&press(s,craft,'missile',()=>{}))launched++
 if(i===600){assert(press(s,craft,'form'));copy=restore(JSON.stringify(w))}
 if(copy&&i<1200){const k=copy.ships[0].stick;if(i>600&&k){const c=complement(copy,'cv');fly(copy.ships[0],c[0])
   if(k.ready)press(copy.ships[0],c,'missile',()=>{})}}
 step(w,count)
 if(copy&&i<1200)step(copy)
 path+=Math.hypot(a.vx,a.vy,a.vz)/60
 limit=Math.max(limit,Math.hypot(a.vx-s.vx,a.vy,a.vz-s.vz))
 if(i===1100)assert.deepEqual(copy.ships[0].raid?.ships,s.raid?.ships)
 if(!s.raid?.ships.some(b=>!b.gone)&&i>1300)break
}
assert(seen.kill>=3&&launched>0&&path>1500)
assert(a.pilot.career.kills>0)
// Full afterburner is the play guide's 450 KPS, no more.
Object.assign(s.stick,{yaw:0,pitch:0,fire:false,burn:true});const fuel=a.fuel
for(let i=0;i<300;i++)step(w,count)
limit=Math.hypot(a.vx-s.vx,a.vy,a.vz-s.vz)
assert(Math.abs(limit*2.083-450)<3,limit)
assert(a.fuel<fuel-3)
// Handing the stick back leaves an ordinary patrol behind.
releaseStick(s,a);assert(!s.stick)
for(let i=0;i<600;i++)step(w,count)
assert(a.mode==='patrol'&&[a.x,a.y,a.z,a.h,a.pitch,a.bank].every(Number.isFinite)&&Math.abs(a.pitch)<80)
// A recall takes the stick away.
assert(takeStick(s,craft,0)&&command(w,'cv',{type:'recallPair',value:0}))
step(w,count);step(w,count)
assert(!s.stick&&seen.stickLost===1)
console.log('Own axes, guns, missiles, wing orders, replay, hand-back and recall at the stick passed;',seen.kill,'kills,',launched,'missiles')
