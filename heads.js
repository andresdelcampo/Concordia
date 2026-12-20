import * as T from 'three'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import packed from './Heads.bin'
import portraits from './Portraits.bin'
import {group,batch,tube} from './models.js'
import {kilrathi} from './kilrathi.js'
import {complexion,cornea} from './crew-materials.js'
import {groom} from './groom.js'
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
  if(key==='face')geo.morphAttributes.position.push(...mouthPoses(geo,measurements[name]))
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
 cornea(pieces[1].material,{cx:features.cx,eye:features.eye,mm:features.mm,eyeHeight})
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
 const teeth=new T.Mesh(new T.SphereGeometry(1,32,12),new T.MeshBasicMaterial({color:0x997d6b}))
 teeth.name='upper teeth'
 teeth.scale.set(features.mouthWidth*.0008,.003,.008)
 teeth.position.set(0,features.lipHeight*.001+.0007,pieces[0].geometry.attributes.position.getZ(701)+.015)
 pieces[0].add(teeth)
 occlusion(pieces[0].geometry,hair.geometry)
 assets.set(style,pieces)
 return pieces
}
export function character(parent,name){
 const head=group(parent),style=profile(name)
 head.name=name
 if(name==='Hobbes')return kilrathi(head,textures.wing)
 const models=parts(style,cast[name]?name:'Park').map(m=>m.clone())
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
  const amount=T.MathUtils.smoothstep(t,0,.066)*(1-T.MathUtils.smoothstep(t,.078,.18))
  models[0].morphTargetInfluences[0]=models[2].morphTargetInfluences[0]=amount
  models[0].morphTargetInfluences[1]=mouth?.jaw??0
  models[0].morphTargetInfluences[2]=mouth?.round??0
  teeth.position.y=rest+.004*(1-T.MathUtils.smoothstep(mouth?.jaw??0,0,.4))+.002*(mouth?.round??0)
 }}
}
