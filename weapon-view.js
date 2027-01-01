import sheetURL from './art/combat-fire.png'
import {TextureLoader,DataTexture,NearestFilter,SRGBColorSpace,Sprite,SpriteMaterial,Vector3,
 Group,Mesh,MeshStandardMaterial,LatheGeometry,BoxGeometry,Vector2,
 ConeGeometry,MeshBasicMaterial,AdditiveBlending} from 'three'

// Original palette-stepped sprites. Neutral metal catches a small specular
// highlight, energy rounds have a bright core and a saturated outer edge.
const colors={
 laser:[0x72000b,0xe30000,0xff3d16,0xff9337,0xffedb5],
 mass:[0x29294b,0x535377,0x8888a1,0xcacada,0xffffff],
 neutron:[0x862300,0xdf4300,0xff834b,0xffbd73,0xfff6bd],
 particle:[0x00077f,0x192bdf,0x575beb,0x919aff,0xf3f3ff],
 flak:[0x650037,0xb30051,0xff3764,0xff9f65,0xfffed3],
 torpedo:[0x372b34,0x78605a,0xff752b,0xffcd38,0xffffff]
}
function texture(n,pixel){
 const data=new Uint8Array(4*n*n)
 for(let i=0;i<n*n;i++){
  const color=pixel((2*(i%n)+1)/n-1,(2*Math.floor(i/n)+1)/n-1)
  if(color!=null)data.set([color>>16,color>>8&255,color&255,255],i*4)
 }
 const map=new DataTexture(data,n,n)
 map.colorSpace=SRGBColorSpace
 map.minFilter=map.magFilter=NearestFilter
 map.needsUpdate=true
 return map
}
function sphere(gun){
 const ramp=colors[gun]
 return texture(24,(x,y)=>{
  const d=x*x+y*y
  if(d>=1)return
  const metal=gun==='mass'
  const bright=metal?.68*Math.sqrt(1-d)+.35*(y-x):1-Math.sqrt(d)*.92
  return (x+.27)**2+(y-.34)**2<.025?0xffffff:ramp[Math.min(4,Math.max(0,Math.floor(bright*5)))]
 })
}

// Seventeen cels of expanding, breaking fire with dark smoke and sparks.
// Stable seeds keep the lobes and fragments coherent across frames.
function explosion(frame){
 const t=frame/16
 let seed=127
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const lobes=Array.from({length:21},(_,i)=>{
  const angle=i*2.4,r=Math.sqrt(t)*random()*.64
  return [r*Math.cos(angle),r*Math.sin(angle),(.15+.23*random())*(.4+Math.sin(Math.PI*t)),random()]
 })
 const debris=Array.from({length:54},()=>{
  const a=random()*6.28,r=(.36+.63*random())*Math.sqrt(t)
  return [Math.cos(a)*r,Math.sin(a)*r,random()]
 })
 const fire=[0x30222b,0x60262c,0x9b1608,0xe30000,0xff5f00,0xff8b00,0xffd600,0xffff8f,0xffffdb,0xffffff]
 return texture(96,(x,y)=>{
  let heat=-1
  for(const [u,v,r,k] of lobes){
   const f=((x-u)**2+(y-v)**2)/(r*r)
   if(f<1)heat=Math.max(heat,1.35-f*.72-t*(1.15+k*.55))
  }
  heat+=(random()-.5)*.24
  if(heat>0)return fire[Math.min(9,Math.floor(heat*10))]
  for(const [u,v,k] of debris)if(Math.abs(x-u)+Math.abs(y-v)<.029&&t<.62+.38*k)return fire[t<.5?8:3]
 })
}

// A heavy anti-ship torpedo, nose along +Z: pale casing, red warhead,
// dark guidance band, four tail fins and a nozzle. About five metres long.
const casing=[[0,2.6],[.13,2.52],[.27,2.25],[.36,1.8],[.38,1.35]]
function torpedoModel(){
 const g=new Group(),part=(geometry,color,extra)=>{
  const m=new Mesh(geometry,new MeshStandardMaterial({color,metalness:.35,roughness:.5,...extra}))
  g.add(m)
  return m
 }
 const lathe=(points,color,extra)=>part(new LatheGeometry(points.map(([r,z])=>new Vector2(r,z)).reverse(),20),color,extra).rotation.x=Math.PI/2
 lathe(casing,0xa3221a)
 lathe([[.38,1.35],[.395,1.33],[.395,1.12],[.38,1.1]],0x24262c)
 lathe([[.38,1.1],[.38,-1.55]],0xb9bdc4)
 lathe([[.395,-.35],[.4,-.37],[.4,-.63],[.395,-.65]],0xd9a520)
 lathe([[.38,-1.55],[.31,-2.05],[.34,-2.3],[.27,-2.3]],0x3a3d45)
 lathe([[.29,-2.22],[0,-2.12]],0xffb050,{emissive:0xff8a30,emissiveIntensity:3,side:2})
 for(let i=0;i<4;i++){
  const fin=part(new BoxGeometry(.05,.62,.85),0x7d2620)
  const a=Math.PI/4+i*Math.PI/2
  fin.position.set(-Math.sin(a)*.62,Math.cos(a)*.62,-1.6)
  fin.rotation.z=a
 }
 // Nested cones of burning gas, hottest in the middle.
 g.plume=new Group()
 g.plume.position.z=-2.25
 for(const [r,length,color,opacity] of [[.31,6.5,0xff4a12,.3],[.23,4.2,0xff8a30,.5],[.13,2.4,0xfff0c0,.9]]){
  const m=new Mesh(new ConeGeometry(r,length,18,1,true),new MeshBasicMaterial({color,opacity,transparent:true,blending:AdditiveBlending,depthWrite:false,side:2}))
  m.rotation.x=-Math.PI/2
  m.position.z=-length/2
  g.plume.add(m)
 }
 g.add(g.plume)
 g.visible=false
 return g
}

// A flak puff after the flash: ragged grey smoke that thins into specks.
function smoke(frame){
 const t=frame/9
 let seed=331
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const lobes=Array.from({length:13},(_,i)=>{
  const a=i*2.4,r=(.18+.42*t)*Math.sqrt(random())
  return [r*Math.cos(a),r*Math.sin(a),.2+.22*random()]
 })
 const grey=[0x221f26,0x35313a,0x4b4650,0x676069,0x877d80]
 return texture(64,(x,y)=>{
  let d=0
  for(const [u,v,r] of lobes)d=Math.max(d,1-((x-u)**2+(y-v)**2)/(r*r))
  const n=random()
  if(d>0&&n<d*1.8+.35-1.35*t)return grey[Math.min(4,Math.floor((d*.75+(y-x)*.12+.25*n)*5*(1-.45*t)))]
 })
}

export function weapons(scene){
 const torpedoes=[]
 const warhead=n=>{
  if(!torpedoes[n])scene.add(torpedoes[n]=torpedoModel())
  return torpedoes[n]
 }
 warhead(0)
 const maps=Object.fromEntries(Object.keys(colors).map(k=>[k,sphere(k)]))
 const fire=Array.from({length:17},(_,i)=>explosion(i))
 const puffs=Array.from({length:10},(_,i)=>smoke(i))
 // The supplied sheet packs each cel at the top left of a 144 x 100
 // cell. Anchor the expanding fire at the impact point, then let it drift.
 const sheet=new TextureLoader().load(sheetURL)
 sheet.colorSpace=SRGBColorSpace
 sheet.minFilter=sheet.magFilter=NearestFilter
 sheet.generateMipmaps=false
 const blasts=Array.from({length:17},(_,i)=>{
  const map=sheet.clone()
  map.repeat.set(144/576,100/576)
  map.offset.set(i%4*144/576,1-(1+Math.floor(i/4))*100/576)
  map.userData.anchor=[ [22,31,37,48,54,58,60,67][i]??70, [21,26,29,34,37,41][i]??43 ]
  return map
 })
 const trails=new WeakMap()
 const pool=[],start=new Vector3(),end=new Vector3(),fragment=new Vector3()
 function breakup(e,t){
  const radius=e.blast
  const fighter=radius<70
  if(fighter){
   draw(blasts[Math.min(16,Math.floor(t*17))],end,radius*1.42)
  }
  // Secondary detonations travel down the hull as the core fragments.
  if(!fighter)for(let i=0;i<5;i++){
   const phase=(t-i*.075)*1.48
   if(phase<0||phase>=1)continue
   const h=e.h*Math.PI/180,offset=radius*[0,.29,-.25,.12,-.07][i]
   fragment.copy(end)
   fragment.x+=Math.sin(h)*offset
   fragment.z-=Math.cos(h)*offset
   fragment.y+=radius*(i%2?.13:-.09)*phase
   draw(blasts[Math.floor(phase*17)],fragment,radius*(i?1.12:1.75))
  }
  // Smaller fragments cool at different rates as they leave the fireball.
  for(let i=0;i<(fighter?15:27);i++){
   const az=i*2.4,y=Math.sin(i*1.65)*.85
   const drift=radius*(.07+t*((fighter?1.15:.56)+.42*Math.cos(i*13.4)))
   fragment.set(Math.cos(az),y,Math.sin(az)).normalize().multiplyScalar(drift).add(end)
   const size=radius*(.035+.035*Math.cos(i*11)**2)*(1-t*t)
   const cool=fighter?.45+.055*(i%7):.62
   draw(maps[i%3===0||t>cool?'mass':'neutron'],fragment,fighter?size*.42:size)
  }
 }
 let used=0
 function draw(map,p,size){
  if(!pool[used]){
   const sprite=new Sprite(new SpriteMaterial({depthWrite:false,toneMapped:false,alphaTest:.1,map}))
   scene.add(sprite);pool.push(sprite)
  }
  const m=pool[used++]
  m.visible=true
  m.material.map=map
  m.position.copy(p)
  const anchor=map.userData.anchor
  if(anchor){
   m.center.set(anchor[0]/144,1-anchor[1]/100)
   m.scale.set(size,size*100/144,1)
  }else{
   m.center.set(.5,.5)
   m.scale.setScalar(size)
  }
 }
 return (effects,camera)=>{
  used=0
  let live=0
  for(const e of effects){
   end.fromArray(e.to)
   if(e.missile){
    // A slim missile on a bright motor, with smoke hanging along its path.
    let trail=trails.get(e)
    if(!trail)trails.set(e,trail=[])
    const flown=e.duration-e.life
    if(flown%3===0&&trail.at(-1)?.[3]!==flown)trail.push([...e.to,flown])
    if(trail.length>26)trail.shift()
    for(const [x,y,z,born] of trail){
     const u=(flown-born)/80
     draw(puffs[Math.min(9,Math.floor(u*10))],start.set(x,y,z),1+3.2*Math.sqrt(u))
    }
    const g=warhead(live++),d=camera?camera.position.distanceTo(end):100
    g.visible=true;g.scale.setScalar(.5)
    g.position.copy(end);g.lookAt(fragment.fromArray(e.v).add(end))
    g.plume.scale.set(1.3,1.3,1.2+.3*Math.sin(e.life*4.7))
    draw(maps[e.enemy?'flak':'torpedo'],start.copy(end).addScaledVector(fragment.fromArray(e.v).normalize(),-1.4),Math.max(.7,Math.min(4,d*.0075)))
    continue
   }
   if(e.chaff){
    // A cloud of foil that spreads, tumbles and glints.
    const u=1-e.life/e.duration
    for(let i=0;i<22;i++){
     const az=i*2.4+u,y=Math.sin(i*1.9),r=(2+13*Math.sqrt(u))*(.4+.6*Math.cos(i*7.1)**2)
     if(Math.sin(e.life*.9+i*3.1)<-.2)continue
     start.set(Math.cos(az)*Math.cos(y)*r,Math.sin(y)*r,Math.sin(az)*Math.cos(y)*r).add(end)
     if(e.drift)start.addScaledVector(fragment.fromArray(e.drift),(e.duration-e.life)/60)
     draw(maps[i%3?'mass':'neutron'],start,.42*(1-u*u))
    }
    continue
   }
   // A wreck keeps some of the way that the ship had on.
   if(e.drift)end.addScaledVector(fragment.fromArray(e.drift),(e.duration-e.life)/60)
   if(e.ember){
    // Burning gas and scraps left behind by a dying ship.
    const t=1-e.life/e.duration
    // It flares, then burns out: the ship itself stays in view.
    draw(blasts[Math.min(16,5+Math.floor(t*12))],end,e.ember*(.8+.9*t-1.2*t*t*t))
    continue
   }
   if(e.airburst){
   // A sharp flash, then a puff of smoke that spreads and hangs.
   const n=e.duration-e.life,u=n/e.duration
   // Smoke right on the lens would only hide the picture.
   if(camera&&camera.position.distanceTo(end)<e.airburst*1.3)continue
   draw(puffs[Math.min(9,Math.floor(u*10))],end,e.airburst*(.7+.6*Math.sqrt(u)))
   if(n<17)draw(fire[Math.min(16,n)],end,e.airburst*(.65+.55*n/17))
   continue
  }
  if(e.impact||e.stoppedBlast){
    const t=1-e.life/(e.duration??48)
    draw(blasts[Math.min(16,Math.floor(t*17))],end,e.impact?86:39)
    continue
   }
   if(e.blast&&e.duration){
    breakup(e,1-e.life/e.duration)
    continue
   }
   if(e.blast||e.spark){
    const age=1-e.life/(e.duration??(e.spark?8:42))
    draw(fire[Math.min(16,Math.floor(age*17))],end,e.spark?e.size??4:e.blast*2)
    continue
   }
   const t=1-e.life/(e.duration??12)
   if(e.torpedo){
    start.fromArray(e.from).lerp(end,t)
    const g=warhead(live++),d=camera?camera.position.distanceTo(start):100
    g.visible=true;g.scale.setScalar(1)
    g.position.copy(start)
    g.lookAt(end)
    // Exhaust flickers over the nozzle and trails off behind. From a
    // distance the glow is all there is to see, so keep it a few pixels wide.
    fragment.copy(end).sub(start).normalize()
    const burn=1+.14*Math.sin(e.life*2.3),glow=Math.max(.8,Math.min(4,d*.0075))*burn
    if(d>30)draw(maps.torpedo,start.addScaledVector(fragment,-2.45),glow)
    g.plume.scale.set(burn,burn,.85+.3*burn+.1*Math.sin(e.life*5.1))
    continue
   }
   if(e.turret&&t<.2)draw(fire[Math.floor(t*36)],start.fromArray(e.from),1.3)
   if(e.defense&&t<.22)draw(fire[Math.floor(t*36)],start.fromArray(e.from),7)
   for(const [gun,x] of e.mounts??[['laser',0]]){
    // Out along the wing, which may be banked.
    const h=(e.h??0)*Math.PI/180,b=(e.bank??0)*Math.PI/180
    start.fromArray(e.from)
    start.x+=Math.cos(h)*Math.cos(b)*x;start.z+=Math.sin(h)*Math.cos(b)*x;start.y+=Math.sin(b)*x
    if(!e.stray&&!e.defense&&e.duration-e.life<3)draw(fire[1+e.duration-e.life],start,gun==='flak'?5:.9)
    start.lerp(end,t)
    const d=camera?camera.position.distanceTo(start):100
    const diameter=gun==='mass'?.57:gun==='neutron'?.8:.63
    const size=Math.min(d*.038,Math.max(diameter,Math.min(4,d*.0075)))
    draw(maps[gun],start,size)
    // A bolt is a streak, so its line of flight shows where it came from.
    if(gun==='flak')continue
    fragment.fromArray(e.to).sub(end.fromArray(e.from))
    const flown=e.stray?99:fragment.length()*t
    fragment.normalize()
    for(let k=1;k<5&&k*size*.6<flown;k++)
     draw(maps[gun],start.addScaledVector(fragment,-size*.6),size*(1-.17*k))
    end.fromArray(e.to)
   }
  }
  for(let i=used;i<pool.length;i++)pool[i].visible=false
  for(let i=live;i<torpedoes.length;i++)torpedoes[i].visible=false
 }
}
