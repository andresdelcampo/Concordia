// WC2's outside views, for any ship in the fight and in the captain's hands:
// chase, tactical (a ship and its opponent), battle (everybody), nose and
// missile. Drag turns the lens about its subject, the wheel moves it closer.
import {Vector3,Quaternion,Euler,MathUtils} from 'three'
import {hulls,keepOut} from './avoid.js'
import {contactsOf,targetOf,atStick} from './stick.js'
import {types} from './stick.js'

const rad=Math.PI/180,up=new Vector3(0,1,0)
const point=a=>new Vector3(a.x,a.y,a.z)
const alive=a=>a&&!a.gone&&!a.destroyed
export const styles=['Chase view','Tactical view','Battle view','Nose view','Missile view']
const long=a=>a.length??(a.type===4?9:7.5)
const quarter=new Quaternion()
const attitude=(a,level=0)=>new Quaternion().setFromEuler(new Euler((a.pitch??0)*rad,-a.h*rad,(a.bank??0)*(1-level)*rad,'YXZ'))

export function battleCamera(){
 let subject=null,style=0,az=0,el=0,zoom=1,swing=null,last=null,eased=null,riding=null,missed=0
 const flying=craft=>craft.filter(a=>a.mode==='patrol'&&a.u>1.6&&!a.visit)
 const effects=s=>[s.skirmish,s.raid,s.range].flatMap(g=>g?.system===s.system?g.effects:[])
 // Your own side first, whoever is fighting, then the enemy.
 const cast=(s,craft)=>[
  ...flying(craft).sort((a,b)=>!!b.intercept-!!a.intercept||a.i-b.i).map(a=>({key:'f'+a.i,a,name:a.pilot.callsign})),
  ...(s.skirmish||s.raid?contactsOf(s,craft.find(a=>a.intercept)??flying(craft)[0]??s):[]).map(c=>({key:c.name+c.n,a:c.b,g:c.g,name:c.b.name.replace('Kilrathi ','').split(' / ')[0]}))]
 const now=(s,craft)=>cast(s,craft).find(c=>c.key===subject)
 function opponent(s,craft,a){
  if(a.hostile){
   const hunters=flying(craft).filter(f=>[s.skirmish,s.raid].some(g=>g?.ships[f.battle?.prey]===a)||targetOf(s)?.b===a&&atStick(s,f))
   return hunters[0]??craft.find(f=>f.i===a.prey&&f.mode==='patrol')??s
  }
  if(atStick(s,a))return targetOf(s)?.b??null
  for(const g of [s.skirmish,s.raid]){const b=g?.ships[a.battle?.prey];if(alive(b)&&b.doom==null&&Math.hypot(b.x-a.x,b.z-a.z)<1500)return b}
  return contactsOf(s,a).sort((p,q)=>point(p.b).distanceTo(a)-point(q.b).distanceTo(a))[0]?.b??null
 }
 return {
  get title(){return styles[style]},
  get subject(){return subject},
  adjust(dx,dy){az-=dx*.006;el=MathUtils.clamp(el+dy*.005,-1.2,1.3)},
  zoom(d){zoom=MathUtils.clamp(zoom*Math.exp(d*.001),.45,4)},
  recentre(){az=el=0;zoom=1},
  watch(key){if(subject!==key){subject=key;eased=null;swing=null}},
  setStyle(i){style=i;az=el=0;eased=null;riding=null},
  cycleStyle(){this.setStyle((style+1)%styles.length);return styles[style]},
  next(s,craft){
   const list=cast(s,craft)
   if(!list.length)return null
   const c=list[(list.findIndex(c=>c.key===subject)+1)%list.length]
   this.watch(c.key)
   return c
  },
  // Returns what the caption should say, or null when there is nothing to film.
  frame(camera,s,craft,time){
   let c=now(s,craft)
   if(!c){
    // The ship under the lens is gone. Stay a moment, then find another.
    if(last&&time-last.time<1.6&&time>=last.time){camera.position.copy(last.eye);camera.lookAt(last.look);camera.fov=last.fov;return last.text}
    if(!this.next(s,craft))return null
    c=now(s,craft)
   }
   const a=c.a,b=opponent(s,craft,a),p=point(a),l=long(a),mine=atStick(s,a),wide=Math.max(1,1.35/camera.aspect)
   const field=hulls(s).filter(o=>o.ship!==a)
   const dt=eased?MathUtils.clamp(time-eased.time,0,.2):0
   let eye,look,fov=50,roll=null,text=c.name
   if(style===4){
    if(!riding||!effects(s).includes(riding)){
     const fresh=effects(s).filter(e=>(e.missile||e.torpedo)&&e.life>40)
     const next=fresh.find(e=>e.by===a.i&&!a.hostile)??fresh.at(-1)
     if(next||!riding||time-missed>1.4)riding=next??null
     else if(!missed)missed=time
    }else missed=0
   }
   if(style===4&&riding){
    const e=riding,t=e.torpedo?1-e.life/e.duration:1
    const q=new Vector3().fromArray(e.from),r=new Vector3().fromArray(e.to)
    const way=e.missile?new Vector3().fromArray(e.v).normalize():r.clone().sub(q).normalize()
    const at=q.lerp(r,t)
    eye=at.clone().addScaledVector(way,-7.5*zoom).addScaledVector(up,1.9*zoom);look=at.addScaledVector(way,22);fov=56
    if(missed){eye=last?.eye.clone()??eye;look=last?.look.clone()??look}
    text=(e.missile?'Missile':'Torpedo')+' view'
   }else if(style===1&&b){
    // Both ships stay in the picture: over the shoulder of the one, towards the other.
    const q=point(b),axis=q.clone().sub(p),d=Math.max(1,axis.length());axis.divideScalar(d)
    const out=(l*2.3+6)*zoom*wide,side=new Vector3().crossVectors(axis,up).normalize()
    const dir=axis.clone().applyAxisAngle(up,az).addScaledVector(up,-el*.8).normalize()
    eye=p.clone().addScaledVector(dir,-out).addScaledVector(up,out*.3).addScaledVector(side,out*.24)
    const near=p.clone().sub(eye).normalize(),far=q.sub(eye).normalize()
    look=eye.clone().add(near.lerp(far,.55).multiplyScalar(50));fov=52
   }else if(style===2){
    const all=[p,...cast(s,craft).map(c=>point(c.a)).filter(q=>q.distanceTo(p)<900)]
    const mid=all.reduce((m,q)=>m.add(q),new Vector3()).divideScalar(all.length)
    const r=Math.max(60,...all.map(q=>q.distanceTo(mid)))
    const h=az+time*.04+.6,v=.42+el
    eye=mid.clone().add(new Vector3(Math.sin(h)*Math.cos(v),Math.sin(v),Math.cos(h)*Math.cos(v)).multiplyScalar(r*1.75*wide*zoom+20))
    look=mid;fov=48;text='Battle'
   }else{
    // The lens hangs back a little, so that the ship leads and the picture follows.
    const front=style===3
    const wish=attitude(a,mine?0:.55)
    if(!swing||dt===0&&!eased)swing=wish.clone()
    else swing.slerp(wish,1-Math.exp(-dt*(mine?9:5)))
    const turn=quarter.setFromEuler(new Euler(-el,az+(front?Math.PI:0),0,'YXZ')).clone()
    const q=swing.clone().multiply(turn),d=(l*(a.capital?1.35:1.55)+2.5)*zoom*wide
    const pace=Math.hypot(a.vx-s.vx,a.vy??0,a.vz-s.vz)
    eye=p.clone().add(new Vector3(front?l*.35:0,l*.52+.9,d*(1+Math.min(.28,pace*.0011))).applyQuaternion(q))
    look=p.clone().add(new Vector3(0,l*.2,front?0:-(l*7+16)).applyQuaternion(q))
    fov=front?46:56+Math.min(9,Math.max(0,pace-110)*.09)
    roll=mine?up.clone().applyQuaternion(swing):null
   }
   if(style!==4||!riding){
    const at={x:eye.x,y:eye.y,z:eye.z};keepOut(at,field,3,1e4);eye.set(at.x,at.y,at.z)
   }
   camera.up.copy(roll??up)
   camera.position.copy(eye);camera.lookAt(look);camera.up.copy(up)
   camera.fov=fov
   eased={time};last={time,eye:eye.clone(),look:look.clone(),fov,text:text+'  ·  '+styles[style]}
   return last.text
  }
 }
}
export {types}
