import * as T from 'three'
import {reach,workshop} from './cockpit-kit.js'
import {setup as rapier} from './cockpit-rapier.js'
import {sabre,broadsword,epee,ferret} from './cockpit-fleet.js'
import {fighterDisplay} from './displays.js'
import {scope,profile,green,gold,red} from './instruments.js'
import {kps,screenGroup} from './campaign.js'
import {raiders} from './warband.js'
import {specs} from './wc2-data.js'
import {bank,types} from './stick.js'
import {traffic} from './traffic.js'
import {seatedTick} from './deck.js'

// Cockpits modelled in 3D. They live in their own scene around a fixed eye, so
// close work keeps full precision however far the fighter is from the origin.
// It is drawn over the finished world, so nothing outside can poke through.
const unit=.27*.00395,rad=Math.PI/180
const yaws=[0,Math.PI/2,-Math.PI/2,-Math.PI]
const ships=[rapier,sabre,ferret,null,broadsword,epee]
export const solid=id=>!!ships[id]
// Whether the pilot is in the seat: not while parked, until boarding is done,
// and not once they have climbed out after landing.
// Always a true boolean: three.js hides an object only when visible===false.
export const seated=a=>a.mode!=='bay'||(!a.turnaround&&a.deck.prep>=seatedTick+72)||a.turnaround>600

function surface(w,h){
 const el=document.createElement('canvas');el.width=w;el.height=h
 const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 return {map,c:el.getContext('2d')}
}
export function cockpitView(id){
 const ship=ships[id],{axis,regions}=ship
 const scene=new T.Scene(),lens=new T.PerspectiveCamera(65,1,.04,4000),cabin=new T.Group(),grip=new T.Group()
 lens.matrixAutoUpdate=true
 cabin.scale.setScalar(unit);cabin.position.z=-reach*unit;scene.add(cabin);cabin.add(grip)
 const left=surface(720,648),right=surface(720,648),panel=surface(...ship.size)
 const kit=workshop(axis),gripKit=workshop(axis),pilotKit=workshop(axis),legKit=workshop(axis)
 gripKit.pilotPut=pilotKit.put
 const raise=gripKit.raise
 gripKit.raise=(...args)=>{raise(...args);pilotKit.raise(...args)}
 // The pilot's legs stay put in the footwell, but leave with the pilot.
 kit.legs=legKit
 const lift=kit.raise
 kit.raise=(...args)=>{lift(...args);legKit.raise(...args)}
 const {pivot}=ship.build(kit,gripKit,{left:left.map,right:right.map,panel:panel.map},cabin)
 kit.finish(cabin)
 const stick=new T.Group();stick.position.copy(pivot);grip.add(stick)
 const held=new T.Group();held.position.copy(pivot).negate();stick.add(held);gripKit.finish(held)
 const pilot=new T.Group();held.add(pilot);pilotKit.finish(pilot)
 const body=new T.Group();cabin.add(body);legKit.finish(body)

 const sun=new T.DirectionalLight(0xffffff,5.9)
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-.27,right:.27,top:.27,bottom:-.27,near:.1,far:1.5})
 sun.shadow.normalBias=.0007;sun.shadow.bias=-.0006;sun.shadow.radius=2.2
 const fill=new T.HemisphereLight(0xb9c4d6,0x75604a,1.5)
 const deck=new T.DirectionalLight(0xbfdcff,0);deck.position.set(.1,1,-.35)
 scene.add(sun,sun.target,fill,deck)
 // Instrument light. Intensities are tiny because the cabin is a few centimetres wide.
 const bulb=(color,power,x,y,z,range=130)=>{
  const l=new T.PointLight(color,power*1e-3,range*unit,2)
  l.position.set(x,y,z);cabin.add(l);return l
 }
 const [gx,gy]=ship.glow,[fx,fy]=ship.flood
 for(const d of [-1,1])bulb(0x5dffa0,ship.single?.55:1.1,d*gx,gy,40)
 bulb(0xffcf9c,3.4,-fx,fy,40,170);bulb(0xffcf9c,3.4,fx,fy,40,170);bulb(0xffd9b0,2.2,0,-70,92,150);bulb(0x8dffb0,.35,0,38,50,70)
 for(const d of [-1,1])bulb(0xffd2a4,3.2,d*96,30,205,210)
 // Every fighter has the same number of lamps, so they all share their shaders.
 for(const d of [-1,1])bulb(0xffdcb4,id?2.6:0,d*124,-64,96,170)
 const alarm=bulb(0xff2a14,0,0,-52,26,220)

 // The windscreen catches the sun in its scratches and the screens at its foot.
 const sunward=new T.Vector3()
 scratches??=smears();cracks??=shatter()
 const glass=new T.Mesh(new T.PlaneGeometry(620,360),new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
  uniforms:{cracks:{value:cracks},hurt:{value:0},struck:{value:0},flare:{value:new T.Color()},time:{value:0},marks:{value:scratches},sun:{value:sunward},tint:{value:new T.Color()},lit:{value:1},screens:{value:new T.Color(.1,.62,.34)}},
  vertexShader:`varying vec2 spot;varying vec3 ray;
  void main(){spot=uv;vec4 p=modelMatrix*vec4(position,1.);ray=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader:`uniform sampler2D marks,cracks;uniform vec3 sun,tint,screens,flare;uniform float lit,hurt,struck,time;
  varying vec2 spot;varying vec3 ray;
  void main(){
   vec4 m=texture2D(marks,spot*vec2(2.1,1.2));
   float facing=max(0.,dot(normalize(ray),sun));
   float veil=.002+.01*pow(facing,7.)+.2*pow(facing,40.);
   vec2 rim=smoothstep(vec2(0.),vec2(.2),min(spot,1.-spot));
   vec3 c=tint*lit*veil*(m.r*.8+.2)*rim.x*rim.y;
   vec2 q=(spot-vec2(.5,.31))*vec2(1.72,1.);
   float a=exp(-pow(length((abs(q)-vec2(.37,.0))/vec2(.17,.1)),4.));
   c+=screens*a*.011*(.7+m.g);
   // Three cracks, each in its own channel, open up as the armour goes.
   vec3 open=smoothstep(vec3(.35,.6,.8),vec3(.42,.67,.87),vec3(hurt));
   float split=dot(texture2D(cracks,(spot-.5)/vec2(.34,.3)+.5).rgb,open);
   c+=split*(tint*lit*(.035+.5*pow(facing,3.))+screens*.03+flare*.5);
   c+=flare*(.05+.35*m.r+.4*(1.-rim.x*rim.y));
   // Smoke from burning wiring drifts up in front of the panel.
   float haze=0.;
   if(hurt>.55){
    vec2 w=spot*vec2(5.,3.)+vec2(sin(time*.3+spot.y*6.)*.35,-time*.22);
    float g=texture2D(marks,w*.13).g+texture2D(marks,w*.31+vec2(.3,-time*.03)).g*.6;
    haze=smoothstep(.01,.13,g)*smoothstep(.55,1.,hurt)*.42*smoothstep(.95,.25,spot.y);
   }
   c+=haze*(tint*lit*.05+vec3(.07,.055,.05)+screens*.05);
   gl_FragColor=vec4(c,haze);
  }`}))
 glass.position.set(0,10,-30);glass.rotation.x=.5;cabin.add(glass)

 // Sparks jump from the panel when a shot goes through the plating.
 const sparks=Array.from({length:26},()=>({at:new T.Vector3(),v:new T.Vector3(),end:0,life:1})),line=new T.BufferGeometry()
 line.setAttribute('position',new T.BufferAttribute(new Float32Array(sparks.length*6),3))
 line.setAttribute('color',new T.BufferAttribute(new Float32Array(sparks.length*6),3))
 const shower=new T.LineSegments(line,new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
 shower.frustumCulled=false;shower.visible=false;cabin.add(shower)
 const flash=bulb(0xffa050,0,0,-40,40,200)
 let burst=99,clock=0
 function spit(now,skin){
  const dt=Math.min(.05,Math.max(0,now-clock));clock=now
  if(skin<burst){
   const d=Math.random()<.5?-1:1,x=d*(20+Math.random()*gx*.7)
   for(const p of sparks){
    p.at.set(x,gy+20,34);p.life=.25+Math.random()*.8;p.end=now+p.life
    p.v.set((Math.random()-.5)*150-d*40,30+Math.random()*130,20+Math.random()*90)
   }
  }
  burst=skin
  const lit=sparks.some(p=>p.end>now)
  shower.visible=lit;flash.intensity=skin<.5?.02*Math.exp(-skin*9)*(Math.sin(now*90)>-.3?1:.2):0
  if(!lit)return
  const at=line.attributes.position,ink=line.attributes.color
  sparks.forEach((p,i)=>{
   p.v.y-=260*dt;p.at.addScaledVector(p.v,dt)
   const left=Math.max(0,(p.end-now)/p.life),k=left>0?.016+.012*left:0
   at.setXYZ(2*i,p.at.x,p.at.y,p.at.z);at.setXYZ(2*i+1,p.at.x-p.v.x*k,p.at.y-p.v.y*k,p.at.z-p.v.z*k)
   ink.setXYZ(2*i,9*left,5*left*left,1.6*left*left);ink.setXYZ(2*i+1,0,0,0)
  })
  at.needsUpdate=ink.needsUpdate=true
 }

 const q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),head=new T.Vector3()
 let rattle=0,yaw=0,last=0,cover=-1,star,tick=-1,bank=0,pitch=0,speed=0,shake=0
 function reset(){yaw=0;last=0;cover=-1}
 // Aim both cameras. Returns the layout row that holds the boresight.
 function aim(camera,model,seat,direction,a,aspect){
  const now=performance.now()/1000,dt=last?Math.min(.1,now-last):10;last=now
  const ease=1-Math.exp(-dt*7)
  yaw+=(yaws[direction]-yaw)*ease;if(Math.abs(yaws[direction]-yaw)<.001)yaw=yaws[direction]
  const v1=Math.hypot(a.vx,a.vy,a.vz),push=dt>1?0:T.MathUtils.clamp((v1-speed)*.2,-1,1)
  speed+=(v1-speed)*(1-Math.exp(-dt*4))
  bank+=((a.bank??0)-bank)*(1-Math.exp(-dt*5));pitch+=((a.pitch??0)-pitch)*(1-Math.exp(-dt*5))
  // The pilot breathes, leans into turns and is pressed back by the catapult,
  // which is also the only thing that rattles the cabin.
  shake+=((a.mode==='launch'?.12:0)-shake)*(1-Math.exp(-dt*3))
  const knock=rattle*.9
  head.set(knock*Math.sin(now*67)-bank*.012+shake*Math.sin(now*31)*.5,.15*Math.sin(now*1.1)+shake*Math.sin(now*43)+knock*Math.sin(now*83)-pitch*.02,push*2).multiplyScalar(unit)
  lens.position.copy(head);lens.rotation.set(0,yaw,0)
  camera.position.copy(head).applyQuaternion(model.quaternion).add(seat)
  camera.quaternion.copy(model.quaternion).multiply(lens.quaternion)
  const wide=Math.max(1,1.6/aspect)
  camera.fov=2*Math.atan(Math.tan(32.5*rad)*wide)/rad
  return axis+(100-axis)*Math.min(1,Math.abs(Math.sin(yaw/2))*Math.SQRT2)
 }
 function update(camera,s,craft,wing,index,time,msg){
  const a=craft[index],model=wing[index]
  pilot.visible=body.visible=seated(a)
  lens.fov=camera.fov;lens.aspect=camera.aspect;lens.view={...camera.view};lens.updateProjectionMatrix()
  const world=model.parent
  star??=world.children.find(o=>o.isDirectionalLight&&o.castShadow)
  q.copy(model.quaternion).invert()
  sunward.copy(star.position).sub(star.target.position).normalize().applyQuaternion(q)
  sun.position.copy(sunward).multiplyScalar(.7);sun.color.copy(star.color)
  // Inside the hull the sun is replaced by the passing tunnel lamps.
  v.set(a.x-s.x,a.y,a.z-s.z).applyAxisAngle(T.Object3D.DEFAULT_UP,s.h*rad)
  const inside=a.mode==='bay'||Math.abs(v.x)<46&&v.y<34&&v.y>-20&&Math.abs(v.z)<98&&['launch','land'].includes(a.mode)
  cover=cover<0?+inside:cover+(inside-cover)*.07
  sun.intensity=star.intensity*(1-cover)
  deck.intensity=cover*(1.1+(a.mode==='bay'?0:1.1*Math.max(0,Math.sin(v.z*.6))))
  scene.environment=world.environment
  e.setFromQuaternion(model.quaternion,'XYZ');scene.environmentRotation.set(-e.x,-e.y,-e.z)
  scene.environmentIntensity=1.15*(1-.6*cover)
  glass.material.uniforms.tint.value.copy(star.color);glass.material.uniforms.lit.value=1-cover
  stick.rotation.set(-pitch*.004,0,-T.MathUtils.clamp((a.bank??0),-70,70)*.0022)
  const fight=a.battle&&specs[types[a.type]]
  const hull=Math.min(a.frame.condition/100,fight?a.battle.armor/fight.armor:1),danger=hull<.45||!!a.fault
  const [felt,skin]=world.userData.felt?.(index)??[99,99],u=glass.material.uniforms
  u.hurt.value=1-hull;u.time.value=time%600
  // Shields flare blue across the glass, and a hit on the plating glows orange.
  const bare=skin<=felt+.01,jolt=Math.exp(-felt*8)
  u.flare.value.setRGB(bare?1:.12,bare?.42:.35,bare?.12:1).multiplyScalar(felt<1?jolt*(bare?.5:.38):0)
  rattle=felt<1?Math.exp(-felt*5)*(bare?1:.45):0
  spit(time,skin)
  alarm.intensity=danger&&time%1<.5?.006:0
  const step=Math.floor(time*20)+index*1e6
  if(step===tick)return
  tick=step
  for(const [{map,c},nav] of ship.single?[[right,true]]:[[left,false],[right,true]]){
   c.save();c.setTransform(2.4,0,0,2.4,0,0)
   fighterDisplay(c,a,craft[index^1],s,model,nav,!!ship.single,msg,time,hull*100)
   c.restore();c.setTransform(1,0,0,1,0,0);jam(c,skin,hull);map.needsUpdate=true
  }
  instruments(panel.c,regions,s,craft,a,model,time,danger)
  jam(panel.c,skin,hull);panel.map.needsUpdate=true
 }
 return {scene,lens,aim,update,reset,axis,window:ship.window}
}

// Fine scratches in red, finger marks and dust in green.
let scratches
function smears(){
 const el=document.createElement('canvas');el.width=el.height=1024
 const c=el.getContext('2d')
 let n=991
 const r=()=>((n=n*16807%2147483647)/2147483647)
 c.fillStyle='#000';c.fillRect(0,0,1024,1024);c.globalCompositeOperation='lighter'
 for(let i=0;i<900;i++){
  const x=r()*1024,y=r()*1024,l=8+r()**4*260,a=r()*Math.PI,b=(r()-.5)*l*.3
  c.strokeStyle='rgba(255,60,0,'+(.05+r()*.3)+')';c.lineWidth=.3+r()*.3
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+Math.cos(a)*l/2+b,y+Math.sin(a)*l/2-b,x+Math.cos(a)*l,y+Math.sin(a)*l);c.stroke()
 }
 for(let i=0;i<70;i++){
  const x=r()*1024,y=r()*1024,q=30+r()*130,g=c.createRadialGradient(x,y,0,x,y,q)
  g.addColorStop(0,'rgba(40,110,0,.14)');g.addColorStop(1,'rgba(0,0,0,0)')
  c.fillStyle=g;c.fillRect(x-q,y-q,q*2,q*2)
 }
 for(let i=0;i<1700;i++){c.fillStyle='rgba(255,190,0,'+r()*.4+')';c.fillRect(r()*1024,r()*1024,1+r(),1+r())}
 const map=new T.CanvasTexture(el);map.wrapS=map.wrapT=T.MirroredRepeatWrapping;map.anisotropy=8
 return map
}

// A hit tears the picture on the screens, and a wrecked fighter's never settle.
function jam(c,skin,hull){
 const power=Math.max(skin<.7?1-skin/.7:0,hull<.3&&Math.random()<.14?.45:0),{width:w,height:h}=c.canvas
 if(power<.05)return
 for(let i=0;i<10*power;i++){
  const y=Math.random()*h*.94|0,t=6+Math.random()*h*.09|0
  c.drawImage(c.canvas,0,y,w,t,(Math.random()-.5)*w*.22*power,y,w,t)
 }
 for(let i=0;i<7*power;i++){
  c.fillStyle='rgba('+(Math.random()<.5?'150,255,190':'20,40,30')+','+(.1+Math.random()*.35)+')'
  c.fillRect(0,Math.random()*h,w,1+Math.random()*7)
 }
}

// Cracks in the canopy: one star of splinters in each colour channel.
let cracks
function shatter(){
 const el=document.createElement('canvas');el.width=2048;el.height=1280
 const c=el.getContext('2d');c.scale(2,2)
 let n=4177
 const r=()=>((n=n*16807%2147483647)/2147483647)
 c.fillStyle='#000';c.fillRect(0,0,1024,640);c.globalCompositeOperation='lighter';c.lineCap='round'
 ;[[300,210,210,'255,0,0'],[745,300,260,'0,255,0'],[500,120,330,'0,0,255']].forEach(([x,y,size,ink])=>{
  const arms=Array.from({length:13},(_,i)=>{
   const a=(i+r()*.8)*2*Math.PI/13,far=size*(.25+r()*.9),p=[[x,y]]
   for(let d=6;d<far;d+=14+r()*26)p.push([x+Math.cos(a+(r()-.5)*.22)*d,y+Math.sin(a+(r()-.5)*.22)*d])
   return p
  })
  const draw=(p,w,f)=>{
   for(let i=1;i<p.length;i++){
    c.strokeStyle='rgba('+ink+','+f*(1-i/p.length*.75)+')';c.lineWidth=w*(1-i/p.length*.7)
    c.beginPath();c.moveTo(...p[i-1]);c.lineTo(...p[i]);c.stroke()
   }
  }
  for(const p of arms){draw(p,1.1,.95);draw(p.map(([u,v])=>[u+1.6,v+1.2]),2.6,.14)}
  // Rings between neighbouring arms.
  arms.forEach((p,i)=>{
   const o=arms[(i+1)%arms.length]
   for(const k of [1,2,4])if(p[k]&&o[k]&&r()<.8)draw([p[k],o[k]],1,.6-.1*k)
  })
  const g=c.createRadialGradient(x,y,0,x,y,15);g.addColorStop(0,'rgba('+ink+',.9)');g.addColorStop(1,'rgba('+ink+',0)')
  c.fillStyle=g;c.fillRect(x-15,y-15,30,30)
 })
 const map=new T.CanvasTexture(el);map.anisotropy=8
 return map
}

// The small instruments share one canvas, see `regions`.
function instruments(c,regions,s,craft,a,model,time,danger){
 const font=size=>'600 '+size+'px Consolas, monospace'
 const text=(x,y,value,size,color,align='left')=>{
  c.font=font(size);c.textAlign=align;c.fillStyle=color;c.shadowColor=color;c.shadowBlur=size*.22
  c.fillText(value,x,y);c.shadowBlur=0
 }
 const into=(key,bg,draw)=>{
  if(!regions[key])return
  const [x,y,w,h]=regions[key]
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x,y)
  c.fillStyle=bg;c.fillRect(0,0,w,h);draw(w,h)
  c.fillStyle='#0000001c';for(let j=0;j<h;j+=4)c.fillRect(0,j,w,1.4)
  c.restore()
 }
 const bar=(x,y,w,h,f,n,ink)=>{
  for(let i=0;i<n;i++){c.fillStyle=f!=null&&i/n<f?ink(i/n):'#12301f';c.fillRect(x+i*w/n,y,w/n-3,h)}
 }
 const scale=f=>f<.18?'#ff5a3c':f<.36?'#ffc24d':'#5cf08c'
 const fight=a.battle&&specs[types[a.type]]
 const gunPower=a.mode==='patrol'||a.mode==='launch'?fight?bank(a.battle,s.sectorTick)/100:1:null
 const fuel=(a.fuel??100)/100,hull=Math.min(a.frame.condition/100,fight?a.battle.armor/fight.armor:1),shield=gunPower==null?null:fight?a.battle.shield/fight.shield:1
 into('overhead','#04150c',(w,h)=>{
  text(26,50,'FUEL LVL',34,'#7dffab');text(w-26,50,Math.round(fuel*100)+'%',34,'#d9ffe6','right')
  bar(26,66,w-52,34,fuel,30,scale)
  text(26,150,'WEAPON',34,'#7dffab');text(w-26,150,gunPower==null?'SAFE':Math.round(gunPower*100)+'%',34,gunPower==null?'#ffc768':'#d9ffe6','right')
  bar(26,166,w-52,34,gunPower,30,()=>'#5cf08c')
 })
 const limit=kps(a.mode==='bay'?0:a.patrolSpeed),actual=kps(Math.hypot(a.vx-s.vx,a.vy,a.vz-s.vz))
 for(const [key,n] of [['set',limit],['kps',actual]])into(key,'#04100a',(w,h)=>{
  const value=String(Math.round(n||0)).padStart(3,'0')
  if(w<300)return text(w/2,64,value,70,green,'center')
  text(22,61,key.toUpperCase(),54,'#3f9c66');text(w-24,64,value,70,green,'right')
 })
 into('radar','#02110f',(w,h)=>scope(c,w/2,h/2,w*.478,a,[s,...craft,...screenGroup(s),...traffic(s).filter(a=>!a.gone),...raiders(s)],1200))
 into('shields','#03130d',(w,h)=>{
  const arc=f=>f>.86?red:f>.68?gold:'#4fe07f'
  bar(14,26,w-28,40,shield,26,arc);bar(14,h-62,w-28,40,shield,26,arc)
  c.strokeStyle='#14452f';c.lineWidth=2
  // Armour facings around the airframe.
  const ink=scale(hull)
  for(const [x,y,u,v] of [[150,134,216,15],[150,346,216,15],[92,160,15,174],[409,160,15,174]]){
   c.strokeRect(x-3,y-3,u+6,v+6);c.fillStyle=ink;c.globalAlpha=.35+.65*hull;c.fillRect(x,y,u,v);c.globalAlpha=1
  }
  profile(c,a,model,w/2,247,172)
 })
 const warn=(key,label,on,color)=>into(key,on?color[0]:'#1c0806',(w,h)=>{
  if(on){const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.6);g.addColorStop(0,color[1]);g.addColorStop(1,color[0]);c.fillStyle=g;c.fillRect(0,0,w,h)}
  c.font='700 56px "Bahnschrift","Arial Narrow",Arial';c.textAlign='center';c.fillStyle=on?'#160806':'#6b261b';c.fillText(label,w/2,h/2+20)
 })
 warn('eject','EJECT',danger&&time%1<.5,['#c81f0c','#ff6a3a'])
 warn('lock','LOCK',!!(s.stick?.i===a.i&&s.stick.ready&&s.stick.weapon&&s.stick.weapon!=='DF'),['#c81f0c','#ff6a3a'])
 warn('auto','AUTO',a.mode==='patrol'&&!a.fault,['#2fae3f','#a9ff86'])
 const code=(key,rows)=>into(key,'#04100a',(w,h)=>rows.forEach((n,j)=>{
  text(w/2,62+j*78,String(Math.abs(Math.round(n))%100).padStart(2,'0'),66,green,'center')
 }))
 code('digits',[s.target==null?0:s.target+1,a.h/10,time%60]);code('codes',[a.stand+1,a.bank??0,a.pitch??0])
 into('notes','#03150c',(w,h)=>{
  ;[['HDG',String(Math.round(a.h+360)%360).padStart(3,'0')],['ALT',Math.round(a.y)],['ENG',a.fault?'FAULT':'NORMAL'],['AFR',Math.round(hull*100)+'%']].forEach(([k,v],j)=>{
   text(16,44+j*48,k,34,'#4aa56f');text(w-16,44+j*48,String(v),34,'#9dffbf','right')
  })
 })
 // Gauges of the bubble-canopy fighters, in the colours of their old displays.
 const azure='#4f8dff',amber='#ffb03a',off='#16261f',pct=f=>f==null?'---':String(Math.round(f*100)).padStart(3,'0')
 const ladder=(x,y,w,h,f,n,ink)=>{
  for(let i=0;i<n;i++){c.fillStyle=f!=null&&i/n<f?ink(i/n):off;c.fillRect(x,y+h-(i+1)*h/n,w,h/n-3)}
 }
 const glowing=(ink,draw)=>{c.save();c.shadowColor=ink;c.shadowBlur=9;c.fillStyle=c.strokeStyle=ink;draw();c.restore()}
 into('shell','#030a12',()=>{
  // Shield caps fore and aft of four armour quadrants.
  for(const d of [-1,1]){
   c.save();c.beginPath();c.ellipse(148,193+d*118,104,54,0,d<0?Math.PI:0,d<0?2*Math.PI:Math.PI);c.closePath()
   c.fillStyle='#101f3d';c.fill();c.clip()
   if(shield!=null)glowing(azure,()=>c.fillRect(44,d<0?75+54-54*shield:311-54,208,d<0?54*shield+2:54+54*shield))
   c.restore()
  }
  const ink=scale(hull)==='#5cf08c'?amber:scale(hull)
  for(let k=0;k<4;k++){
   const m=k*Math.PI/2
   c.beginPath();c.moveTo(148+9*Math.cos(m),193+9*Math.sin(m));c.ellipse(148,193,100,88,0,m-.72,m+.72);c.closePath()
   c.fillStyle='#33200c';c.fill()
   c.globalAlpha=.3+.7*hull;glowing(ink,()=>c.fill());c.globalAlpha=1
  }
  ;[['SHD',pct(shield),'#86b2ff'],['ARM',pct(hull),amber]].forEach(([k,v,color],j)=>{
   text(290,110+j*136,k,40,'#4aa56f');text(290,164+j*136,v,58,color)
  })
 })
 into('tank','#03110a',(w)=>{
  text(w/2,54,'FUEL',48,green,'center')
  c.strokeStyle='#39c46c';c.lineWidth=5;c.strokeRect(26,76,w-52,206)
  for(let i=0;i<9;i++)for(const x of [30,w-42]){c.fillStyle='#39c46c';c.fillRect(x,92+i*21,12,4)}
  const g=c.createLinearGradient(0,94,0,266)
  for(const [k,ink] of [[0,'#46e070'],[.4,'#e9ea4c'],[.7,'#ff9a2e'],[1,'#f0301c']])g.addColorStop(k,ink)
  c.save();c.beginPath();c.roundRect(56,94,w-112,172,60);c.clip()
  c.fillStyle=off;c.fillRect(0,94,w,172);c.fillStyle=g;c.fillRect(0,94+172*(1-fuel),w,172*fuel)
  c.fillStyle='#03110a';for(const x of [.36,.64])c.fillRect(w*x-6,90,12,180)
  for(let y=110;y<266;y+=16)c.fillRect(0,y,w,2.5)
  c.restore()
  text(26,350,'RES',42,'#4aa56f');text(w-26,354,pct(fuel)+'%',60,scale(fuel),'right')
 })
 into('armour','#03100a',(w,h)=>{
  bar(26,20,300,40,shield,20,()=>azure);bar(26,h-60,300,40,shield,20,()=>azure)
  const ink=scale(hull)
  bar(112,104,130,32,hull,9,()=>ink);bar(112,250,130,32,hull,9,()=>ink)
  ladder(68,104,30,178,hull,11,()=>ink);ladder(256,104,30,178,hull,11,()=>ink)
  glowing('#5cf08c',()=>{c.beginPath();c.moveTo(177,154);c.lineTo(225,230);c.lineTo(129,230);c.closePath();c.fill()})
  ;[['SHD',pct(shield),'#86b2ff',48],['ARM',pct(hull),ink,h/2-14],['ENG',a.fault?'FLT':'NML',a.fault?'#ff5a3c':green,h-84]].forEach(([k,v,color,y])=>{
   text(336,y,k,32,'#4aa56f');text(336,y+42,v,44,color)
  })
 })
 into('reserves','#03100a',(w,h)=>{
  text(w/2,50,'FUEL',46,green,'center')
  ladder(34,64,38,h-90,fuel,18,scale);ladder(w-72,64,38,h-90,fuel,18,scale)
  for(const x of [20,w-24])for(const [k,e,ink] of [[0,.55,'#46e070'],[.55,.78,'#e9ea4c'],[.78,1,'#f0301c']]){c.fillStyle=ink;c.fillRect(x,64+(h-90)*k,4,(h-90)*(e-k)-2)}
  c.strokeStyle='#2c9a55';c.lineWidth=4;c.strokeRect(96,72,w-192,124);c.strokeRect(96,212,w-192,h-240)
  text(110,122,'MAIN',36,'#4aa56f');text(w-110,174,pct(fuel)+'%',50,scale(fuel),'right')
  text(110,258,'GUN',36,'#4aa56f');text(w-110,258,pct(gunPower),36,green,'right')
  text(110,304,'HULL',36,'#4aa56f');text(w-110,304,pct(hull),36,scale(hull),'right')
  text(110,346,'STA',36,'#4aa56f');text(w-110,346,String(a.stand+1),36,green,'right')
 })
 into('roster','#0a0f10',(w)=>{
  const row=(y,k,f,ink,tint)=>{
   c.fillStyle=tint;c.fillRect(16,y-34,168,46);text(26,y,k,38,ink);bar(204,y-32,w-222,42,f,16,()=>ink)
  }
  text(w/2,40,'SHIELDS',38,'#b9c4c8','center');row(92,'FORE',shield,'#86b2ff','#10234a');row(148,'AFT',shield,'#86b2ff','#10234a')
  text(w/2,206,'ARMOR',38,'#b9c4c8','center')
  ;['FORE','AFT','PORT','STBD'].forEach((k,j)=>row(258+j*56,k,hull,scale(hull),'#0c3319'))
 })
 for(const [key,f] of [['fuel',fuel],['power',gunPower]])into(key,'#120805',(w,h)=>{
  text(w/2,42,key==='fuel'?'FUEL':'GUNS',42,'#e0b070','center')
  ladder(24,58,w-48,h-76,f,12,k=>key==='power'?'#ff7a2a':k<.18?'#ff3a20':k<.36?'#ff8a2a':'#ffb84a')
 })
 into('dials','#0c0606',(w)=>{
  const dial=(x,y,r,f,label)=>{
   c.lineWidth=r*.07;c.strokeStyle='#7c1d12';c.beginPath();c.arc(x,y,r,0,7);c.fillStyle='#2a0906';c.fill();c.stroke()
   for(let k=0;k<=10;k++){const t=2.3+k*.47;c.strokeStyle='#e2492c';c.beginPath();c.moveTo(x+Math.cos(t)*r*.78,y+Math.sin(t)*r*.78);c.lineTo(x+Math.cos(t)*r*.92,y+Math.sin(t)*r*.92);c.stroke()}
   const t=2.3+4.7*T.MathUtils.clamp(f,0,1)
   glowing('#ffb08a',()=>{c.lineWidth=r*.09;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(t)*r*.74,y+Math.sin(t)*r*.74);c.stroke()})
   if(label)text(x,y+r*.62,label,r*.3,'#ff8a62','center')
  }
  const speed=Math.hypot(a.vx,a.vy,a.vz)/Math.max(1,a.patrolSpeed||1)
  dial(112,108,92,speed*.7,'VEL');dial(w-112,108,92,(a.y+40)/400,'ALT')
  ;[fuel,hull,.5+(a.bank??0)/180,.5+(a.pitch??0)/90,gunPower??0,shield??0,.6,a.fault?.95:.4].forEach((f,k)=>dial(62+(k%4)*(w-124)/3,256+Math.floor(k/4)*86,38,f))
 })
 into('gunsWide','#0d0605',(w,h)=>bar(10,12,w-20,h-24,gunPower,30,f=>f>.8?red:f>.5?gold:'#4fe07f'))
 into('gunsTall','#0a0605',(w,h)=>ladder(8,6,w-16,h-10,gunPower,26,f=>f<.2?red:f<.5?gold:'#4fe07f'))
 into('ejectTall',danger&&time%1<.5?'#d8280f':'#1c0806',(w,h)=>{
  c.font='700 50px "Bahnschrift","Arial Narrow",Arial';c.textAlign='center';c.fillStyle=danger&&time%1<.5?'#160806':'#7a2b1e'
  ;[...'EJECT'].forEach((t,j)=>c.fillText(t,w/2,52+j*57))
 })
}
