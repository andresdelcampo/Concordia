import {character,profile,watch} from './heads.js'
import {flightHelmet} from './flight-helmet.js'
import {pilots} from './campaign.js'
import {speaking as speechPose} from './comm-video.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {group,box,batch,tube} from './models.js'

import {textile} from './crew-materials.js'
const cloth=textile(0x214784)
const braid=0xc89b50,graphite=0x121921,pad=0x202935
const materials=new Map()
function part(g,geo,color,x=0,y=0,z=0){
 if(!materials.has(color))materials.set(color,color.isMaterial?color:new T.MeshStandardMaterial({color,roughness:.68}))
 const m=new T.Mesh(geo,materials.get(color))
 m.position.set(x,y,z);g.add(m);return m
}
export function rounded(g,c,x,y,z,w,h,d,r){
 return part(g,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z)
}
function oval(g,c,x,y,z,w,h,d){
 const m=part(g,new T.SphereGeometry(1,18,12),c,x,y,z)
 m.scale.set(w,h,d);return m
}
function cord(g,c,r,points){
 const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
 part(g,new T.TubeGeometry(path,16,r,6,false),c)
}
// Horizontal anatomical contours, each with its own depth, centre and taper.
function shape(g,c,rows,wrinkle=0,contour=null){
 const n=48,v=[],idx=[]
 if(wrinkle){
  const sections=rows
  rows=sections.flatMap(([y,w,h],j)=>{
   if(!j)return [[y,w,h]]
   const [py,pw,ph]=sections[j-1],steps=Math.ceil((y-py)/.009)
   return Array.from({length:steps},(_,k)=>{
    const t=(k+1)/steps
    return [py+(y-py)*t,pw+(w-pw)*t,ph+(h-ph)*t]
   })
  })
 }
 rows.forEach(([y,w,h,z=0],j)=>{
  for(let k=0;k<n;k++){
   const a=k*Math.PI*2/n
   const tension=Math.sin(a*3+9*y)*Math.cos(17*y+a)
   const folds=Math.sin(116*y+4*Math.sin(a*2))*(.44+.27*Math.cos(3*a+9*y))+Math.cos(7*a-15*y)*.32
   const drape=wrinkle*(tension+folds)
   if(contour)v.push(...contour(a,j/(rows.length-1)))
   else v.push(Math.cos(a)*w*(1+drape),y+wrinkle*.11*Math.sin(a*2),z+Math.sin(a)*h*(1+drape))
   if(j){
    const p=j*n+k,q=j*n+(k+1)%n
    idx.push(p-n,p,q,q,q-n,p-n)
   }
  }
 })
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
 geo.setIndex(idx);geo.computeVertexNormals()
 return part(g,geo,c)
}
export function portrait(head,name){
 const actor=character(head,name)
 if(name==='Angel'){
  for(const d of [-1,1])oval(head,0x24c8ff,d*.078,.04,-.026,.005,.009,.005)
 }
 // Slim circumaural headset, individual hinges, metal adjusters and boom.
 if(['Edmond','Angel','Iqbal'].includes(name)){
  const metal=name==='Iqbal'?graphite:0x7796bc
  for(const z of [-.018,.006])cord(head,metal,.004,[[-.099,.076,z],[-.092,.162,z],
   [-.049,.205,z],[.004,.217,z],[.055,.204,z],[.094,.162,z],[.099,.076,z]])
  for(const d of [-1,1]){
   oval(head,graphite,d*.088,.077,0,.021,.037,.032)
   rounded(head,pad,d*.105,.077,0,.02,.059,.046,.009)
   rounded(head,0x65727c,d*.112,.104,0,.009,.047,.011,.003)
   box(head,'#73f8ce',d*.116,.067,0,.003,.004,.014)
  }
  cord(head,metal,.003,[[-.102,.062,0],[-.101,.027,-.058],[-.071,.011,-.098],[-.026,.007,-.115]])
  oval(head,graphite,-.026,.007,-.115,.013,.007,.008)
 }
 batch(head)
 return actor
}
const gilt=new T.MeshStandardMaterial({color:0xf5bd54,roughness:.31,metalness:.36})
const silver=new T.MeshStandardMaterial({color:0xb6c5d3,roughness:.34,metalness:.38})
function collar(torso,name,y){
 const g=group(torso,0,y,0),admiral=name==='Tolwyn',tech=name==='Sparks'
 const flying=pilots.some(([,call])=>call===name),dress=name==='Edmond'||name==='Angel'
 // Knit one continuous surface from the neckline to the piping. Each
 // meridian stops at its own hem height, keeping every rib inside the V.
 const rib=flying?.012:dress?.016:0
 const point=(a,t,trim=false)=>{
  const front=Math.max(0,Math.cos(a))
  const hem=-.08-(admiral?.078*front**2:.056*front**4)
  const h=hem+(-.022-hem)*t
  const fold=rib?.0023*Math.sin((h+.022)*Math.PI*2/rib):0
  const depth=.069+(-h-.022)*.60+(trim?.002:fold)
  return [Math.sin(a)*(.074+(-h-.022)*.39+fold),h,-Math.cos(a)*depth]
 }
 shape(g,textile(dress||admiral?0xd4e7fc:flying?0xdb7c31:graphite),Array(57).fill([]),0,point)
 shape(g,textile(dress||admiral?0xe7f5ff:flying?0xcc7733:graphite),[[-.023,.074,.069],[-.021,.053,.054]])
 shape(g,0x141823,[[-.024,.053,.054],[-.026,.018,.018]])
 if(!rib)shape(g,tech?0xdbede9:gilt,[[-.03,.078,.075],[-.026,.078,.075]])
 for(const d of [-1,1]){
  const lapel=Array.from({length:13},(_,i)=>point(d*(12-i)*Math.PI/24,0,true))
  if(admiral){
   const edge=[[d*.08,-.035,.069],[d*.108,-.049,0],[d*.094,-.075,-.061],[d*.074,-.134,-.116]]
   cord(g,graphite,.019,edge)
   cord(g,gilt,.003,edge.map(([x,h,z])=>[x,h+.009,z-.015]))
   oval(g,graphite,d*.073,-.127,-.12,.025,.025,.012)
   oval(g,gilt,d*.073,-.127,-.131,.02,.02,.01)
   rounded(g,gilt,d*.023,-.067,-.098,.019,.027,.008,.003)
   box(g,graphite,d*.023,-.067,-.103,.009,.014,.002)
   box(g,silver,d*.011,-.067,-.105,.024,.004,.004)
  }else if(tech||flying){
   const piping=tech?[[d*.023,-.028,-.072],[d*.016,-.065,-.097],[0,-.126,-.134]]:lapel
   cord(g,0xeaf0e8,flying?.004:.0025,piping)
  }else{
   cord(g,0x10254a,.007,lapel)
   cord(g,0x4267a2,.002,lapel.map(([x,h,z])=>[x,h-.002,z-.006]))
  }
 }
 batch(g)
}

// Fitted shoulder webbing, shirt hardware and embroidered wings.
function insignia(parent,name){
 const flying=pilots.some(p=>p[1]===name),tech=name==='Sparks',admiral=name==='Tolwyn'
 for(const d of [-1,1]){
  const pad=group(parent,d*.151,-.087,0)
  pad.rotation.z=-d*.24
  rounded(pad,textile(flying?0x262b35:0x142743),0,0,0,.114,.021,.127,.007)
  for(const z of [-.061,.059])cord(pad,flying?0x777777:braid,.0015,[[-.051,.008,z],[0,.01,z],[.051,.008,z]])
  const count=admiral?4:name==='Angel'||name==='Shaw'?3:2
  for(let i=0;i<count;i++){
   const x=(.039-i*.016)*d
   box(pad,tech?0x91e5f5:flying?0x6a7280:gilt,x,.011,0,.01,.003,.119)
   box(pad,tech?0x91e5f5:flying?0x6a7280:gilt,x,.003,-.064,.01,.015,.003)
  }
  oval(pad,gilt,-.035*d,.013,-.033,.008,.005,.008)
  batch(pad)
  if(flying){
   const path=[[.145*d,-.067,.006],[.132*d,-.075,-.057],[.114*d,-.114,-.099],[.1*d,-.21,-.125]]
   cord(parent,textile(0x1d2534),.021,path)
   for(const offset of [-.011,.011])cord(parent,0x828684,.0013,path.map(([x,h,z])=>[x+offset,h+.007,z-.016]))
   const loop=group(parent,.114*d,-.112,-.119)
   loop.rotation.set(.34,-d*.29,-d*.21)
   for(const s of [-1,1]){
    rounded(loop,silver,.021*s,0,0,.005,.026,.008,.002)
    rounded(loop,silver,0,s*.012,0,.045,.005,.008,.002)
   }
   box(loop,graphite,0,0,0,.033,.014,.006);batch(loop)
  }else if(!admiral){
   const seam=[[d*.093,-.087,-.049],[d*.119,-.104,-.078],[d*.17,-.119,-.063],[d*.203,-.122,-.04]]
   cord(parent,0x0d2243,.004,seam)
   cord(parent,0x5274a6,.0015,seam.map(([x,h,z])=>[x,h-.004,z-.003]))
  }
 }
 if(!flying){
  const pin=group(parent,.09,-.129,-.104)
  pin.rotation.set(.32,-.4,0)
  for(const s of [-1,1])for(let k=0;k<3;k++){
   const w=.026-.005*k
   box(pin,gilt,s*(.006+w*.5),.004-k*.004,0,w,.003,.003).rotation.z=s*.31
  }
  oval(pin,gilt,0,0,-.002,.008,.008,.004)
  oval(pin,0x195288,0,0,-.006,.005,.005,.002)
  batch(pin)
  const bar=group(parent,admiral?-.138:-.093,-.133,admiral?-.089:-.103)
  bar.rotation.set(.32,.43,0)
  rounded(bar,graphite,0,0,0,.064,.017,.005,.002)
  for(let j=0;j<6;j++)box(bar,[0xb83931,braid,0x287a96,0xe6dbab,0x385bb3,0xce5430][j],.01*j-.025,0,-.003,.009,.01,.002)
  batch(bar)
 }
}

// One portrait studio shares its shadow map across the whole crew. The
// dimensions and bias are in metres, independent of the ship lighting.
export function studio(){
 const scene=new T.Scene()
 scene.background=new T.Color(0x152937)
 scene.add(new T.HemisphereLight(0xfff8f3,0xc0c7d4,1.04))
 const key=new T.DirectionalLight(0xfff4e9,1.87)
 key.position.set(.84,.72,-1.28)
 key.shadow.intensity=.48
 key.castShadow=true
 key.shadow.mapSize.set(1024,1024)
 Object.assign(key.shadow.camera,{left:-.32,right:.32,top:.32,bottom:-.32,near:.7,far:2.5})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.normalBias=.0007;key.shadow.bias=-.00015;key.shadow.radius=11
 scene.add(key)
 for(const [color,power,x,y,z] of [[0xbee0ff,1.53,-1,.64,1.42],[0xe2edff,.94,-1,.1,-1],[0xffddb6,1.1,.55,.72,1]]){
  const light=new T.DirectionalLight(color,power)
  light.position.set(x,y,z);scene.add(light)
 }
 return scene
}

// Head and shoulders for personnel files and the offline comm fallback.
export function bust(root,name){
 const flying=pilots.some(([,call])=>call===name)
 const clothColor=textile(flying?0x283e76:name==='Tolwyn'?0x9a2322:name==='Sparks'?0x193977:0x214784)
 const jacket=group(root,0,0,.026)
 shape(jacket,clothColor,[[-.31,.2,.13],[-.17,.213,.12],[-.125,.222,.103],[-.096,.18,.086],[-.078,.119,.078],[-.071,.078,.066]],.023)
 if(name==='Hobbes')shape(jacket,profile(name).skin,[[-.092,.069,.069],[-.05,.052,.054],[.027,.049,.054,-.008],[.05,.052,.054,-.008]])
 collar(jacket,name,0)
 for(const d of [-1,1]){
  oval(jacket,clothColor,.204*d,-.189,0,.072,.088,.087)
 }
 insignia(jacket,name)
 batch(jacket)
 const head=group(root)
 const actor=portrait(head,name)
 const helmet=flying?flightHelmet(head,name):null
 root.traverse(m=>{
  if(!m.isMesh)return
  m.castShadow=!m.material.transparent&&!m.parent.isMesh
  m.receiveShadow=!m.material.isMeshBasicMaterial
 })
 return (time,wearing,mouth)=>{
  if(helmet){helmet.visible=wearing;actor.hair.visible=!wearing}
  actor.blink(time,mouth)
 }
}

export function officer(parent,i){
 const name=watch[i],{skin}=profile(name)
 const chair=group(parent,0,0,.65)
 tube(chair,graphite,0,.24,0,.065,.09,.48).rotation.x=0
 tube(chair,pad,0,.045,0,.13,.245,.085).rotation.x=0
 tube(chair,pad,0,.46,0,.252,.24,.103,32).rotation.x=0
 const back=group(chair,0,.699,.19)
 back.rotation.x=.15
 rounded(back,graphite,0,0,.04,.45,.465,.081,.039)
 for(let k=0;k<4;k++)rounded(back,pad,0,k*.093-.129,-.018,.418,.092,.09,.033)
 for(const d of [-1,1]){
  rounded(back,0x414951,d*.178,-.042,.079,.041,.351,.032,.014)
  rounded(back,pad,d*.209,0,-.044,.076,.404,.131,.037)
  rounded(chair,graphite,d*.27,.696,-.043,.062,.047,.323,.018)
  box(chair,pad,d*.264,.575,.013,.038,.203,.07)
 }
 rounded(back,pad,0,-.033,.082,.268,.268,.016,.006)
 for(let k=0;k<7;k++)box(back,graphite,0,-.104+k*.022,.093,.198,.011,.008)
 box(back,braid,0,.144,.084,.093,.012,.006)
 for(const d of [-1,1]){
  for(const h of [-.176,.1])tube(back,0x97a5b1,d*.178,h,.1,.011,.011,.01,8)
  cord(back,0x516073,.004,[[d*.207,-.18,.06],[d*.219,-.11,.066],[d*.219,.15,.066],[d*.18,.22,.061]])
  tube(chair,0x8997a6,d*.137,.071,0,.012,.012,.026,8).rotation.x=0
 }
 for(const [h,r,c] of [[.094,.12,pad],[.132,.081,0x8392a5],[.36,.083,pad],[.39,.105,graphite]])
  tube(chair,c,0,h,0,r,r,.031,32).rotation.x=0
 batch(back)
 const torso=group(chair,0,.51,0)
 torso.scale.set([1,.89,.91,.91,1.04,1.02][i],[1,.98,1,.99,1.02,1.05][i],1)
 shape(torso,cloth,[[-.013,.172,.12],[.063,.176,.117],[.102,.159,.112],[.128,.168,.126],
  [.159,.158,.114],[.213,.16,.118],[.318,.181,.126],[.382,.198,.129],[.427,.216,.12],
  [.464,.218,.099],[.485,.199,.085],[.509,.139,.075],[.527,.075,.061]],.039)
 shape(torso,skin,[[.488,.074,.072],[.535,.058,.063],[.598,.054,.061,-.012],[.64,.065,.063,-.021]])
 collar(torso,name,.576)
 const badges=group(torso,0,.576,-.018)
 insignia(badges,name);batch(badges)
 cord(torso,0x0d203d,.003,[[0,.133,.125],[0,.276,.123],[0,.414,.129],[0,.5,.082]])
 const head=group(torso,0,.576,-.033)
 const {blink}=portrait(head,name)
 cord(torso,0x122747,.005,[[0,.12,-.125],[0,.3,-.127],[0,.42,-.128],[0,.515,-.083]])
 for(let j=0;j<4;j++)tube(torso,braid,0,.212+j*.065,-.132,.005,.005,.004,10)
 const nails=new T.Color(skin).lerp(new T.Color(0xe4b29a),.32)
 const arms=[]
 for(const d of [-1,1]){
  oval(chair,cloth,d*.107,.55,-.179,.092,.091,.264)
  oval(chair,graphite,d*.107,.313,-.387,.077,.243,.081)
  rounded(chair,graphite,d*.107,.071,-.436,.154,.118,.292,.05)
  cord(torso,0x49658b,.003,[[0,.416,.129],[d*.09,.419,.115],[d*.168,.447,.072],[d*.211,.448,.03]])
  // Double-stitched shoulder yoke, gold piping and the curved side seam.
  cord(torso,braid,.002,[[0,.427,.126],[d*.087,.431,.113],[d*.159,.453,.076],[d*.207,.452,.031]])
  cord(torso,0x162e59,.003,[[d*.115,.159,.079],[d*.124,.29,.089],[d*.128,.374,.102],[d*.139,.437,.086]])
  for(let j=0;j<3;j++)cord(torso,0x1b3970,.003,[
   [d*.176,.324-j*.028,.024],[d*.145,.315-j*.03,.074],[d*.104,.309-j*.038,.103]])
  // Chest pockets, stitched flaps and collar tabs.
  const pocket=group(torso,d*.089,.354,-.112)
  pocket.rotation.y=-d*.35
  rounded(pocket,0x1d407a,0,0,0,.112,.115,.014,.006)
  rounded(pocket,cloth,0,.046,-.009,.115,.032,.012,.005)
  tube(pocket,braid,0,.04,-.017,.006,.006,.004)
  if(d===1)for(let k=0;k<4;k++)box(pocket,[0x9c382d,braid,0x4e9c9b,0xbbcac7][k],k*.021-.032,.081,-.009,.02,.012,.007)
  batch(pocket)
  cord(torso,braid,.0025,[[0,.438,-.122],[d*.091,.434,-.111],[d*.154,.451,-.079],[d*.193,.458,-.039]])
  const arm=group(torso,d*.198,.438,0)
  shape(arm,cloth,[[-.311,.038,.04],[-.285,.057,.062],[-.259,.053,.058],[-.241,.059,.064],
   [-.212,.055,.061],[-.121,.064,.071],[-.048,.069,.076],[.004,.065,.07],[.032,.053,.058],[.05,.004,.014]],.06)
  const patch=group(arm,d*.065,-.091,0)
  patch.rotation.y=d*Math.PI/2
  rounded(patch,graphite,0,0,0,.079,.073,.008,.004)
  for(const side of [-1,1])box(patch,braid,side*.016,.003,.006,.034,.007,.004).rotation.z=side*.37
  box(patch,0xaec6cb,0,-.011,.006,.012,.028,.004)
  batch(patch)
  const fore=group(arm,0,-.279,0)
  shape(fore,cloth,[[-.251,.035,.034],[-.206,.045,.045],[-.167,.048,.048],[-.143,.047,.048],
   [-.073,.057,.055],[-.044,.054,.053],[-.021,.058,.056],[.012,.051,.05],[.043,.014,.015]],.05)
  shape(fore,graphite,[[-.258,.04,.038],[-.218,.046,.045]])
  shape(fore,braid,[[-.232,.045,.044],[-.227,.046,.045]])
  // Close the cuff around a wrist that extends back into the sleeve.
  oval(fore,graphite,0,-.257,0,.04,.004,.038)
  const hand=group(fore,0,-.266,0)
  // Flatten the back of the hand and taper the heel into the cuff.
  shape(hand,skin,[[-.092,.024,.004,.005],[-.086,.036,.009,.003],
   [-.078,.041,.013,.001],[-.068,.043,.015],[-.052,.042,.017],
   [-.036,.039,.019,.001],[-.019,.034,.019],[-.006,.031,.018],
   [.009,.03,.019,.005],[.026,.029,.019,.016],[.034,.022,.015,.022]])
  const digits=[]
  for(let j=0;j<4;j++){
   const x=d*(j-1.5)*.019,length=[.072,.079,.074,.061][j]
   const knuckle=group(hand,x,-[.078,.08,.077,.071][j],.001)
   knuckle.rotation.z=d*[-.083,-.018,.045,.15][j]
   knuckle.scale.x=[1,.99,.94,.84][j]
   shape(knuckle,skin,[[-length,0,0,.024],[-length+.001,.004,.004,.023],
    [-length+.004,.0065,.007,.022],[-length+.01,.0075,.008,.018],
    [-length*.75,.0074,.008,.012],[-length*.7,.008,.0085,.01],
    [-length*.54,.008,.008,.004],[-length*.45,.009,.0095,.001],
    [-length*.36,.0088,.009,0],[-.012,.0095,.01,-.001],
    [0,.0105,.012],[.012,.01,.011]])
   oval(knuckle,nails,0,-length+.006,.0138,.0054,.006,.0014).rotation.x=-.55
   batch(knuckle);digits.push(knuckle)
  }
  const thumb=group(hand,-d*.023,-.026,.006)
  thumb.rotation.z=-d*.52
  shape(thumb,skin,[[-.077,0,0,.02],[-.075,.006,.006,.019],
   [-.07,.009,.01,.017],[-.059,.01,.011,.014],[-.05,.011,.012,.013],
   [-.043,.01,.011,.012],[-.031,.013,.013,.01],[-.016,.016,.015,.006],
   [.001,.014,.013],[.016,.007,.009]])
  oval(thumb,nails,-d*.007,-.065,.009,.0015,.007,.006).rotation.y=-d*.68
  batch(thumb)
  batch(hand);batch(fore);batch(arm)
  arms.push({arm,fore,hand,d,digits})
 }
 batch(chair);batch(torso)
 return (time,o,e,speaking)=>{
  const mouth=speechPose(name)
  blink(time,mouth)
  speaking ||= !!mouth
  const t=time+i*2.7,age=time-o.since/60
  const react=speaking?.74+.16*Math.sin(time*7):e&&age>=0?Math.sin(Math.PI*Math.min(1,age/3)):0
  const glance=Math.max(0,Math.sin(.73*t))**5
  torso.rotation.x=-.101-.018*Math.sin(t*1.65)-.055*react
  torso.rotation.y=.059*Math.sin(.82*t)+(i%2?1:-1)*.12*react
  head.rotation.y=(i%2?1:-1)*(.51*glance+.64*react)+.083*Math.sin(t*1.8)
  head.rotation.x=-.105+.23*glance+.043*Math.sin(t*2.12)+.28*react
  head.rotation.z=.064*Math.sin(.66*t)
  torso.updateMatrix()
  for(const {arm,fore,hand,d,digits} of arms){
   digits.forEach((finger,j)=>{
    finger.rotation.x=.09-.19*Math.max(0,Math.sin(t*9+j*2.1+d))**6
   })
   // Solve the shoulder and elbow in the sagittal plane. Anchor the
   // wrist above the keyboard as the operator breathes and leans.
   const talk=d===1&&i===2?react:0
   const reach=.139+.032*Math.sin(t*1.9+d*2)
   const tap=.006*Math.sin(t*11+d)
   const wrist=new T.Vector3(d*.215,.936+tap,reach+.118-.65)
    .applyMatrix4(torso.matrix.clone().invert()).sub(arm.position)
   const distance=Math.min(.53,Math.hypot(wrist.y,wrist.z))
   const upper=.279,lower=.252
   const angle=Math.atan2(-wrist.z,-wrist.y)
   const shoulder=angle-Math.acos((upper**2+distance**2-lower**2)/(2*upper*distance))
   const elbow=Math.acos((distance**2-upper**2-lower**2)/(2*upper*lower))
   arm.rotation.x=shoulder-.19*talk
   arm.rotation.z=d*.11
   fore.rotation.x=elbow+.45*talk
   fore.rotation.z=-d*(.15+.09*Math.sin(t*2+d))
   hand.rotation.x=1.66-shoulder-elbow+.025*Math.sin(t*10+d)+.47*talk
  }
 }
}
