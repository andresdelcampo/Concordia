import * as T from 'three'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import packed from './Heads.bin'
import portraits from './Portraits.bin'
import {group,batch,tube} from './models.js'
import {kilrathi} from './kilrathi.js'
import {complexion,cornea} from './crew-materials.js'
import {groom} from './groom.js'
import {grown} from './tresses.js'
import {refine,occlusion} from './head-surface.js'

// The order here matches the six watch stations in operations.js.
export const watch=['Park','Costa','Edmond','Angel','Iqbal','Shaw']
const cast={
 Edmond:{skin:0xe1ac86},
 Angel:{skin:0xc48760},
 Costa:{skin:0xd59776},
 Park:{skin:0xbf8968},
 Iqbal:{skin:0xac6c49},
 Shaw:{skin:0xc49276},
 Sparks:{skin:0xd49977},
 Tolwyn:{skin:0xc18965},
 Spirit:{skin:0xd29673,build:.92},
 Shadow:{skin:0xe2ac90,build:.94},
 Stingray:{skin:0xcd8c63,build:1.04},
 Jazz:{skin:0xc0825c},
 Doomsday:{skin:0x985938,marks:true,build:1.06},
 Downtown:{skin:0x985936},
 Maverick:{skin:0xd49874},
 Hobbes:{skin:0xbe6828,build:1.1}
}
export const profile=name=>cast[name]??cast.Park
const faces=unzipSync(portraits)
const measurements=JSON.parse(new TextDecoder().decode(faces['dimensions.json']))
const atlas=name=>measurements[name].key
// The rest poses and legacy hair and eye textures stay in the source pack.
const files={...unzipSync(packed,{filter:({name})=>
 /^(?:[0-6]|eyelashes01)\.webp$|^(?:face|low-poly|eyelashes01)\/(?:uv|index)$/.test(name)
}),...faces}
const textures={}
export const headsReady=Promise.all(Object.keys(files).filter(k=>k.endsWith('.webp')).map(async key=>{
 const url=URL.createObjectURL(new Blob([files[key]],{type:'image/webp'}))
 const image=new Image(),map=new T.Texture(image)
 textures[key.slice(0,-5)]=map
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 try{image.src=url;await image.decode();map.needsUpdate=true}
 finally{URL.revokeObjectURL(url)}
}))

const assets=new Map()
// Shape the jaw before subdivision. The lips overlap at rest, so use the
// mouth's UV islands to distinguish the two rims, even for smiling faces.
function mouthPoses(geo,{lipHeight,mouthWidth,lift}){
 const {position:p,uv}=geo.attributes,open=p.clone(),round=p.clone()
 const smooth=T.MathUtils.smoothstep
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)*1000,y=p.getY(i)*1000,z=p.getZ(i)*1000
  const r=Math.abs(x)/mouthWidth,h=y-lipHeight-lift*smooth(Math.abs(x),3,mouthWidth)
  const front=smooth(-z,42,85),lip=front*(1-smooth(r,.12,1.22))
  const u=uv.getX(i),v=uv.getY(i)
  const lower=v<.08?Math.abs(u-.575)<.085:v>.43&&v<.54&&u>.69?u>.76:h<0
  const chin=front*(1-smooth(r,.95,2.6))*smooth(-h,0,17)
  const drop=lower?Math.max(10*lip,7*chin):0
  const rise=lower?0:1.9*lip*(1-smooth(Math.abs(h),2,12))
  open.setXYZ(i,p.getX(i),(y+rise-drop)*.001,(z+drop*.15)*.001)
  const purse=front*(1-smooth(r,.65,1.6))*(1-smooth(Math.abs(h),4,22))
  round.setXYZ(i,x*(1-.23*purse)*.001,p.getY(i),(z-4*purse)*.001)
 }
 return [open,round]
}
// Small changes of expression, in millimetres on the rest pose: a lift of the
// brows and a warmth at the corners of the mouth and under the eyes.
function expressions(geo,{lipHeight,mouthWidth,eyeHeight}){
 const p=geo.attributes.position,brow=p.clone(),smile=p.clone()
 const bell=(x,w)=>Math.exp(-((x/w)**2)),smooth=T.MathUtils.smoothstep
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)*1000,y=p.getY(i)*1000,z=p.getZ(i)*1000,side=Math.abs(x)
  const front=smooth(-z,30,62)
  const rise=front*bell(side-27,25)*bell(y-eyeHeight-21,13)*(y>eyeHeight+7?smooth(y-eyeHeight,7,14):0)
  brow.setXYZ(i,p.getX(i),(y+3.1*rise)*.001,p.getZ(i))
  const corner=front*bell(side-mouthWidth,12)*bell(y-lipHeight-1,13)
  const cheek=front*bell(side-39,17)*bell(y-(eyeHeight*.55+lipHeight*.45),15)
  smile.setXYZ(i,(x+Math.sign(x)*(2.3*corner+.5*cheek))*.001,(y+2.5*corner+1.5*cheek)*.001,(z+.9*corner-1.3*cheek)*.001)
 }
 return [brow,smile]
}
// The packer fits the rest pose, closed lids, eyes and lashes together.
function geometry(key,name){
 const geo=new T.BufferGeometry()
 const data=k=>new Int16Array(files[k].buffer,files[k].byteOffset,files[k].length/2)
 const shape=piece=>new T.BufferAttribute(Float32Array.from(data('mesh/'+name+'/'+piece),x=>x*.00001),3)
 geo.setAttribute('uv',new T.BufferAttribute(Float32Array.from(data(key+'/uv'),x=>x/16384),2))
 geo.setIndex(new T.BufferAttribute(new Uint16Array(data(key+'/index').buffer),1))
 geo.setAttribute('position',shape(key))
 if(key==='face'){
  // The packed socket texture covers the far end of the neck strip.
  // Mirror the intact half at its centre before subdividing the nape.
  const {uv:skin,position}=geo.attributes
  for(let i=0;i<skin.count;i++){
   const u=skin.getX(i)
   if(position.getY(i)<.05&&skin.getY(i)>.89&&u>5703/16384)
    skin.setX(i,11406/16384-u)
  }
  const uv=new Uint16Array(faces[atlas(name)+'/'+name].buffer)
  geo.setAttribute('portrait',new T.BufferAttribute(Float32Array.from(uv,x=>x/65535),3))
 }
 if(key==='face'||key==='eyelashes01'){
  geo.morphAttributes.position=[shape(key==='face'?'blink':'lashBlink')]
  if(key==='face')geo.morphAttributes.position.push(...mouthPoses(geo,measurements[name]),...expressions(geo,measurements[name]))
 }
 if(key==='face'||key==='low-poly')return refine(geo,key)
 geo.computeVertexNormals()
 return geo
}

function parts(style,name){
 if(assets.has(style))return assets.get(style)
 const pieces=[]
 const features=measurements[name]
 const {eyeHeight,skin}=features
 function add(key,texture,color,options={}){
  const material=new T.MeshStandardMaterial({map:textures[texture],color,roughness:.72,...options})
  pieces.push(new T.Mesh(geometry(key,name),material))
 }
 const female=skin<3
 // Albedo already contains skin colour. Use a mild wash, keeping the detail.
 const wash=new T.Color(style.skin).lerp(new T.Color(0xffffff),.58)
 if(skin===5)wash.setRGB(2.03,1.36,1.05)
 else wash.multiply(new T.Color(1.12,.96,.85))
 if(style===cast.Angel)wash.multiply(new T.Color(.94,.82,.76))
 add('face',skin,wash,{vertexColors:true})
 complexion(pieces[0].material,{
  beard:style===cast.Maverick?.88:style===cast.Iqbal?.78:female?0:.46,
  marks:style.marks?1:0,eyeHeight,
  lipHeight:features.lipHeight,lift:features.lift,mouthWidth:features.mouthWidth
 },textures[atlas(name)])
 add('low-poly',features.key,0xffffff,{roughness:.51})
 // Centre of the fitted eyeballs, from the iris of the shared eye texture.
 const {uv,position}=pieces[1].geometry.attributes
 let spacing=0,eyeLine=0,found=0
 for(let i=0;i<uv.count;i++){
  if(Math.hypot(uv.getX(i)-.298,uv.getY(i)-.284)>.06&&Math.hypot(uv.getX(i)-.702,uv.getY(i)-.684)>.06)continue
  spacing+=Math.abs(position.getX(i))*1000;eyeLine+=position.getY(i)*1000;found++
 }
 pieces.gaze={value:new T.Vector2()}
 cornea(pieces[1].material,{cx:features.cx,eye:features.eye,mm:features.mm,eyeHeight,
  spacing:found?spacing/found:31,eyeLine:found?eyeLine/found:eyeHeight},pieces.gaze)
 const cut={side:T.DoubleSide,alphaTest:.08,transparent:true,depthWrite:false}
 add('eyelashes01','eyelashes01',0x39211c,{...cut,opacity:female?.5:.23})
 const hair=groom(name,pieces[0].geometry,features,textures[atlas(name)])
 pieces.push(hair)
 // The source is an open shell. Back the lip opening so that the neck
 // and jacket cannot shine through it when the corners of the mouth lift.
 const cavity=new T.Mesh(new T.SphereGeometry(1,16,10),new T.MeshBasicMaterial({color:0x20090b}))
 cavity.scale.set(.039,.015,.008)
 cavity.position.set(0,features.lipHeight*.001,skin===6?-.067:-.073)
 pieces[0].add(cavity)
 // Recess the upper teeth behind the inner lip, following each face's depth.
 const teeth=new T.Mesh(new T.SphereGeometry(1,32,12),new T.MeshBasicMaterial({color:0xb29a86}))
 teeth.name='upper teeth'
 teeth.scale.set(features.mouthWidth*.0008,.003,.008)
 teeth.position.set(0,features.lipHeight*.001+.0007,pieces[0].geometry.attributes.position.getZ(701)+.015)
 pieces[0].add(teeth)
 occlusion(pieces[0].geometry,hair.geometry,grown(name)?hair.getObjectByName('locks').geometry:null)
 assets.set(style,pieces)
 return pieces
}
export function character(parent,name){
 const head=group(parent),style=profile(name)
 head.name=name
 if(name==='Hobbes')return kilrathi(head,textures.wing)
 const pieces=parts(style,cast[name]?name:'Park'),models=pieces.map(m=>m.clone())
 head.add(...models)
 if(name==='Sparks'){
  const cap=group(head,0,.144,0)
  const crown=tube(cap,0x203f9f,0,.039,0,.087,.096,.073,48)
  crown.rotation.x=0;crown.scale.z=1.27
  const badge=tube(cap,0x101427,0,.033,0,.094,.097,.045,48)
  badge.rotation.x=0;badge.scale.z=1.25
  const peak=new T.Mesh(new T.SphereGeometry(1,36,12),new T.MeshStandardMaterial({color:0x193d89}))
  peak.position.set(0,.002,-.092);peak.scale.set(.097,.006,.071);peak.rotation.x=-.1;cap.add(peak)
  for(const [x,c] of [[.013,0xe5e4d7],[0,0xc32519],[-.013,0xffc448]])
   tube(cap,c,x,.033,-.123+x*.1,.014,.014,.006,24)
  batch(cap)
 }
 const teeth=models[0].getObjectByName('upper teeth'),rest=teeth.position.y
 const phase=[...name].reduce((s,c)=>s+c.charCodeAt(0),0)
 return {head,hair:models.at(-1),blink(time,mouth){
  const t=(time+phase*.131)%(3.2+phase%13*.12)
  // Lids snap shut and open more slowly, and follow the eyes down a little.
  const look=glance(time,phase,mouth)
  pieces.gaze.value.set(look.x,look.y)
  const amount=Math.max(T.MathUtils.smoothstep(t,0,.066)*(1-T.MathUtils.smoothstep(t,.078,.2)),T.MathUtils.clamp(-look.y*.06,0,.1)+(mouth?.11:.05))
  const face=models[0].morphTargetInfluences,jaw=mouth?.jaw??0
  face[0]=models[2].morphTargetInfluences[0]=amount
  face[1]=jaw
  face[2]=mouth?.round??0
  // Brows punctuate speech; otherwise they drift with attention.
  const drift=Math.sin(time*.31+phase)*Math.sin(time*.47+phase*1.7)
  face[3]=mouth?.12+.75*Math.max(0,Math.sin(time*2.3+phase)*Math.sin(time*.9+phase))+.2*jaw:.34*Math.max(0,drift)
  face[4]=mouth?.05+.12*Math.max(0,-drift):.22+.3*Math.max(0,-drift)
  teeth.position.y=rest+.004*(1-T.MathUtils.smoothstep(jaw,0,.4))-.0018*T.MathUtils.smoothstep(jaw,.2,.7)+.002*(mouth?.round??0)
 }}
}
// Eyes hold still, then jump: a new target every half second to two seconds,
// reached in about 40 ms. Speech keeps them closer to the listener.
function glance(time,phase,mouth){
 const noise=n=>{const x=Math.sin(n*91.7+phase*3.3)*43758.5453;return x-Math.floor(x)}
 const at=n=>{
  const wide=mouth?.45:1
  return {x:(noise(n)-.5)*3.9*wide,y:((noise(n+.37)-.5)*2-.3)*wide}
 }
 // Uneven holds: warp the clock instead of keeping any state.
 const s=time*.95+.34*Math.sin(time*1.7+phase)+phase,n=Math.floor(s),a=at(n-1),b=at(n)
 const k=T.MathUtils.smoothstep(s-n,0,.045)
 return {x:a.x+(b.x-a.x)*k+.09*Math.sin(time*7+phase),y:a.y+(b.y-a.y)*k}
}
