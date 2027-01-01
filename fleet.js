import * as T from 'three'
import {inflateSync} from 'three/addons/libs/fflate.module.js'
import packed from './Concordia.bin'
import {group,glow} from './models.js'
import {panelize} from './surfaces.js'
import {batter,marks} from './wrecks.js'
import {separate} from './zfight.js'
import zfight from './zfight-data.js'

function unpack(){
 const bytes=inflateSync(packed),data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 // The second entry covers the aft engine pods. They wear the hull green, since a
 // paler shade there turns tan under the warm suns.
 const palette=[0x52753e,0x52753e,0x59638c,0x343d50,0x919bb0,0x204cc2].map(c=>new T.Color(c))
 const count=data.getUint32(0,true)
 let offset=4
 function read(size,lit){
  const pos=new Float32Array(size*3),normal=new Int8Array(size*3),rgb=new Uint8Array(size*3)
  for(let i=0;i<pos.length;i+=3,offset+=10){
   const c=palette[bytes[offset+9]]
   for(let j=0;j<3;j++){
    pos[i+j]=data.getInt16(offset+2*j,true)/128
    normal[i+j]=data.getInt8(offset+6+j)
    rgb[i+j]=Math.round(255*(j===0?c.r:j===1?c.g:c.b))
   }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  if(lit){
   geo.setAttribute('normal',new T.BufferAttribute(normal,3,true))
   geo.setAttribute('color',new T.BufferAttribute(rgb,3,true))
  }
  return geo
 }
 return [read(count,true),read((bytes.length-offset)/10,false)]
}

// Project markings onto the curved deck itself, including the sloped forks.
function paint(material,registry){
 const panelShader=material.onBeforeCompile
 const canvas=document.createElement('canvas')
 canvas.width=512;canvas.height=256
 const ink=canvas.getContext('2d')
 ink.fillStyle='white';ink.font='900 235px Arial';ink.textAlign='center'
 ink.fillText(registry,256,210)
 const number=new T.CanvasTexture(canvas)
 number.anisotropy=8
 material.onBeforeCompile=shader=>{
  panelShader(shader)
  shader.uniforms.registry={value:number}
  shader.vertexShader='varying vec3 shipPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshipPos=position;')
  shader.fragmentShader='varying vec3 shipPos; uniform sampler2D registry;\n'+shader.fragmentShader.replace('vec3 armor=',`
   float x=abs(shipPos.x), z=-shipPos.z, lane=abs(x-22.5);
   vec3 deckLight=vec3(0.);
   if(shipPos.y>0.0 && z>169.0 && x>17.0){
    diffuseColor.rgb=mix(vec3(.64,.043,.012),vec3(1.,.57,.026),step(.5,fract((z-x*.72)/10.)));
    deckLight=.10*diffuseColor.rgb;
   }else if(shipPos.y>2.0 && shipPos.y<8.1 && z>-49. && z<169. && lane<6.4){
    diffuseColor.rgb=vec3(.17,.20,.55);
    if(lane>5.7)diffuseColor.rgb=vec3(.022,.031,.064);
    if(lane<.85 || (lane>4.9 && lane<5.15))diffuseColor.rgb=vec3(1.,.64,.033);
    if(lane>3.2 && lane<4.4 && mod(z,14.)<.48)diffuseColor.rgb=vec3(.85);
    deckLight=.14*diffuseColor.rgb;
    float lamp=length(vec2(lane-5.3,mod(z+2.,8.)-4.));
    vec3 bulb=mod(z+2.,24.)<8.?vec3(1.,.86,.6):vec3(1.,.025,.006);
    deckLight+=bulb*(3.*exp(-lamp*6.)+.24*exp(-lamp*1.6));
   }
   if(x<15. && z>134. && z<150. && shipPos.y>4.){
    float mask=texture2D(registry,vec2(.5-shipPos.x/30.,(150.-z)/16.)).a;
    deckLight+=vec3(.47)*mask;
   }
   vec3 armor=`).replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=deckLight+diffuseColor.rgb*.045;')
 }
}

// Sister ships of the class share the hull and wear their own number.
export function flagship(parent,registry='65'){
 const g=group(parent),mounts=[],blink=[]
 const [body,glass]=unpack()
 const hull=new T.Mesh(body,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}))
 hull.castShadow=hull.receiveShadow=true
 g.add(hull,new T.Mesh(glass,new T.MeshBasicMaterial({color:new T.Color(3,2,1),side:T.DoubleSide})))
 panelize(g,83)
 paint(hull.material,registry)
 separate(hull,zfight.concordia)
 const wear=marks()
 batter(hull.material,wear,480)
 for(const side of [-1,1]){
  for(let i=0;i<6;i++)mounts.push([side*31.75,23.2-i*10.295,217.75+i*.065])
  for(const [x,y,z] of [[74,-5,161],[31,39,204],[23,2,-211],[45,1,-127]])
   blink.push(glow(g,x*side,y,z,8,0xff2610))
  glow(g,22.5*side,10,47,19,0x457aff)

 }
 // The plumes attach in main.js, after the hangar clips the hull materials.
 return {g,hull,wear,engines:[],mounts,blink}
}
