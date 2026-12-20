import * as T from 'three'
import {bust,studio} from './officers.js'
import {signal} from './command-watch.js'
import {createCommVideo,onAir,articulation} from './comm-video.js'
import {phrase,speaker,messages,onRadio,echo} from './comms.js'
import {types} from './campaign.js'
import {names} from './patrol.js'

export const green='#69fc95',gold='#ffd379',blue='#6ddff5',white='#defdef',red='#ff6451'
export function type(c,x,y,str,size=20,color=green,width=800,align='left'){
 c.font='bold '+size+'px Consolas, monospace'
 c.textAlign=align;c.fillStyle=color;c.fillText(String(str).toUpperCase(),x,y,width)
}
export function line(c,x,y,u,v,color,width=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
export function circle(c,x,y,r,color,width=1,fill=false){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2)
 if(fill){c.fillStyle=color;c.fill()}else{c.strokeStyle=color;c.lineWidth=width;c.stroke()}
}
export const callsign=f=>names[f.i>>1]+' '+(1+f.i%2)
const diagrams=new Map()
// Generate orthographic relief maps once from the same fighter vertices used in flight.
function schematic(model){
 if(diagrams.has(model.name))return diagrams.get(model.name)
 const canvas=document.createElement('canvas'),n=256
 canvas.width=canvas.height=n
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 const root=model.children[0],scale=219/model.userData.length
 const depth=new Float32Array(n*n).fill(-1000)
 for(const mesh of root.children){
  const {attributes,index}=mesh.geometry,p=attributes.position.array
  const xy=new Float32Array(p.length)
  for(let k=0;k<p.length;k+=3){
   xy[k]=128+(p[k]+root.position.x)*scale
   xy[k+1]=128+(p[k+2]+root.position.z)*scale
   xy[k+2]=p[k+1]*scale
  }
  for(let j=0;j<index.count;j+=3){
   const a=3*index.array[j],b=3*index.array[j+1],d=3*index.array[j+2]
   const x=xy[a],y=xy[a+1],u=xy[b]-x,v=xy[b+1]-y,m=xy[d]-x,l=xy[d+1]-y
   const det=u*l-v*m
   if(Math.abs(det)<.001)continue
   const endX=Math.min(255,Math.max(x,x+u,x+m)),endY=Math.min(255,Math.max(y,y+v,y+l))
   for(let r=Math.max(0,Math.ceil(Math.min(y,y+v,y+l)));r<=endY;r++)
    for(let q=Math.max(0,Math.ceil(Math.min(x,x+u,x+m)));q<=endX;q++){
     const i=((q-x)*l-(r-y)*m)/det,k=(u*(r-y)-v*(q-x))/det
     if(i<0||k<0||i+k>1)continue
     depth[r*n+q]=Math.max(depth[r*n+q],xy[a+2]*(1-i-k)+xy[b+2]*i+xy[d+2]*k)
    }
  }
 }
 const pixels=ctx.createImageData(n,n)
 for(let j=0;j<depth.length;j++){
  const z=depth[j]
  if(z===-1000)continue
  const gradient=Math.max(...[-1,1,-n,n].map(d=>Math.abs(z-depth[j+d])))
  const k=gradient>3?1:Math.min(.88,.25+gradient*.33+(j%8===0?.14:0))
  pixels.data.set([105*k,255*k,157*k,255],j*4)
 }
 ctx.putImageData(pixels,0,0);diagrams.set(model.name,canvas)
 return canvas
}
export function profile(c,f,model,x,y,size){
 c.save();c.translate(x,y);c.scale(size/220,size/220)
 for(let j=-4;j<=4;j++){
  line(c,-108,j*24,108,j*24,'#124133')
  line(c,j*24,-108,j*24,108,'#124133')
 }
 c.drawImage(schematic(model),-110,-110,220,220)
 for(const d of [-1,1])for(const v of [-1,1]){
  line(c,d*106,v*106,d*87,v*106,green,2);line(c,d*106,v*106,d*106,v*87,green,2)
 }
 if(f.fault){
  circle(c,0,67,25,'#f9262255',1,true);circle(c,0,67,25,red,3)
  line(c,20,78,94,92,red,3)
 }
 c.restore()
}
export function scope(c,x,y,r,origin,targets,range=600){
 c.save();c.translate(x,y)
 circle(c,0,0,r,'#02110f',1,true)
 for(const radius of [1,.95,.6,.23])circle(c,0,0,r*radius,radius===1?green:'#298f69',1.8)
 for(let j=0;j<60;j++){
  const a=j*Math.PI/30,b=Math.sin(a)*r,d=Math.cos(a)*r
  const k=(j+7)%15===0?.23:j%5===0?.81:.91
  line(c,b*k,d*k,b*.95,d*.95,'#398b68',1.7)
 }
 for(const a of targets){
  if(a===origin||a.mode==='bay'||a.mode==='away')continue
  const dx=a.x-origin.x,dz=a.z-origin.z,h=origin.h*Math.PI/180
  const dy=a.y-origin.y,p=origin.pitch*Math.PI/180,b=(origin.bank??0)*Math.PI/180
  const forward=dx*Math.sin(h)-dz*Math.cos(h),right=dx*Math.cos(h)+dz*Math.sin(h)
  const up=dy*Math.cos(p)-forward*Math.sin(p),depth=forward*Math.cos(p)+dy*Math.sin(p)
  const lateral=Math.hypot(right,up),dist=Math.hypot(lateral,depth)
  if(a.tag&&dist>range)continue
  const radius=r*.91*Math.atan2(lateral,depth)/Math.PI
  const angle=Math.atan2(up,right)-b
  const u=radius*Math.cos(angle),v=-radius*Math.sin(angle)
  const capital=a.kind!=='fighter'
  const col=a.hostile?(capital?'#ff8b23':red):a.kind==='carrier'&&a.id===origin.home?'#fff':capital?'#aab0ba':'#479aff'
  c.globalAlpha=Math.max(.35,1-dist/range*.65)
  circle(c,u,v,5,col,1,true);circle(c,u,v,7,col,1)
  if(a.fault&&!a.hostile)circle(c,u,v,12,'#ffec22',2)
  c.globalAlpha=1
 }
 type(c,0,6,'+',22,white,20,'center')
 c.restore()
}

const NOBODY={pilot:{}}
// The ALS countdown runs five seconds, to its "mark".
const lasts=type=>type==='engaged'?5.2:4
export function traffic(s,craft,t){
 const live=onAir()
 if(live&&!['Costa','Park','Shaw','Iqbal','Sparks'].includes(live.name))
  return {...live,a:craft.find(f=>f.pilot.callsign===live.name)}
 const log=s.ops.history
 const event=log.findLast(e=>messages[e.type]&&onRadio(e.type,craft.find(f=>f.id===e.id)??NOBODY)&&!['boarding','canopy','departed','final','inspection'].includes(e.type)&&t-e.tick/60<lasts(e.type)&&!echo(log,e,craft))
 const line=signal(s,t*60)
 if(line&&!event&&(['14th Fleet','Flight'].includes(line.channel)||['Angel','Major Edmond'].includes(line.by))){
  return {name:line.by,text:line.said??line.text,a:craft.find(f=>f.pilot.callsign===line.by),since:t-line.air/60}
 }
 const a=event&&craft.find(f=>f.id===event.id)
 return a?{name:speaker(event.type,a),text:phrase(event.type,a,event.relay),a,since:t-event.tick/60}:null
}
// Render a low resolution video feed from the same head meshes as the bridge.
let video,comm
const rooms={Edmond:'bridge',Angel:'command',Tolwyn:'office'}
const faces=new Map()
export function connectPortraits(renderer){video=renderer}
// When the private WC2 video is unavailable, use the matching 3D model.
export function feed(c,x,y,w,h,name,t=0,msg=null){
 comm??=createCommVideo()??false
 const who=name.replace('Major ','')
 if(comm&&comm.has(who)){
  const since=msg?.since??0
  const signal=msg?Math.max(0,Math.min(1,since/.18,((msg.duration??4)-since)/.15)):1
  const shot=comm.draw({name:who,room:rooms[who]??types[msg?.a?.type]?.toLowerCase()??'rapier',t,talk:msg?.talk,since,signal})
  // The art decodes on first use. The 3D portrait covers that moment.
  if(shot){c.drawImage(shot,x,y,w,h);return true}
 }
 return false
}
// Both the personnel files and the radio fallback use the ship renderer.
// Retain one target per resolution and share geometry across the two views.
const portraits=new Map(),targets=new Map()
let room
const lens=new T.PerspectiveCamera(32,1,.01,4)
function renderPortrait(name,angle,helmet,size,zoom=1,mouth){
 const scene=room??=studio()
 if(!portraits.has(name)){
  const model=new T.Group()
  portraits.set(name,{model,pose:bust(model,name)})
 }
 const width=size===512?640:size
 if(!targets.has(size)){
  const target=new T.WebGLRenderTarget(width,size,{samples:4})
  target.texture.colorSpace=T.SRGBColorSpace
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=size
  targets.set(size,{target,canvas,pixels:new Uint8Array(width*size*4)})
 }
 const {model,pose}=portraits.get(name),{target,canvas,pixels}=targets.get(size)
 scene.add(model);pose(1,helmet,mouth)
 // Back up as we zoom to match the long-lens portrait perspective.
 const close=Math.min(1,(zoom-1)*1.6),distance=.73+close*1.03
 lens.zoom=zoom*.945*(distance-.09)/.64;lens.aspect=width/size;lens.updateProjectionMatrix()
 lens.position.set(distance*Math.sin(angle),.086,-distance*Math.cos(angle))
 lens.lookAt(0,.028+.052*close,0)
 const previous=video.getRenderTarget()
 video.setRenderTarget(target);video.render(scene,lens)
 video.readRenderTargetPixels(target,0,0,width,size,pixels)
 video.setRenderTarget(previous);scene.remove(model)
 canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),width,size),0,0)
 return canvas
}
export function crewPhoto(c,x,name,angle,helmet,zoom){
 const frame=renderPortrait(name,angle,helmet,512,zoom)
 c.save();c.translate(x,384);c.scale(1,-1);c.drawImage(frame,0,0,480,384);c.restore()
}
export function portrait(c,x,y,size,name,t,msg){
 if(!video||feed(c,x,y,size*1.11,size,name,t,msg))return
 const mouth=msg?.talk?articulation(msg):null
 const key=mouth?Math.floor(msg.since*25):null
 const out=faces.get(name)??document.createElement('canvas')
 if(!faces.has(name)||out.exposure!==key||out.talk!==msg?.talk){
  const frame=renderPortrait(name.replace('Major ',''),-.28,true,128,1,mouth)
  if(!faces.has(name))out.width=out.height=128
  out.getContext('2d').drawImage(frame,0,0)
  out.exposure=key;out.talk=msg?.talk
  faces.set(name,out)
 }
 c.save();c.translate(x,y+size);c.scale(1,-1);c.drawImage(faces.get(name),0,0,size,size);c.restore()
}
