import {character,profile,watch} from './heads.js'
import {flightHelmet} from './flight-helmet.js'
import {pilots} from './campaign.js'
import {speaking as speechPose} from './comm-video.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {group,box,batch,tube} from './models.js'

import {textile,flesh} from './crew-materials.js'
import {hand as sculpted,reach,thumbPose} from './hands.js'
import {typing} from './typing.js'
import {deck,keyAt} from './keyboard.js'
import {garment,board,emblem,pocket} from './sewing.js'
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
const smooth01=x=>T.MathUtils.smoothstep(x,0,1)
function collar(torso,name,y){
 const g=group(torso,0,y,0),admiral=name==='Tolwyn',tech=name==='Sparks'
 const flying=pilots.some(([,call])=>call===name),dress=name==='Edmond'||name==='Angel'
 // Knit one continuous surface from the neckline to the piping. Each
 // meridian stops at its own hem height, keeping every rib inside the V.
 const rib=flying?.012:dress?.016:0
 const point=(a,t,trim=false)=>{
  const front=Math.max(0,Math.cos(a))
  const hem=-.058-.022*smooth01(Math.cos(a)+.6)-(admiral?.078*front**2:.056*front**4)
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

// Soft boards from the collar to the point of the shoulder, five centimetres
// wide, with the rank woven across the outer end.
function boards(root,cloth,name,y=0){
 const flying=pilots.some(p=>p[1]===name),tech=name==='Sparks',admiral=name==='Tolwyn'
 const count=admiral?4:name==='Angel'||name==='Shaw'?3:2
 const mat=board(flying?'#262b35':'#142743',tech?'#91d5e5':flying?'#79818f':'#d0a04c',count)
 for(const d of [-1,1])cloth.patch(root,mat,(u,v)=>{
  const x=d*(.084+.08*u),z=-.011+(v-.5)*(.05-.006*u)
  return [new T.Vector3(x+d*.05,y+.4,z),new T.Vector3(x,y-.1,z)]
 },{nu:18,nv:8,lift:.0032})
}

// Fitted shoulder webbing, shirt hardware and embroidered wings.
function insignia(parent,name){
 const flying=pilots.some(p=>p[1]===name),tech=name==='Sparks',admiral=name==='Tolwyn'
 for(const d of [-1,1]){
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

// Take a uniform in to a real frame. Shoulders narrow and slope away from the
// neck, which leans forward, and the ribs lose the bulk of a padded suit. Everything sewn to the
// cloth goes through the same map, so seams, pockets and boards stay on it.
const girth=[[-.02,.95,1],[.13,.9,.97],[.24,.88,.94],[.36,.88,.92],[.43,.845,.93],[.49,.86,.97],[.53,.97,1],[.56,1,1]]
function tailor(root,lift=0,skip=[]){
 const p=new T.Vector3(),q=new T.Matrix4(),smooth=T.MathUtils.smoothstep
 root.updateMatrixWorld(true)
 const home=root.matrixWorld.clone().invert()
 const fit=g=>{
  for(const m of g.children){
   if(skip.includes(m))continue
   if(m.isMesh){
    const to=home.clone().multiply(m.matrixWorld),back=q.copy(to).invert(),a=m.geometry.attributes.position
    for(let i=0;i<a.count;i++){
     p.fromBufferAttribute(a,i).applyMatrix4(to)
     const h=p.y+lift
     let k=1
     while(k<girth.length-1&&girth[k][0]<h)k++
     const [y0,w0,d0]=girth[k-1],[y1,w1,d1]=girth[k],t=T.MathUtils.clamp((h-y0)/(y1-y0),0,1)
     const slope=.021*smooth(Math.abs(p.x),.06,.21)*smooth(h,.38,.45)
     p.set(p.x*(w0+(w1-w0)*t),p.y-slope,p.z*(d0+(d1-d0)*t)-.021*smooth(h,.47,.55)).applyMatrix4(back)
     a.setXYZ(i,p.x,p.y,p.z)
    }
    m.geometry.computeVertexNormals()
   }
   fit(m)
  }
 }
 fit(root)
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
 tailor(jacket,.576)
 boards(jacket,garment(jacket,jacket.children.filter(m=>m.material===clothColor)),name,-.076)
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

// People hold still and then turn. Mostly the screen, sometimes the keys, a
// neighbour or the window: each look is held for a few seconds, and the eyes
// (heads.js) keep moving inside it.
export function attention(time,seed){
 const noise=n=>{const x=Math.sin(n*78.23+seed*19.7)*43758.5453;return x-Math.floor(x)}
 const look=n=>{
  const pick=noise(n),side=noise(n+.31)-.5
  if(pick<.5)return {yaw:side*.2,pitch:(noise(n+.7)-.5)*.1}
  if(pick<.74)return {yaw:side*.16,pitch:-.08-.06*noise(n+.7)}
  return {yaw:Math.sign(side)*(.24+.55*Math.abs(side)),pitch:.05+.1*noise(n+.7)}
 }
 const s=time*.27+.31*Math.sin(time*.23+seed)+seed*5.3,n=Math.floor(s),a=look(n-1),b=look(n)
 const k=T.MathUtils.smootherstep(s-n,0,.13+.6*Math.abs(b.yaw-a.yaw)*.2)
 return {yaw:a.yaw+(b.yaw-a.yaw)*k,pitch:a.pitch+(b.pitch-a.pitch)*k}
}

// A seated leg: thigh along the pad, bent knee, and a boot to below the calf.
function leg(chair,cloth,d,size){
 const fit=rows=>rows.map(([y,w,h,z=0])=>[y,w*size,h*size,z])
 const thigh=group(chair,d*.105,.548,-.392)
 thigh.rotation.x=Math.PI/2;thigh.rotation.z=d*.05
 shape(thigh,cloth,fit([[-.064,.004,.004],[-.058,.03,.031],[-.042,.052,.054],[-.015,.063,.066],[.03,.065,.068],
  [.1,.07,.073],[.2,.079,.081],[.3,.087,.086],[.4,.091,.088],[.47,.076,.076],[.5,.01,.01]]),.03)
 const shin=group(chair,d*.107,.09,-.365)
 shin.rotation.x=-.06
 shape(shin,cloth,fit([[.27,.05,.052,.008],[.295,.058,.062,.008],[.33,.058,.062,.005],[.38,.057,.061,.001],
  [.43,.06,.063,-.002],[.47,.058,.06,-.002],[.505,.03,.03]]),.035)
 shape(shin,graphite,fit([[-.03,.041,.05],[.02,.042,.049],[.07,.043,.048,.002],[.14,.05,.054,.007],
  [.21,.057,.061,.011],[.27,.059,.063,.01],[.3,.06,.064,.009],[.303,.056,.06,.009]]))
 // Boot in horizontal slices, from the welt up over the instep to the ankle.
 const boot=group(chair,d*.109,0,-.365)
 boot.rotation.y=-d*.09
 shape(boot,0x10161c,fit([[.01,.001,.001,-.07],[.011,.05,.146,-.07],[.03,.052,.148,-.07],[.032,.046,.14,-.07]]))
 shape(boot,graphite,fit([[.028,.049,.144,-.07],[.048,.049,.141,-.069],[.066,.046,.127,-.059],[.082,.043,.102,-.038],
  [.1,.042,.075,-.016],[.125,.042,.056,-.002],[.15,.041,.049]]))
}

// Seat to crown is about 88 cm for a man sitting upright. The jacket is cut
// shorter, so lengthen the waist and carry the chest, arms and head up whole.
function lengthen(torso,rise,moved){
 const p=new T.Vector3(),n=new T.Vector3(),low=.06,high=.42
 torso.updateMatrixWorld(true)
 const home=torso.matrixWorld.clone().invert()
 torso.traverse(m=>{
  if(!m.isMesh)return
  for(let a=m;a!==torso;a=a.parent)if(moved.includes(a))return
  const to=home.clone().multiply(m.matrixWorld),back=to.clone().invert()
  const turn=new T.Matrix3().getNormalMatrix(to),unturn=new T.Matrix3().getNormalMatrix(back)
  const {position,normal}=m.geometry.attributes
  for(let i=0;i<position.count;i++){
   p.fromBufferAttribute(position,i).applyMatrix4(to)
   const within=p.y>low&&p.y<high
   p.y+=rise*T.MathUtils.clamp((p.y-low)/(high-low),0,1)
   p.applyMatrix4(back);position.setXYZ(i,p.x,p.y,p.z)
   if(!within||!normal)continue
   n.fromBufferAttribute(normal,i).applyMatrix3(turn)
   n.y/=1+rise/(high-low)
   n.applyMatrix3(unturn).normalize();normal.setXYZ(i,n.x,n.y,n.z)
  }
 })
 for(const g of moved)g.position.y+=rise
}

export function officer(parent,i,press){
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
  rounded(chair,graphite,d*.275,.648,.02,.062,.04,.25,.016)
  box(chair,pad,d*.269,.56,.03,.038,.16,.07)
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
 const torso=group(chair,0,.51,0),seatMatrix=new T.Matrix4().makeTranslation(0,0,.65)
 torso.scale.set([1,.89,.91,.91,1.04,1.02][i],[1,.98,1,.99,1.02,1.05][i],1)
 const body=shape(torso,cloth,[[-.013,.172,.12],[.063,.176,.117],[.102,.159,.112],[.128,.168,.126],
  [.159,.158,.114],[.213,.16,.118],[.318,.181,.126],[.382,.198,.129],[.427,.216,.12],
  [.464,.218,.099],[.485,.199,.085],[.509,.139,.075],[.527,.075,.061]],.039)
 shape(torso,flesh(new T.Color(skin).lerp(new T.Color(0xf0b08c),.5),name+' neck',false),[[.47,.066,.06,.004],[.5,.047,.043,.001],[.525,.04,.037,-.003],[.55,.036,.033,-.003]])
 collar(torso,name,.576)
 const badges=group(torso,0,.576,-.018)
 insignia(badges,name);batch(badges)
 const head=group(torso,0,.576,-.033)
 const {blink}=portrait(head,name)
 // Hands in proportion to the narrower frames.
 const slim=['Costa','Edmond','Angel'].includes(name)
 const palms=flesh(skin,name)
 const arms=[]
 for(const d of [-1,1]){
  leg(chair,cloth,d,slim?.92:1)
  const arm=group(torso,d*.169,.425,0),limb=slim?.9:1
  // Deltoid, a flatter biceps and a sleeve that gathers at the elbow.
  const sleeve=shape(arm,cloth,[[-.309,.03,.033],[-.287,.043,.047],[-.262,.041,.046],[-.241,.044,.049],
   [-.205,.042,.047],[-.135,.046,.053],[-.075,.049,.056],[-.025,.052,.059],[.012,.049,.055],[.033,.036,.042],[.046,.004,.012]]
   .map(([y,w,h])=>[y,w*limb,h*limb]),.045)
  // The emblem sits a hand's breadth below the shoulder seam.
  garment(arm,[sleeve]).patch(arm,emblem(),(u,v)=>{
   const h=-.112+.056*v,z=(d*(.5-u))*.048
   return [new T.Vector3(d*.2,h,z),new T.Vector3(0,h,z)]
  },{lift:.0014})
  const fore=group(arm,0,-.279,0)
  shape(fore,cloth,[[-.251,.033,.031],[-.206,.036,.035],[-.167,.038,.038],[-.13,.041,.041],
   [-.073,.045,.045],[-.044,.043,.044],[-.021,.045,.046],[.01,.041,.042],[.034,.012,.013]]
   .map(([y,w,h])=>[y,w*limb,h*limb]),.04)
  shape(fore,graphite,[[-.258,.036,.034],[-.218,.038,.037]])
  shape(fore,braid,[[-.232,.0375,.0365],[-.227,.038,.037]])
  // Close the cuff around a wrist that extends back into the sleeve.
  oval(fore,graphite,0,-.257,0,.036,.004,.034)
  const hand=sculpted(d,palms,slim?.91:1)
  hand.position.y=-.266;hand.rotation.order='YXZ'
  batch(fore);batch(arm);fore.add(hand)
  arms.push({arm,fore,hand,d})
 }
 const limbs=arms.map(a=>a.arm)
 tailor(torso,0,[head,...limbs])
 // Sew the trim on once the jacket has its final shape.
 const cut=garment(torso,[body]),thread=0x1b376a
 const stitch=(color,radius,points)=>{part(torso,new T.BufferGeometry(),color);const m=torso.children.pop();m.parent=null;cut.seam(torso,m.material,radius,points)}
 stitch(thread,.0011,[[0,.13,.12],[0,.27,.12],[0,.4,.12],[0,.47,.09]])
 stitch(thread,.0016,[[.012,.12,-.12],[.012,.3,-.12],[.012,.41,-.12]])
 for(let j=0;j<4;j++){
  const p=cut.touch(new T.Vector3(0,.2+j*.058,-1),new T.Vector3(0,.2+j*.058,0))
  if(p)oval(torso,gilt,0,p.y,p.z-.0008,.0052,.0052,.002)
 }
 for(const d of [-1,1]){
  // Yoke piping front and back, and the long curved panel seams.
  stitch(braid,.0011,[[0,.4,.12],[d*.08,.404,.1],[d*.13,.418,.06],[d*.15,.425,.02]])
  stitch(thread,.0011,[[d*.09,.15,.08],[d*.085,.27,.09],[d*.098,.36,.09],[d*.115,.41,.08]])
  stitch(thread,.0011,[[d*.11,.14,-.06],[d*.105,.24,-.08],[d*.112,.32,-.08]])
  cut.patch(torso,pocket(0x214784),(u,v)=>{
   const x=d*.074+(u-.5)*.078,h=.282+.09*v
   return [new T.Vector3(x*1.25,h,-.6),new T.Vector3(x,h,0)]
  },{lift:.0024})
  const p=cut.touch(new T.Vector3(d*.0925,.347,-.6),new T.Vector3(d*.074,.347,0))
  if(p)oval(torso,gilt,p.x,p.y,p.z-.0028,.0045,.0045,.002)
 }
 boards(torso,garment(torso,[body,...limbs.map(a=>a.children[0])]),name,.5)
 batch(torso);lengthen(torso,slim?.05:.072,[head,...limbs]);batch(chair)
 return (time,o,e,speaking)=>{
  const mouth=speechPose(name)
  blink(time,mouth)
  speaking ||= !!mouth
  const t=time+i*2.7,age=time-o.since/60
  const react=speaking?.74+.16*Math.sin(time*7):e&&age>=0?Math.sin(Math.PI*Math.min(1,age/3)):0
  const calm=1-Math.min(1,Math.abs(react)),look=attention(time,i),body=attention(time-.22,i)
  // A breath every four seconds or so lifts the chest more than the back.
  const breath=Math.sin(t*1.5+.5*Math.sin(t*1.5))
  torso.scale.z=1+.014*breath
  torso.rotation.x=-.101+.006*breath-.055*react+.12*calm*Math.min(0,body.pitch)
  torso.rotation.y=.2*calm*body.yaw+.012*Math.sin(.41*t)+(i%2?1:-1)*.12*react
  torso.rotation.z=.01*Math.sin(.27*t+1)
  const nod=speaking?.035*Math.sin(time*3.7+i)*Math.sin(time*1.3):0
  head.rotation.y=calm*look.yaw+(i%2?1:-1)*.64*react+.012*Math.sin(t*1.1)
  head.rotation.x=-.105+calm*look.pitch+.008*Math.sin(t*1.7)-.004*breath+.28*react+nod
  // Tilt a little into every turn, and while listening.
  head.rotation.z=-.16*calm*look.yaw+.02*Math.sin(.31*t)
  torso.updateMatrix()
  // Shoulder, elbow and wrist are solved in three dimensions from the keys
  // back, so the hands stay on the keyboard as the body breathes and leans.
  const root=torso.matrix.clone().premultiply(seatMatrix),inverse=root.clone().invert()
  const turn=new T.Quaternion().setFromRotationMatrix(root).invert()
  for(const {arm,fore,hand,d} of arms){
   const work=typing(t,d,i)
   // Edmond lifts a hand from the keys and talks with it while on the net.
   const talk=d===1&&i===2?Math.min(1,Math.max(0,react)):0
   const size=hand.unit*1000
   const wrist=keyAt(d,d>0?5.1:4.9,2).add(new T.Vector3(d*.004+work.sway,
    .0475*size+.0016*Math.sin(t*2.1+d)-.0014*work.depth,.136*size-work.advance))
   const facing=new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2-.115+.025*Math.sin(t*1.3+d)+.02*work.depth,0,0))
   facing.premultiply(new T.Quaternion().setFromEuler(new T.Euler(0,d*(.055-.5*work.sway),-d*.1,'YXZ')))
   if(talk){
    wrist.lerp(new T.Vector3(.17,.985,.36),talk)
    facing.slerp(new T.Quaternion().setFromEuler(new T.Euler(2.45,.62,.5,'YXZ')),talk)
   }
   wrist.applyMatrix4(inverse).sub(arm.position)
   const upper=.279,lower=.266,span=Math.min(.535,wrist.length())
   const line=wrist.clone().normalize()
   const along=(span*span+upper*upper-lower*lower)/(2*span)
   const pole=new T.Vector3(d*.42,-1,.34)
   pole.addScaledVector(line,-pole.dot(line)).normalize()
   const elbow=line.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)))
   // One hinge axis for both bones keeps the crook of the sleeve closed.
   const hinge=new T.Vector3().crossVectors(elbow,line).normalize()
   const orient=(bone,target)=>{
    const y=bone.clone().normalize().negate(),z=new T.Vector3().crossVectors(hinge,y)
    return target.setFromRotationMatrix(new T.Matrix4().makeBasis(hinge,y,z))
   }
   orient(elbow,arm.quaternion)
   const forearm=orient(line.multiplyScalar(span).sub(elbow),new T.Quaternion())
   // The hinge points inward, so undo its sign against the sleeve's own axes.
   fore.quaternion.copy(arm.quaternion).invert().multiply(forearm)
   hand.quaternion.copy(forearm).invert().multiply(turn).multiply(facing)
   arm.updateMatrix();fore.updateMatrix();hand.updateMatrix()
   const grip=root.clone().multiply(arm.matrix).multiply(fore.matrix).multiply(hand.matrix).invert()
   work.fingers.forEach((f,j)=>reach(hand,j,d,f.point.applyMatrix4(grip).lerp(new T.Vector3(d*(j-1.4)*.021,-.138,.05),talk)))
   // The thumbs hover over the near row and tap along with the phrase.
   thumbPose(hand.fingers[4],d,.5+.05*Math.sin(t*1.9+d),.24+.08*work.depth,.02-.05*work.depth)
   if(talk<.05)press?.(d,work.id,work.depth)
   else press?.(d,-1,0)
  }
 }
}
