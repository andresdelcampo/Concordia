// Missiles and chaff pods, carried as listed in the Wing Commander II play
// guide. Dumb Fire flies straight, Heat Seeking needs the target's tail, Image
// Recognition needs a few seconds of steady aim, and Friend or Foe finds the
// nearest enemy by itself. A chaff pod pulls in every missile aimed at the
// ship that drops it.
import {specs} from './wc2-data.js'
import {nose,dice,situation} from './dogfight.js'

const rad=Math.PI/180
export const stock={
 epee:{DF:2,HS:2},rapier:{DF:2,HS:2,FF:2},sabre:{IR:4,FF:2,DF:2},broadsword:{FF:3},ferret:{},
 sartha:{DF:1},drakhri:{DF:4},jalkehi:{IR:4,DF:1},grikath:{FF:2}
}
const pods={rapier:1,sabre:1,drakhri:1,grikath:3}
export const missileNames={DF:'Dumb Fire',HS:'Heat Seeking',IR:'Image Recognition',FF:'Friend or Foe'}
// Degrees a second, damage and the seconds of aim each one needs.
export const seekers={DF:{turn:0,damage:88,aim:0},HS:{turn:78,damage:72,aim:.7},IR:{turn:96,damage:80,aim:1.8},FF:{turn:66,damage:64,aim:0}}
const pace=290,boost=150,lasts=330,pull=430
export const fuse=b=>5+(b.length??6)*.45

const gap=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
const point=a=>[a.x,a.y,a.z]
// The magazine sits with the rest of the fighter's battle state.
export function magazine(state,type){
 state.missiles??={...stock[type]}
 state.chaff??=pods[type]??0
 return state.missiles
}
// Would this seeker take the target from here?
export function seeks(kind,a,b){
 const {range,facing,aspect}=situation(a,b)
 if(range>620||range<45)return false
 if(kind==='DF')return facing>.985&&range<300
 if(kind==='HS')return facing>.93&&aspect<-.25&&range<520
 if(kind==='IR')return facing>.9
 return true
}
export function launch(group,a,b,t,kind,target,by){
 const n=nose(a),from=point(a).map((v,k)=>v+n[k]*(a.length??7)*.4-(k===1?.8:0))
 const own=Math.hypot(a.vx,a.vy??0,a.vz)
 group.effects.push({born:t,missile:kind,from,to:from.slice(),v:n.map(k=>+(k*(own+40)).toFixed(3)),target,
  enemy:!!a.hostile,life:lasts,duration:lasts,damage:seekers[kind].damage*(a.hostile?.5:1),...by!=null&&{by}})
}
export function dropChaff(group,a,t,key){
 const n=nose(a)
 group.effects.push({born:t,chaff:true,from:point(a),to:point(a).map((v,k)=>v-n[k]*(a.length??7)*.7),
  drift:[a.vx,a.vy??0,a.vz].map(v=>+(v*.18).toFixed(3)),life:170,duration:170,guards:key,enemy:!!a.hostile})
}
const inbound=(group,key)=>group.effects.filter(e=>e.missile&&e.target===key&&!e.lured)
export const incoming=(group,key,at)=>inbound(group,key).map(e=>gap(e.to,at)).sort((a,b)=>a-b)[0]

// One tick of flight. `find` turns a target key into a ship that can still be
// hit. Returns what the missile does this tick: nothing, or a burst.
export function guide(group,e,t,find){
 const flown=e.duration-e.life
 let b=find(e.target)
 const pod=group.effects.find(c=>c.chaff&&c.enemy!==e.enemy&&c.guards===e.target&&gap(c.to,e.to)<pull)
 if(pod&&seekers[e.missile].turn)e.lured=pod.to.slice()
 const speed=Math.min(pace,Math.hypot(...e.v)+boost/60)
 let v=e.v.map(k=>k/Math.max(1e-6,Math.hypot(...e.v)))
 const turn=seekers[e.missile].turn*rad/60
 const goal=e.lured??(b&&point(b))
 if(turn&&goal&&flown>9){
  const d=gap(goal,e.to),lead=Math.min(1.2,d/speed)
  const aim=e.lured?goal:[b.x+(b.vx??0)*lead,b.y+(b.vy??0)*lead,b.z+(b.vz??0)*lead]
  const w=aim.map((k,i)=>k-e.to[i]),n=Math.max(1e-6,Math.hypot(...w)),to=w.map(k=>k/n)
  const cos=Math.min(1,Math.max(-1,v[0]*to[0]+v[1]*to[1]+v[2]*to[2])),angle=Math.acos(cos)
  // A seeker that has been flown past does not come round again.
  if(cos<-.2&&d<160)e.target=null
  else if(angle>1e-4){
   const k=Math.min(1,turn/angle),s=Math.sin(angle)||1
   const f=Math.sin((1-k)*angle)/s,g=Math.sin(k*angle)/s
   v=v.map((c,i)=>c*f+to[i]*g)
  }
 }
 const n=Math.max(1e-6,Math.hypot(...v))
 e.v=v.map(k=>+(k/n*speed).toFixed(4))
 e.from=e.to
 e.to=e.to.map((p,i)=>+(p+e.v[i]/60).toFixed(3))
 if(e.lured&&gap(e.to,e.lured)<9)return {burst:true}
 return {step:[e.from,e.to]}
}
// Closest approach of a path step to a moving ship, in the ship's frame.
export function closest([p,q],b){
 const c=[b.x,b.y,b.z],u=[b.vx??0,b.vy??0,b.vz??0].map(v=>v/60)
 const r=p.map((v,i)=>v-(c[i]-u[i])),d=q.map((v,i)=>v-c[i]-r[i]),n=d[0]**2+d[1]**2+d[2]**2
 const k=n?Math.min(1,Math.max(0,-(r[0]*d[0]+r[1]*d[1]+r[2]*d[2])/n)):0
 return Math.hypot(...r.map((v,i)=>v+d[i]*k))
}

// The pilots' own use: now and then, once a second at most, when the seeker
// has what it needs. Kilrathi save the last one for a pilot who is hurt.
export function consider(group,a,b,t,type,state,key,by){
 const i=a.i??a.slot??0
 if((t+i*17)%60||state.reload>t)return false
 const stores=magazine(state,type)
 const kind=['HS','IR','DF','FF'].find(k=>stores[k]>0&&seeks(k,a,b)&&!(k==='FF'&&situation(a,b).range<170))
 if(!kind||dice(t,i,374761393)>(kind==='FF'?.1:kind==='DF'?.3:.36)*(a.hostile?.6:1))return false
 // Two of them chasing one ship is a waste.
 if(inbound(group,key).length)return false
 stores[kind]--
 state.reload=t+540
 launch(group,a,b,t,kind,key,by)
 return true
}
// A pilot with a missile coming in breaks, and drops a pod at the last moment.
export function counter(group,a,t,type,state,key){
 const d=incoming(group,key,point(a))
 if(d==null)return false
 magazine(state,type)
 if(d<250&&state.chaff>0&&dice(t>>5,a.i??a.slot??0)<.62){
  state.chaff--
  dropChaff(group,a,t,key)
 }
 return d<430
}
export const maxShield=type=>specs[type].shield
