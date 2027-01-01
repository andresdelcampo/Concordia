import {types} from './stick.js'
import {Vector3,Quaternion,Triangle,Euler} from 'three'
import {battleEffects,fireColor,gunColor} from './battle-fx.js'
import {shieldFlares} from './shields.js'
import {wreckModel} from './wrecks.js'
import {specs} from './wc2-data.js'
import {muzzle,charged,aimed} from './ptc.js'

// Turns the effects that combat.js records into fire, sparks, shield flares and
// wrecks. It only ever reads the battle.
const rad=Math.PI/180
const still=new Vector3()
const speedOf=a=>a?new Vector3(a.vx??0,a.vy??0,a.vz??0):new Vector3()
const point=a=>new Vector3(a.x,a.y??0,a.z)
// How long the pieces of a lost ship stay in view, in seconds.
const remains=a=>a.capital?75:16
const wounded=.45
// Seconds from the first breach of a starbase until its core goes.
const collapse=3.2
// How badly one of Concordia's fighters is hit, from 0 to 1.
export function mauled(a){
 const spec=a.battle&&specs[types[a.type]],condition=a.frame?.condition??100
 return Math.max(spec?1-a.battle.armor/spec.armor:0,condition<80?1-condition/100:0)
}
const health=b=>(b.shield+b.armor)/(b.full??specs[b.type].shield+specs[b.type].armor)

export function battleShow(scene,{model,carrier}){
 const fx=battleEffects(scene),shields=shieldFlares(scene)
 const {anywhere,between,random}=fx
 let seen=new WeakSet(),trails=new WeakMap(),flames=new WeakMap(),wrecks=new Map(),fires=[],booms=[],jolts={},free=[],scars=new WeakMap()
 const shelf={}
 // Half a cone of directions around `way`.
 const around=(way,open)=>anywhere().multiplyScalar(open).add(way).normalize()

 function sparks(at,drift,n,speed,{way,open=1,life=[.35,1.4],width=.06,strength=5,drag=1,length=.04,delay=0,color}={}){
  for(let i=0;i<n;i++){
   const d=way?around(way,open):anywhere(),v=speed*(.25+random()**1.8)
   fx.spark(at,d.multiplyScalar(v).add(drift),{delay:delay+random()*.03,life:between(...life),width:width*between(.6,1.5),strength:strength*between(.5,1.2),drag,length,color})
  }
 }
 // A burning fragment that leaves an arc of fire and smoke behind it.
 function arc(at,drift,way,speed,size,{delay=0,life=1.5}={}){
  const drag=.5,v=way.clone().multiplyScalar(speed),steps=Math.min(48,Math.ceil(speed*life*.7/(size*.34)))
  for(let i=0;i<steps;i++){
   const t=(i+random()*.5)/steps*life*.8,gone=(1-Math.exp(-drag*t))/drag
   const k=1-i/steps*.7,p=at.clone().addScaledVector(v,gone).addScaledVector(drift,t).addScaledVector(anywhere(),size*.22*k)
   fx.puff(p,drift.clone().addScaledVector(v,.06),{delay:delay+t,life:between(.5,1.15)*(.5+k),size:[size*.3*k,size*between(.5,1.05)*k],heat:between(.75,1.1)*k,drag:.6,cover:.85*k+.1})
  }
  fx.spark(at,v.clone().add(drift),{delay,life,drag,width:size*.13,length:.05,strength:6})
 }
 const boom=(at,power,delay=0)=>{booms.push({at:at.clone(),power,born:fx.now+delay});if(booms.length>24)booms.shift()}

 // The end of a fighter. `r` is about twice its length.
 function fireball(at,drift,r,delay=0,{wisps=6,quiet=false}={}){
  fx.flash(at,drift,r*2.2,{delay,life:.12,strength:2.6,color:[1,.8,.5]})
  fx.flash(at,drift,r*1.2,{delay,life:.5,strength:1,color:[1,.5,.16]})
  fx.lamp(at,drift,r*1.5,{delay,life:.95,strength:3.2,hold:.06})
  fx.puff(at,drift,{delay,life:1.25,size:[r*.25,r*.78],heat:1.3,drag:2})
  for(let i=0;i<9;i++){
   const d=anywhere(),k=random()
   fx.puff(at.clone().addScaledVector(d,r*.16),d.multiplyScalar(r*between(.5,1.5)).add(drift),
    {delay:delay+.11*k,life:between(.8,1.6),size:[r*.16,r*between(.3,.56)],heat:between(1,1.25),drag:2.4})
  }
  // Soot hangs in the glow for a while after the fire is out.
  for(let i=0;i<4;i++){
   const d=anywhere()
   fx.puff(at.clone().addScaledVector(d,r*.2),d.multiplyScalar(r*.35).add(drift),
    {delay:delay+.12,life:between(2,3.6),size:[r*.3,r*between(.7,1)],heat:.5,drag:1.2,cover:.5,spin:.15,shade:.022})
  }
  for(let i=0;i<wisps;i++)arc(at,drift,anywhere(),r*between(1.3,3),r*between(.1,.2),{delay:delay+.03})
  sparks(at,drift,quiet?40:95,r*6.5,{life:[.4,2.1],width:.07,strength:6,drag:1.1,delay})
  boom(at,r,delay)
 }

 // A capital ship goes up along its whole length before the core lets go.
 // A starbase is round and far too big for one blast. Fires break out all over
 // its skin, the core lets go behind them, and it blows out through every rift.
 function downfall(e,drift){
  const at=new Vector3().fromArray(e.to),L=e.length,core=collapse
  const skin=(k=1)=>{const d=anywhere();return [at.clone().add(new Vector3(d.x*.5,d.y*.36+.02,d.z*.5).multiplyScalar(L*.93*k)),d]}
  for(let i=0;i<30;i++)fireball(skin()[0],drift,L*between(.045,.1),core*(1-(1-i/30)**1.6)+random()*.1,{wisps:1,quiet:true})
  fx.flash(at,drift,L*2.6,{delay:core,life:.5,strength:4,color:[1,.88,.66]})
  fx.flash(at,drift,L*1.7,{delay:core,life:3.4,strength:1.5,color:[1,.45,.13]})
  fx.lamp(at,drift,L*1.5,{delay:core,life:4.5,strength:6,hold:.3})
  for(let i=0;i<120;i++){
   const [p,d]=skin(between(.55,1)),late=core+random()*.7
   fx.puff(p,d.multiplyScalar(L*between(.1,.62)).add(drift),
    {delay:late,life:between(2.6,6),size:[L*.06,L*between(.14,.34)],heat:between(1,1.35),drag:between(.7,1.3),spin:.15})
  }
  for(let i=0;i<34;i++){
   const [p,d]=skin(between(.4,1))
   fx.puff(p,d.multiplyScalar(L*.07).add(drift),{delay:core+between(1,3.5),life:between(8,15),size:[L*.14,L*between(.3,.5)],heat:.42,drag:.3,cover:.38,spin:.05,shade:.02})
  }
  for(let i=0;i<30;i++){const [p,d]=skin(.8);arc(p,drift,d,L*between(.35,1.1),L*between(.02,.045),{delay:core+random()*.5,life:between(2.5,5)})}
  for(let i=0;i<9;i++)sparks(skin(.7)[0],drift,110,L*.8,{life:[1.2,5.5],width:.34,strength:7,drag:.35,length:.05,delay:core+random()*.4})
  boom(at,L*1.3,core)
  for(let i=0;i<6;i++)boom(skin()[0],L*.12,i*core/6)
 }
 function cataclysm(e,drift){
  const at=new Vector3().fromArray(e.to),L=e.length,h=e.h*rad
  const along=new Vector3(Math.sin(h),0,-Math.cos(h)),across=new Vector3(Math.cos(h),0,Math.sin(h))
  const spot=(u,v=.05)=>at.clone().addScaledVector(along,u*L).addScaledVector(across,(random()-.5)*2*v*L).add(new Vector3(0,(random()-.5)*v*L,0))
  for(let i=0;i<11;i++){
   const u=(i%2?1:-1)*(.46-.042*i)+between(-.04,.04),delay=i*.075+random()*.05,r=L*between(.07,.13)
   fireball(spot(u),drift,Math.max(12,r),delay,{wisps:2,quiet:true})
  }
  const delay=.78,r=L*.46
  fx.flash(at,drift,L*1.5,{delay,life:.3,strength:3,color:[1,.86,.62]})
  fx.flash(at,drift,L*.9,{delay,life:1.7,strength:1.6,color:[1,.45,.13]})
  fx.lamp(at,drift,L*.9,{delay,life:2.6,strength:5,hold:.08})
  for(let i=0;i<34;i++){
   const d=anywhere();d.y*=.6
   fx.puff(spot(between(-.32,.32)),d.multiplyScalar(r*between(.25,1.1)).addScaledVector(along,(random()-.5)*r).add(drift),
    {delay:delay+random()*.3,life:between(2.2,4.2),size:[r*.25,r*between(.5,.95)],heat:between(1,1.3),drag:1.5,spin:.2})
  }
  for(let i=0;i<14;i++)fx.puff(spot(between(-.45,.45)),anywhere().multiplyScalar(r*.14).add(drift),
   {delay:delay+between(.5,1.6),life:between(5,9),size:[r*.4,r*between(.9,1.4)],heat:.42,drag:.5,cover:.42,spin:.08,shade:.02})
  for(let i=0;i<16;i++)arc(spot(between(-.3,.3)),drift,anywhere(),r*between(.7,1.9),r*between(.05,.1),{delay:delay+random()*.2,life:between(1.8,3.2)})
  for(let i=0;i<5;i++)sparks(spot(between(-.35,.35)),drift,90,L*1.1,{life:[.8,3.6],width:.16,strength:6,drag:.55,length:.05,delay:delay+random()*.15})
  boom(at,L*1.3,delay)
 }

 // A torpedo on armour plate, blowing outwards.
 function warhead(at,drift,out,r){
  fx.flash(at,drift,r*2.8,{life:.18,strength:3,color:[1,.9,.72]})
  fx.flash(at,drift,r*1.5,{life:.9,strength:1.6,color:[1,.5,.16]})
  fx.lamp(at.clone().addScaledVector(out,r*.35),drift,r*1.7,{life:1.5,strength:4.5,hold:.06})
  for(let i=0;i<15;i++){
   const d=around(out,.95)
   fx.puff(at.clone().addScaledVector(d,r*.14),d.multiplyScalar(r*between(.4,1.7)).add(drift),
    {delay:random()*.16,life:between(1,2.2),size:[r*.16,r*between(.3,.62)],heat:between(1,1.3),drag:2})
  }
  for(let i=0;i<5;i++)fx.puff(at,around(out,.7).multiplyScalar(r*.4).add(drift),
   {delay:.3,life:between(3,5),size:[r*.3,r*between(.7,1)],heat:.45,drag:.9,cover:.5,spin:.12,shade:.022})
  for(let i=0;i<7;i++)arc(at,drift,around(out,1),r*between(1,2.6),r*between(.08,.15),{life:1.8})
  sparks(at,drift,170,r*4.6,{way:out,open:1.05,life:[.5,2.4],width:.11,strength:6,drag:.9})
  boom(at,r*1.5)
 }

 // Where a struck ship is, whatever kind it is.
 function struck(group,s,craft,on){
  if(typeof on==='number')return group?.ships[on]
  if(on==='carrier')return s
  if(on?.startsWith('pilot'))return craft[+on.slice(5)]
 }
 const pose=new Euler(0,0,0,'YXZ')
 const big=a=>!!(a?.capital||a?.reactor)
 function bubble(a){
  let half
  if(a.capital!=null||a.armor!=null){const {size}=model(a.type);half=size.map(v=>v/size[2]*a.length*.5)}
  else half=a.type===4?[6,2.6,5.6]:[4.6,2.2,4.7]
  return mesh=>{
   mesh.position.set(a.x,a.y,a.z)
   mesh.quaternion.setFromEuler(pose.set((a.pitch??0)*rad,-a.h*rad,(a.bank??0)*rad))
   // An ellipsoid that clears the corners of the hull.
   mesh.scale.set(half[0]*1.25+.5,half[1]*1.35+.7,half[2]*1.25+.5)
  }
 }
 function strike(e,group,s,craft,late){
  const at=new Vector3().fromArray(e.to),a=struck(group,s,craft,e.on),v=speedOf(a)
  const out=e.from?new Vector3().fromArray(e.from).sub(at).normalize():anywhere()
  if(e.burst)return fireball(at,v,Math.max(9,e.size??9),late,{wisps:3,quiet:true})
  if(e.size){
   // Something gives way inside a dying hull.
   const r=e.size*(big(a)||e.size>12?.85:.62)
   fx.flash(at,v,r*3,{life:.12,strength:4})
   fx.lamp(at,v,r*2.2,{life:.5,strength:2.4})
   for(let i=0;i<5;i++)fx.puff(at,anywhere().multiplyScalar(r*between(.3,1.2)).add(v),{delay:random()*.07,life:between(.6,1.3),size:[r*.22,r*between(.45,.85)],heat:1.2,drag:2})
   sparks(at,v,26,r*7,{life:[.3,1.3],width:.07})
   if(big(a)||r>6)boom(at,r*1.2)
   return
  }
  const hull=big(a)
  if(!a||e.on==null){
   fx.flash(at,v,3.4,{life:.1,strength:2})
   return sparks(at,v,5,40,{life:[.15,.5]})
  }
  if(!hull)at.addScaledVector(out,(a.length??7.5)*.34)
  const color=gunColor(e.gun)
  jolts[e.on]=fx.now
  if(!e.shield)jolts[e.on+' skin']=fx.now
  if(e.shield){
   const tint=a.hostile?[.55,.34,1]:[.16,.5,1]
   if(hull){
    // Only a patch of a great ship's shield shows.
    const r=26,c=point(a),local=at.clone().addScaledVector(out,3).addScaledVector(out,-r).sub(c)
    shields.hit(fx.now,out,mesh=>{mesh.position.set(a.x,a.y??0,a.z).add(local);mesh.quaternion.identity();mesh.scale.setScalar(r)},{color:tint,life:.55,tight:1.7,force:.95})
   }else shields.hit(fx.now,out,bubble(a),{color:tint,force:.9,tight:1.35,life:.42})
   fx.flash(at,v,hull?9:3.2,{life:.1,strength:1.5,color:[.55,.75,1]})
   fx.lamp(at,v,hull?20:7,{life:.28,strength:1.1,color:tint})
   return sparks(at,v,7,38,{way:out,open:.9,life:[.12,.45],width:.04,strength:3,color:[.6,.8,1]})
  }
  // Bare metal: hot splinters, and a lick of flame.
  fx.flash(at,v,hull?10:5.5,{life:.13,strength:3.4,color:[1,.66,.34]})
  fx.lamp(at,v,hull?22:8,{life:.34,strength:1.8,color})
  sparks(at,v,hull?30:22,hull?85:60,{way:out,open:.95,life:[.25,1.2],width:.05,strength:6})
  for(let i=0;i<3;i++)fx.puff(at,around(out,.8).multiplyScalar(between(4,14)).add(v),{life:between(.45,1),size:[.5,between(1.6,3)*(hull?1.9:1)],heat:1.15,drag:1.6})
  fx.puff(at,around(out,.5).multiplyScalar(5).add(v),{delay:.08,life:1.8,size:[1,hull?8:3.6],heat:.3,cover:.55,drag:.9})
  if(!hull)boom(at,1.4)
 }

 const wing=new Vector3(),end=new Vector3()
 function shots(e,group,s,craft,late){
  const from=new Vector3().fromArray(e.from),way=new Vector3().fromArray(e.to).sub(from)
  const seconds=e.duration/60,speed=way.multiplyScalar(1/seconds)
  // Muzzle flashes travel with whoever fired.
  let owner=null
  if(!e.stray&&late<.07){
   let near=900
   for(const a of [s,...group?.ships??[],...craft]){
    if(a.gone||a.mode==='bay'||a.mode==='away')continue
    const d=Math.hypot(a.x-from.x,(a.y??0)-from.y,a.z-from.z)-(a.reactor?230:a.capital?a.length*.6:0)
    if(d<Math.min(14,near)){near=d;owner=a}
   }
  }
  const drift=speedOf(owner),heavy=big(owner)
  const h=(e.h??0)*rad,b=(e.bank??0)*rad
  for(const [gun,x] of e.mounts){
   wing.set(Math.cos(h)*Math.cos(b)*x,Math.sin(b)*x,Math.sin(h)*Math.cos(b)*x).add(from)
   // Outboard guns converge on the same point.
   const v=e.stray?speed:end.fromArray(e.to).sub(wing).multiplyScalar(1/seconds)
   const round=fx.bolt(gun,wing,v,seconds,late,e.amg?3:heavy&&!e.shell&&!e.defense?2.1:1)
   if(e.free)free.push({e,group,round})
   if(e.stray||!owner)continue
   const size=e.amg?21:heavy?e.shell||e.defense?7:13:2.3
   fx.flash(wing,drift,size,{life:heavy?.11:.06,strength:heavy?3.4:2.4,color:gunColor(gun)})
   if(heavy&&!e.shell)fx.puff(wing,drift.clone().addScaledVector(speed,.03),{life:.7,size:[1,5.5],heat:.8,cover:.5,drag:2})
  }
  // An anti-matter round goes off in the plating when it gets there.
  if(e.amg&&late<.07){
   fireball(end.fromArray(e.to).clone(),speedOf(group.ships[e.target]),8,seconds,{wisps:2,quiet:true})
   fx.puff(from,drift.clone().addScaledVector(speed,.05),{life:1.5,size:[2,10],heat:.95,cover:.7,drag:2.2})
  }
  if(!e.stray&&owner)fx.lamp(from,drift,e.amg?48:heavy?20:6,{life:e.amg?.2:.1,strength:heavy?1.3:.7,color:gunColor(e.mounts[0][0])})
 }

 // The Phase-Transit Cannon: violet light gathers in the bore, then one bolt.
 const violet=[.62,.3,1],white=[.86,.8,1]
 let bore=0
 function charging(s){
  const u=charged(s)
  if(!u){bore=fx.now;return}
  const at=new Vector3().fromArray(muzzle(s)),v=speedOf(s),aim=aimed(s)
  if(!aim)return
  const ahead=point(aim.b).sub(at).normalize()
  bore=Math.max(bore,fx.now-.2)
  while(bore<=fx.now){
   // Motes stream in from all round the bow and are swallowed by the core.
   for(let i=0;i<1+3*u;i++){
    const d=around(ahead,1.3),far=between(14,46),life=between(.4,.8)
    fx.spark(at.clone().addScaledVector(d,far),d.clone().multiplyScalar(-far/life).add(v),{life,width:.1+.1*u,strength:3+4*u,drag:0,length:.05,color:violet,fade:.2})
   }
   const r=5+20*u*u,beat=.85+.15*Math.sin(fx.now*(14+30*u))
   fx.flash(at,v,r*beat,{life:.1,strength:.5+1.5*u,color:violet,fade:.7})
   fx.flash(at,v,r*.42*beat,{life:.1,strength:.8+2.4*u,color:white,fade:.7})
   if(u>.5&&random()<.35)fx.shell(at,v,r*2.4,{life:.4,strength:.14*u,color:violet})
   fx.lamp(at,v,40+120*u,{life:.12,strength:.4+2.2*u*u,color:violet})
   bore+=.05
  }
 }
 function discharge(e,s,late){
  const from=new Vector3().fromArray(e.from),way=new Vector3().fromArray(e.to).sub(from),seconds=e.duration/60
  const speed=way.clone().multiplyScalar(1/seconds),n=way.normalize(),v=speedOf(s)
  if(late<.2){
   fx.flash(from,v,190,{life:.16,strength:3,color:white})
   fx.flash(from,v,110,{life:.7,strength:1.6,color:violet})
   fx.lamp(from,v,230,{life:1.1,strength:6,color:violet,hold:.06})
   fx.shell(from,v,90,{life:.5,strength:.5,color:violet})
   sparks(from,v,120,210,{way:n,open:.6,life:[.3,1.3],width:.16,color:white})
   boom(from,70)
  }
  // A knot of light as long as a fighter wing, with its wake.
  for(const [scale,x] of [[9,0],[5,.5],[5,-.5]])fx.bolt('phase',from.clone().add(new Vector3(x,x,0)),speed,seconds,late,scale)
 }
 function pierced(at,out,a,s){
  const v=speedOf(a),L=a?.length??120
  fx.flash(at,v,L*.9,{life:.22,strength:3,color:white})
  fx.flash(at,v,L*.6,{life:1.1,strength:1.5,color:violet})
  fx.lamp(at,v,L,{life:1.6,strength:6,color:violet,hold:.1})
  fx.shell(at,v,L*.9,{life:.8,strength:.3,color:violet})
  // It comes out on the far side.
  sparks(at,v,160,L*1.1,{way:out.clone().negate(),open:.45,life:[.5,2.2],width:.16,color:white})
  sparks(at,v,110,L*.8,{way:out,open:.9,life:[.5,2],width:.14})
  boom(at,L)
 }

 // A missile leaves the rail: a kick of smoke, then its trail does the rest.
 function launch(e){
  const at=new Vector3().fromArray(e.from??e.to),v=new Vector3().fromArray(e.v??[0,0,0])
  fx.flash(at,still,5,{life:.1,strength:3})
  fx.lamp(at,still,9,{life:.25,strength:1.6})
  for(let i=0;i<5;i++)fx.puff(at,around(v.clone().normalize().negate(),.5).multiplyScalar(between(6,22)),{life:between(.8,1.5),size:[.5,between(1.5,2.8)],heat:.5,cover:.6,drag:2,shade:.07})
 }
 const lit=new WeakMap()
 function motor(e){
  const at=new Vector3().fromArray(e.to),v=new Vector3().fromArray(e.v??[0,0,0]),back=v.clone().normalize().multiplyScalar(-1.7)
  at.add(back)
  trail(e,at,.9,(p,delay)=>{
   fx.puff(p,anywhere().multiplyScalar(.5).addScaledVector(v,.03),{delay,life:between(.9,1.9),size:[.3,between(.9,1.7)],heat:random()<.2?.9:.2,drag:.6,cover:.5,shade:e.enemy?.05:.09})
  },120)
  // The same brightness at any frame rate, and when time stands still.
  if(!(fx.now-(lit.get(e)??-1)<.035)){
   lit.set(e,fx.now)
   fx.flash(at,v,1.9,{life:.07,strength:2,color:e.enemy?[1,.36,.14]:[1,.66,.34],fade:.4})
  }
  if(random()<.25)fx.lamp(at,v,6,{life:.12,strength:.9})
 }
 // Foil and flares: a silver cloud that twinkles while it spreads.
 function chaff(e){
  const at=new Vector3().fromArray(e.to),v=new Vector3().fromArray(e.drift??[0,0,0]),long=e.duration/60
  fx.flash(at,v,6,{life:.12,strength:2.4,color:[.9,.95,1]})
  for(let i=0;i<4;i++)fx.puff(at,anywhere().multiplyScalar(between(3,8)).add(v),{life:long*between(.6,1),size:[.8,between(3,5)],heat:0,cover:.28,drag:1.5,shade:.16})
  for(let i=0;i<90;i++){
   const d=anywhere(),speed=between(4,22),t=random()**1.4*long*.95,gone=(1-Math.exp(-1.3*t))/1.3
   fx.flash(at.clone().addScaledVector(v,t).addScaledVector(d,speed*gone),v,between(.5,1.5),{delay:t,life:between(.05,.16),strength:between(1.5,5),color:random()<.75?[.8,.9,1]:[1,.8,.5],fade:.6})
  }
  for(let i=0;i<7;i++)fx.spark(at,anywhere().multiplyScalar(between(8,20)).add(v),{life:between(.7,1.5),width:.12,strength:7,drag:1.2,length:.05})
 }

 function add(e,group,s,craft){
  if(seen.has(e))return
  seen.add(e)
  const late=e.duration!=null?(e.duration-e.life)/60:e.spark?(8-e.life)/60:0
  const at=e.to&&new Vector3().fromArray(e.to)
  if(e.ptc)discharge(e,s,late)
  else if(e.missile){if(late<.1)launch(e)}
  else if(e.chaff)chaff(e)
  else if(e.blast){
   if(late>.5)return
   const drift=new Vector3().fromArray(e.drift??[0,0,0])
   if(e.length>=500)downfall(e,drift)
   else if(e.blast>=70)cataclysm(e,drift)
   else fireball(at,drift,e.blast)
  }else if(e.impact){
   if(late>.4)return
   const a=struck(group,s,craft,e.on)??(e.launch!=null?nearest(at,[s,...group?.ships.filter(a=>a.capital)??[]]):null)
   if(a?.reactor)jolts.torpedo=fx.now
   const out=new Vector3().fromArray(e.from).sub(at).normalize()
   if(e.ptcHit)pierced(at,out,a,s)
   warhead(at,speedOf(a),out,a?.reactor?34:Math.min(38,Math.max(20,(a?.length??100)*.2)))
   if(!a||e.shield||a.reactor?.shields>0)return
   const holed=a.capital||a.reactor&&carrier
   burning(a,holed?hole(a,at,a.reactor?17:Math.min(22,6+a.length*.055)):at,a.reactor?40:60)
  }else if(e.stoppedBlast){
   if(late<.3){fireball(at,still,17,0,{wisps:5})}
  }else if(e.airburst){
   if(late<.3)flak(at,e.airburst)
  }else if(e.spark)strike(e,group,s,craft,0)
  else if(e.mounts&&!e.torpedo&&e.duration)shots(e,group,s,craft,late)
 }
 function flak(at,r){
  fx.flash(at,still,r*1.5,{life:.1,strength:3,color:[1,.72,.42]})
  fx.lamp(at,still,r*1.1,{life:.3,strength:1.1})
  for(let i=0;i<5;i++){
   const d=anywhere()
   fx.puff(at.clone().addScaledVector(d,r*.18),d.clone().multiplyScalar(r*between(.3,1.1)),{life:between(.35,.8),size:[r*.12,r*between(.28,.55)],heat:.95,drag:3,cover:.85})
  }
  // What is left is a thin dark rag of soot, not a ball.
  for(let i=0;i<4;i++)fx.puff(at.clone().addScaledVector(anywhere(),r*.3),anywhere().multiplyScalar(r*between(.1,.35)),{delay:.12,life:between(1.2,2.6),size:[r*.2,r*between(.4,.85)],heat:.12,drag:1.4,cover:between(.14,.3),shade:.014,spin:.3})
  sparks(at,still,13,r*8,{life:[.15,.55],width:.05,strength:4,drag:1.6})
  boom(at,r*.3)
 }
 // Where torpedoes went in, in the coordinates of the packed model.
 function hole(a,at,r){
  const list=scars.get(a)??[],{geo,length}=a.reactor?{geo:carrier.hull.geometry,length:1}:model(a.type),scale=a.reactor?1:length/a.length
  if(!list.length)scars.set(a,list)
  q.setFromEuler(pose.set((a.pitch??0)*rad,-a.h*rad,(a.bank??0)*rad))
  const p=at.clone().sub(point(a)).applyQuaternion(turn.copy(q).invert()).multiplyScalar(scale)
  // The simulated hull is coarse, so move the mark onto the plating you see.
  const v=geo.attributes.position,n=geo.index?.count??v.count,on=new Vector3(),skin=p.clone()
  let best=Infinity
  for(let i=0;i<n;i+=3){
   on.fromBufferAttribute(v,geo.index?geo.index.getX(i):i)
   if(on.distanceToSquared(p)>(60*scale)**2)continue
   side.a.copy(on)
   ;[side.b,side.c].forEach((c,k)=>c.fromBufferAttribute(v,geo.index?geo.index.getX(i+k+1):i+k+1))
   const d=side.closestPointToPoint(p,on).distanceToSquared(p)
   if(d<best){best=d;skin.copy(on)}
  }
  list.push({x:skin.x,y:skin.y,z:skin.z,r:r*scale,born:fx.now})
  if(list.length>8)list.shift()
  return skin.divideScalar(scale).applyQuaternion(q).add(point(a))
 }
 const nearest=(p,list)=>list.reduce((best,a)=>!best||p.distanceTo(point(a))<p.distanceTo(point(best))?a:best,null)
 // A fire on a hull, kept in the ship's own coordinates.
 function burning(a,at,seconds,size=Math.min(9,2.5+a.length*.02||8)){
  const h=a.h*rad,x=at.x-a.x,z=at.z-a.z
  fires.push({a,x:x*Math.cos(h)+z*Math.sin(h),y:at.y-(a.y??0),z:z*Math.cos(h)-x*Math.sin(h),born:fx.now,life:seconds,size,due:fx.now})
  if(fires.length>26)fires.shift()
 }

 // Lay puffs along the way a ship has flown, close enough to read as one trail.
 function trail(key,at,gap,put,limit=60){
  const last=trails.get(key)
  if(!last||last.at.distanceTo(at)>gap*limit){trails.set(key,{at:at.clone(),now:fx.now});return}
  const d=last.at.distanceTo(at),n=Math.floor(d/gap)
  if(!n)return
  const span=fx.now-last.now,step=at.clone().sub(last.at).multiplyScalar(gap/d)
  for(let i=1;i<=n;i++)put(last.at.add(step),-span*(1-i*gap/d))
  last.now=fx.now
 }
 const spot=new Vector3(),q=new Quaternion(),turn=new Quaternion(),side=new Triangle()
 function suffering(a){
  if(a.gone||a.destroyed)return
  const doomed=a.doom!=null,k=health(a)
  if(a.capital){
   // Damage shows along the hull long before the end.
   const want=doomed?14:k<.9?Math.ceil((.95-k)*9):0
   let n=fires.filter(f=>f.a===a&&f.hull).length
   const h=a.h*rad
   while(n++<want){
    const z=between(-.42,.42),x=(random()-.5)*.1,y=.07
    spot.set(a.x+a.length*(x*Math.cos(h)-z*Math.sin(h)),a.y+y*a.length*(random()<.6?1:-.6),a.z+a.length*(x*Math.sin(h)+z*Math.cos(h)))
    burning(a,spot,between(14,30));fires.at(-1).hull=true
   }
   return
  }
  if(!doomed&&k>wounded)return
  q.setFromEuler(pose.set((a.pitch??0)*rad,-a.h*rad,(a.bank??0)*rad))
  spot.set(0,0,a.length*.34).applyQuaternion(q).add(point(a))
  const size=a.length*(doomed?.29:.22+.2*(1-k/wounded)),v=speedOf(a)
  // Flames come and go in licks a few puffs long. Single hot puffs among the
  // smoke would read as a string of beads.
  const fire=doomed?.9:.12+.6*(1-k/wounded)
  trail(a,spot,size*(doomed?.34:.42),(p,delay)=>{
   const lick=flames.get(a)??{hot:false,left:0}
   if(--lick.left<0){lick.hot=random()<fire;lick.left=Math.floor(between(3,8))}
   flames.set(a,lick)
   const lay=(life,from,to,heat,cover)=>fx.puff(p.clone().addScaledVector(anywhere(),size*.16),anywhere().multiplyScalar(size*.5).addScaledVector(v,.1),{delay,life,size:[size*from,size*to],heat,drag:1,cover,spin:.5})
   if(!doomed||!lick.hot)lay(between(1,1.7),between(.4,.7),between(1,1.9),between(.08,.3),between(.16,.3))
   if(lick.hot)doomed?lay(between(.6,1.6),between(.4,.75),between(.9,2),between(.72,1.02),between(.4,.7)):lay(between(.3,.65),between(.3,.55),between(.6,1),between(.75,1),between(.35,.6))
   if(doomed&&random()<.18)fx.spark(p,anywhere().multiplyScalar(18).addScaledVector(v,.4),{delay,life:between(.3,1),width:.04,strength:4})
  })
  if(doomed&&random()<.3)fx.lamp(spot,v,a.length*1.1,{life:.22,strength:between(.6,1.5)})
 }

 function remain(a,order){
  const age=fx.now-wrecks.get(a).born
  let w=wrecks.get(a).w
  if(!w){
   const key=a.type+Math.round(a.length*10)
   w=wrecks.get(a).w=(shelf[key]??=[]).pop()??wreckModel(model(a.type),a.length,a.capital,order)
   w.key=key
   scene.add(w.g)
  }
  w.g.visible=true
  w.g.position.set(a.x+a.vx*.3*age,a.y+(a.vy??0)*.3*age,a.z+a.vz*.3*age)
  w.g.rotation.set((a.pitch??0)*rad,-a.h*rad,(a.bank??0)*rad)
  // A cruiser holds together until its core goes.
  w.set(Math.max(0,age-(a.base?collapse-.1:a.capital?.72:0)),remains(a))
  w.g.updateMatrixWorld()
  if(age>(a.capital?28:3.2))return
  // The pieces burn as they drift apart.
  const drift=speedOf(a).multiplyScalar(.3),n=a.capital?w.count:5,size=a.length*(a.capital?.045:.2)
  const store=wrecks.get(a).due??=[]
  for(let i=0;i<n;i++){
   if(!((store[i]??0)<=fx.now))continue
   store[i]=fx.now+(a.capital?.16:.035)*between(.7,1.3)
   const out=1-age/(a.capital?28:3.2)
   fx.puff(w.piece(i,spot),anywhere().multiplyScalar(size*.5).add(drift),
    {life:between(.8,1.6)*(a.capital?1.5:1),size:[size*.35,size*between(.9,1.6)*(.4+.6*out)],heat:out>.35||random()<out?1.05*(.5+.5*out):.3,drag:.5,cover:.8})
  }
 }
 // One wreck of each kind is ready before the first shot.
 function stock(type,{length,capital}){
  const key=type+Math.round(length*10),w=wreckModel(model(type),length,capital)
  w.g.visible=false
  scene.add(w.g);(shelf[key]??=[]).push(w)
  return w.g
 }
 // Seconds since a pilot's shield and plating were last hit, for the cockpit.
 scene.userData.felt=i=>[fx.now-(jolts['pilot'+i]??-99),fx.now-(jolts['pilot'+i+' skin']??-99)]
 return {
  fx,stock,
  wear(a,marks){
   // Concordia's own crews patch her up in ten minutes.
   const list=a.reactor?scars.get(a)?.filter(k=>fx.now-k.born<600):scars.get(a),worn=a.shield==null||!specs[a.type]?0:Math.min(1,Math.max(0,1-a.armor/specs[a.type].armor)*1.05)
   marks.worn.value=Math.max(a.doom!=null?1:worn,list?.length?.02:0)
   marks.crater.value.forEach((v,i)=>{const k=list?.[i];v.set(k?.x??0,k?.y??0,k?.z??0,(k?.r??0)*(k&&a.reactor?Math.min(1,(600-fx.now+k.born)/60):1));marks.since.value[i]=k?fx.now-k.born:0})
  },
  // Seconds since a torpedo last hit Concordia.
  get struck(){return fx.now-(jolts.torpedo??-99)},
  effect(s,e,craft){
   if(seen.has(e))return
   const group=[s.skirmish,s.raid,s.range].find(g=>g?.effects.includes(e))
   if(group)add(e,group,s,craft)
  },
  // Which ships the caller should leave to the wreck instead of the hull.
  wrecked:a=>wrecks.has(a),
  update(s,craft,seconds){
   if(fx.begin(seconds)){
    for(const g of [s.raid,s.skirmish,s.range])for(const e of g?.effects??[])lit.delete(e)
    seen=new WeakSet();trails=new WeakMap();fires=[];booms=[];jolts={};free=[];scars=new WeakMap()
    for(const {w} of wrecks.values())if(w)w.g.visible=false
    wrecks.clear();shields.clear()
   }
   for(const group of [s.raid,s.skirmish,s.range]){
    if(!group||group!==s.range&&group.system!==s.system)continue
    for(const e of group.effects){
     add(e,group,s,craft)
     if(e.missile)motor(e)
     if(e.torpedo&&!e.stopped){
      const k=(e.duration-e.life)/e.duration
      spot.fromArray(e.from).lerp(end.fromArray(e.to),k)
      trail(e,spot,1.5,(p,delay)=>fx.puff(p,anywhere().multiplyScalar(.9),{delay,life:between(.7,1.5),size:[.5,between(1.2,2.3)],heat:random()<.25?.95:.35,drag:.6,cover:.55,shade:.05}))
     }
    }
    group.ships?.forEach((a,i)=>{
     if(a.destroyed&&a.lostAt!=null&&seconds-a.lostAt/60<remains(a)&&seconds>=a.lostAt/60){
      if(!wrecks.has(a))wrecks.set(a,{born:fx.now-(seconds-a.lostAt/60),group})
      remain(a,i+1)
     }else if(!a.gone)suffering(a)
    })
   }
   // A hurt fighter of ours trails smoke all the way home.
   for(const a of craft){
    const bad=a.mode==='bay'||a.mode==='away'?0:mauled(a)
    if(bad<.5)continue
    q.setFromEuler(pose.set((a.pitch??0)*rad,-a.h*rad,(a.bank??0)*rad))
    spot.set(.45,.1,1.7).applyQuaternion(q).add(point(a))
    const v=speedOf(a)
    trail(a,spot,.55,(p,delay)=>{
     const hot=random()<(bad-.6)*.8
     fx.puff(p.clone().addScaledVector(anywhere(),.22),anywhere().multiplyScalar(.9).addScaledVector(v,.1),{delay,life:hot?between(.25,.5):between(.7,1.5),size:[between(.16,.3),hot?between(.5,.8):between(.7,1.1+.5*bad)],heat:hot?1.1:between(.05,.24),drag:1,cover:hot?.8:between(.1,.24),spin:.5})
     if(hot&&random()<.2)fx.spark(p,anywhere().multiplyScalar(7).addScaledVector(v,.4),{delay,life:between(.3,.9),width:.04,strength:4})
    })
   }
   for(const [a,{w,born,group}] of wrecks)if(fx.now-born>remains(a)||group!==s.raid&&group!==s.skirmish||group.system!==s.system){
    if(w){w.g.visible=false;scene.remove(w.g);shelf[w.key].push(w)}
    wrecks.delete(a)
   }
   // The captain's own rounds end in whatever they hit, not at a set range.
   free=free.filter(({e,group,round})=>group.effects.includes(e)||void(e.life>1&&fx.douse(round)))
   fires=fires.filter(f=>fx.now<f.born+f.life&&!f.a.gone&&!f.a.destroyed)
   charging(s)
   for(const f of fires)while(f.due<=fx.now){
    const {a}=f,h=a.h*rad,u=1-(fx.now-f.born)/f.life
    spot.set(a.x+f.x*Math.cos(h)-f.z*Math.sin(h),(a.y??0)+f.y,a.z+f.x*Math.sin(h)+f.z*Math.cos(h))
    // A tongue of flame, fed from within, that leans away and breaks up.
    const v=speedOf(a),up=f.y<0?-1:1,size=f.size*(.4+.6*u),reach=size*between(.9,2.2)
    spot.x+=(random()-.5)*size*.5;spot.z+=(random()-.5)*size*.5
    fx.puff(spot,v.add(new Vector3((random()-.5)*size*.7,up*reach,(random()-.5)*size*.7)),
     {life:between(.7,1.6),size:[size*.34,size*between(.6,1.15)],heat:random()<.75?between(.85,1.15):.3,drag:.7,cover:.8,spin:.9})
    if(random()<.1)fx.spark(spot,v.add(anywhere().multiplyScalar(size*3)),{life:between(.3,1.1),width:.05,strength:4})
    if(random()<.12)fx.lamp(spot,still,size*2.4,{life:.3,strength:between(.5,1.2)})
    f.due+=between(.07,.13)
   }
   shields.update(fx.now)
   fx.finish()
  },
  // How hard the lens is shaken, 0 to about 1. `pilot` feels the hits on that fighter.
  shake(at,pilot){
   const felt=fx.now-(jolts['pilot'+pilot]??-9)
   let power=felt<1.2?.5*Math.exp(-felt*5):0
   for(const b of booms){
    const age=fx.now-b.born
    if(age<0||age>2.2)continue
    const near=at.distanceTo(b.at)/(b.power*2.4)
    power+=Math.exp(-age*3.4)*Math.min(1,b.power/24)/(1+near*near*near)
   }
   return Math.min(1,power)
  }
 }
}
