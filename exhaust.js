import * as T from 'three'
import {group,glow} from './models.js'
import {nozzles} from './fighters.js'
import {railAlignment} from './flight.js'
import {launchPower} from './deck.js'

// Star Wars drives: a white-hot nozzle, a saturated plume and a soft halo.
// Everything is a function of simulation state, so pauses freeze the flame.
const ion={tint:0x0f5cff,hot:0xa6e2ff,halo:0x2f8bff}
const fusion={tint:0xff6210,hot:0xffc472,halo:0xff6a14}
const failing={tint:0xff3c10,hot:0xffb27a,halo:0xff5924}
const ramp=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)

// Unit plume along +Z. Swells just behind the nozzle, then tapers away.
const profile=Array.from({length:25},(_,i)=>{
 const t=i/24
 return new T.Vector2((1+.16*Math.sin(Math.PI*Math.min(1,t*3.2)))*(1-t)**.62+.0001,t)
})
const flame=new T.LatheGeometry(profile,28).rotateX(Math.PI/2)
const disk=new T.CircleGeometry(1,40)

const vertexShader=`varying vec3 n,eye,p;
void main(){
 p=position;n=normalMatrix*normal;
 vec4 v=modelViewMatrix*vec4(position,1.);
 eye=-v.xyz;gl_Position=projectionMatrix*v;
}`
const common=`uniform float power,boost,time,seed,core,spool;uniform vec3 tint,hot;
varying vec3 n,eye,p;
float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5);}
float noise(vec2 q){
 vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}`
// The surface stands in for a volume: rays crossing the middle pass through
// more gas than rays that graze the edge.
const plumeShader=common+`
void main(){
 // MSAA can sample past the tip, where the normal also vanishes.
 float t=clamp(p.z,0.,1.),depth=min(1.,abs(dot(n,eye))/max(1e-6,length(n)*length(eye)));
 float side=atan(p.y,p.x);
 float flow=noise(vec2(cos(side)*2.+seed,t*7.-time*13.))*.6+noise(vec2(sin(side)*4.-seed,t*17.-time*29.))*.4;
 float body=pow(depth,mix(2.1,1.5,core))*pow(1.-t,mix(1.35,1.9,core));
 body*=mix(.75+.5*flow,.92+.16*flow,core);
 // Standing shock diamonds appear only under full burner.
 float shock=pow(max(0.,.5+.5*cos(t*44.)),5.)*(1.-t)*boost;
 vec3 c=mix(tint,hot,clamp(core*(1.-t*1.3)+.3*depth*(1.-t)*(1.-t),0.,1.));
 c+=spool*mix(vec3(.18,.36,.95),vec3(2.6,3.,3.2),core);
 gl_FragColor=vec4(c*(body*(1.+shock*1.7)*power*mix(2.1,3.8,core)*(1.+boost*.5)),1.);
}`
const nozzleShader=common+`
void main(){
 float r=length(p.xy),centre=exp(-r*r*2.6);
 float churn=.88+.24*noise(p.xy*3.+vec2(seed,time*9.));
 vec3 c=mix(tint*1.6,hot*4.6,centre*(.35+.65*power));
 c*=churn*(.16+power*(1.+boost*.6))*(1.-.75*smoothstep(.8,1.,r));
 gl_FragColor=vec4(c,1.);
}`

// One engine group shares its power, burner and clock across every nozzle.
function drive(palette,spread=1){
 const shared={power:{value:0},boost:{value:0},time:{value:0},spool:{value:0},
  tint:{value:new T.Color(palette.tint)},hot:{value:new T.Color(palette.hot)}}
 const jets=[]
 const material=(fragmentShader,seed,core,options)=>new T.ShaderMaterial({vertexShader,fragmentShader,
  uniforms:{...shared,seed:{value:seed},core:{value:core}},...options})
 const gas={transparent:true,depthWrite:false,blending:T.AdditiveBlending}
 return {
  // haloAt lifts the halos out of a recessed outlet, clear of its walls.
  add(parent,x,y,z,r,length,haloAt=r*.5){
   const g=group(parent,x,y,z),seed=jets.length*2.7+1
   const face=new T.Mesh(disk,material(nozzleShader,seed,0))
   face.scale.setScalar(r)
   const outer=new T.Mesh(flame,material(plumeShader,seed,0,gas))
   const inner=new T.Mesh(flame,material(plumeShader,seed+9,1,gas))
   g.add(face,outer,inner)
   const wide=glow(g,0,0,haloAt,1,palette.halo),tight=glow(g,0,0,haloAt,1,palette.hot)
   jets.push({g,outer,inner,wide,tight,r,length,seed})
  },
  paint(next){
   shared.tint.value.set(next.tint);shared.hot.value.set(next.hot)
   for(const j of jets){j.wide.material.color.set(next.halo);j.tight.material.color.set(next.hot)}
  },
  update(power,boost,time,spool=0){
   shared.spool.value=spool
   shared.power.value=power;shared.boost.value=boost;shared.time.value=time
   for(const {g,outer,inner,wide,tight,r,length,seed} of jets){
    g.visible=power>.01
    if(!g.visible)continue
    const flicker=1+.035*Math.sin(time*41+seed)+.025*Math.sin(time*67+seed*3)
    const reach=length*(.16+.84*power)*(1+boost*1.25)*flicker
    outer.scale.set(r*1.04,r*1.04,reach)
    inner.scale.set(r*.6,r*.6,reach*.62)
    wide.scale.setScalar(spread*r*(5+8*power+6*boost)*flicker)
    tight.scale.setScalar(r*(2.2+2.2*power+1.8*boost)*flicker)
    wide.material.opacity=(.2+.55*power)*spread
    tight.material.opacity=.15+.6*power
   }
  }
 }
}

// Concordia idles on a banked orange glow and lights up with way on the ship.
export function carrierDrive(parent,mounts,r=4.25,length=3.9){
 const d=drive(fusion,.45)
 for(const [x,y,z] of mounts)d.add(parent,x,y,z,r,length)
 return (s,time)=>{
  const speed=Math.hypot(s.vx,s.vz),demand=Math.max(0,Math.min(s.speed,s.power[0]*8)-speed)
  d.update(Math.min(1,.26+speed/48+Math.min(.3,demand*.016)),0,time)
 }
}

// Clydesdale transports burn like Concordia: a hot orange nozzle and a short
// plume inside a soft halo, sized to the model's own engine outlets.
export function transportDrive(parent,nozzles){
 const d=drive(fusion,.45)
 // The outlets sit about one radius deep inside their drums.
 for(const [x,y,z,r] of nozzles)d.add(parent,x,y,z+r*.15,r*.9,r*.7,r*.92)
 return (a,time)=>d.update(Math.min(1,.26+Math.hypot(a.vx,a.vz)/48),0,time)
}

// Kilrathi drives burn a deep amber from the lit throat of each WC2 nozzle.
const amber={tint:0xff4a08,hot:0xffb55e,halo:0xff5410}
export function kilrathiDrive(parent,nozzles,capital){
 const d=drive(amber,capital?.4:.3)
 for(const [x,y,z,r] of nozzles)d.add(parent,x,y,z+r*.1,r*.86,r*(capital?3.2:6),r)
 return (a,time)=>d.update(Math.min(1,.4+Math.hypot(a.vx,a.vz)/60),0,time)
}

// Mount in the imported models' centered coordinates, before scene scaling.
export function escortDrive(parent,cruiser,nozzles){
 const d=drive(fusion,cruiser?.58:.48)
 // Nozzles found in the model itself: [x,y,z,radius] at the glowing outlets.
 if(nozzles?.length){
  for(const [x,y,z,r] of nozzles)d.add(parent,x,y,z+r*.15,r*.92,r*8)
  return (a,time)=>d.update(Math.min(1,.24+Math.hypot(a.vx,a.vz)/50),0,time)
 }
 for(const side of [-1,1]){
  if(cruiser){
   for(const x of [7.65,22.75])for(const y of [-18.6,-5.22])
    d.add(parent,side*x,y,172.6,4.35,37)
  }else{
   const outlet=group(parent,side*73.2,-4.36,128.8)
   outlet.scale.x=2.28
   d.add(outlet,0,0,0,7.65,51)
  }
 }
 return (a,time)=>d.update(Math.min(1,.24+Math.hypot(a.vx,a.vz)/50),0,time)
}

// Throttle follows the same flight phases as the deck crew and the engine mix.
// The rail run is the only burner in the simulation. It fades after departure.
function throttle(a,s,time){
 if(a.visit)return [a.visit.power,a.visit.boost]
 const speed=Math.min(1,Math.hypot(a.vx-s.vx,a.vy,a.vz-s.vz)/145)
 let power=0,boost=0
 if(a.mode==='launch'){
  power=launchPower(a.u)
  boost=ramp(a.u,railAlignment,railAlignment+.24)
 }else if(a.mode==='land')power=.5*(1-ramp(a.u,4.8,7.9))
 else if(a.mode!=='bay'){
  power=.68+.27*speed
  if(a.mode==='patrol'){boost=1-ramp(a.u,.2,2.4);power+=(1-power)*boost}
 }
 if(a.fault==='surge'){
  power*=.24+.9*Math.max(0,Math.sin(time*16)+.28*Math.sin(time*39));boost=0
 }
 return [Math.min(1,power),boost]
}

export function wingExhaust(wing,craft){
 const drives=wing.map((f,i)=>{
  const d=drive(ion)
  // The deck crew's placeholder cones gave way to these plumes.
  for(const m of [...f.children])if(m.geometry?.type==='ConeGeometry')m.removeFromParent()
  for(const [offset,y,z,r] of nozzles[craft[i].type])
   for(const x of offset?[-offset,offset]:[0])d.add(f,x,y,z,r,r*15)
  return {d,fault:false}
 })
 return (s,time)=>craft.forEach((a,i)=>{
  const j=drives[i],fault=a.fault==='surge'
  if(fault!==j.fault){j.d.paint(fault?failing:ion);j.fault=fault}
  const spool=a.mode==='launch'?1-ramp(a.u,railAlignment,railAlignment+.2):0
  j.d.update(...throttle(a,s,time),time,spool)
 })
}
