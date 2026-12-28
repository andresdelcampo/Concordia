import * as T from 'three'
import {kps,screenGroup} from './campaign.js'
import {raiders} from './warband.js'
import {traffic as sectorTraffic} from './traffic.js'
import {limpSpeed} from './approach.js'
import {traffic} from './instruments.js'
import {seats} from './seats.js'
import {fighterDisplay} from './displays.js'
import {destinationOf} from './missions.js'
import {cockpitView,solid,seated} from './cockpit-view.js'
import {scope,profile,green,gold,blue,red,type,circle,line} from './instruments.js'

// WC2 canopy pictures from the private folder, when present.
const [twin,split]=typeof WC2_CANOPY==='undefined'?[null,null]:WC2_CANOPY
// Coordinates stay in the supplied images' native pixel space. Each window
// cuts through to WebGL, including the small side panes and overhead glass.
const frames=[
 [twin,640,400,0,0,119,[
 'M0 48L78 69 0 143Z M640 48L562 69 640 143Z',
 'M12 184L148 50 185 50 192 56 448 56 455 50 493 50 628 184 478 184 473 188 167 188 162 184Z'
 ],[206,264,36],[0,194,149,140],[491,194,149,140],[[278,26,84,12],[278,38,84,12]]],
 [split,300,200,0,0,59,[
 'M0 0H32L43 26 0 46Z M300 0H269L257 26 300 46Z',
 'M64 0H238L234 23 Q150 -1 68 22Z',
 'M0 67 Q150 -23 300 67 L300 122 286 122 231 103 210 103 Q150 64 91 103 L69 103 13 122 0 122Z M103 103 Q150 78 197 103Z'
 ],[149,133,18],[0,132,68,67],[232,132,68,67],[[33,122,31,6],[237,122,31,6]]]
]
function cutout([src,w,h,x,y,axis,windows]){
 const img=new Image(),layer=document.createElement('canvas')
 layer.width=w;layer.height=h
 if(!src)return layer
 img.onload=()=>{
  const c=layer.getContext('2d')
  c.translate(-x,-y);c.drawImage(img,0,0)
  c.globalCompositeOperation='destination-out'
  for(const path of windows)c.fill(new Path2D(path))
  if(src===split){
   // The hot reflection across the lower arch belongs to the source scene.
   c.globalCompositeOperation='source-over'
   for(const [h,color] of [[63,'#181932'],[65,'#6671ac'],[67,'#292e5c']]){
    c.strokeStyle=color;c.lineWidth=1.6
    c.stroke(new Path2D('M92 103 Q150 '+h+' 209 103'))
   }
  }
  layer.ready=true
 }
 img.src=src
 return layer
}
export function pilotView(){
 const glass=document.createElement('canvas'),c=glass.getContext('2d')
 glass.id='canopy';glass.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
 document.getElementById('world').after(glass)
 const layers=frames.map(cutout)
 const originals=WC2_COCKPITS
 for(const cockpit of Object.values(originals)){
  cockpit.views=cockpit.views.map(url=>{
   const img=new Image()
   img.onload=()=>{img.ready=true}
   img.src=url
   return img
  })
 }
 const layouts=[
  [[103,133],[0,98,75,168],[245,98,320,168],[104,16],[201,16],[135,11,184,14]],
  [[159,132],[0,132,72,199],[248,132,320,199],[256,122],[57,122],[201,126,231,138]],
  [[92,137],null,[122,98,197,164],[156,168],[156,177],[51,168,67,197]],
  null,
  [[159,133],[5,133,76,196],[242,133,312,196],[276,121],[38,121],[193,120,223,148]],
  [[159,124],[56,91,129,156],[189,91,262,156],[234,81],[88,81],[230,171,260,183]]
 ]
 let direction=0,stamp='',classic=false,interior=null,showing=false
 const cabins=[]
 glass.hidden=true
 glass.width=1600;glass.height=1000
 // Navigation cross and target brackets, over half extents of the view.
 function symbols(camera,s,craft,index,msg,halfW,halfH,fine=1){
  const a=craft[index]
  function mark(point,color,nav=false){
   const p=new T.Vector3(point.x,point.y,point.z).project(camera)
   if(Math.abs(p.x)>1||Math.abs(p.y)>1||Math.abs(p.z)>1)return
   const x=halfW*(p.x+1),y=halfH*(1-p.y)
   if(nav){line(c,x-4,y,x+4,y,color,.6*fine);line(c,x,y-4,x,y+4,color,.6*fine);return}
   for(const d of [-1,1]){
    line(c,x+d*4,y-4,x+d*4,y+4,color,.55*fine)
    for(const j of [-1,1])line(c,x+d*4,y+j*4,x+d*(point.locked?0:2),y+j*4,color,.55*fine)
   }
  }
  // The nav cross marks this fighter's own destination, never the carrier's helm.
  const goal=destinationOf(s,a)
  if(goal.point!==s)mark({x:goal.point.x,y:goal.point.kind==='relay'&&!goal.point.y?115:goal.point.y,z:goal.point.z},'#fff',true)
  if(a.mode==='patrol'||a.mode==='return'){
   for(const b of [s,...craft])if(b!==a&&b.mode!=='bay'&&b.mode!=='away')mark(b,msg?.name===b.pilot?.callsign&&msg?'#fff':b.hostile?red:blue)
  }
 }
 // The 3D cockpit keeps its own proportions, so the canvas only carries the
 // projected gunsight, drawn square and at the resolution of the display.
 function modern(camera,s,craft,wing,index,time){
  const a=craft[index],model=wing[index],w=innerWidth,h=innerHeight
  // Reuse the cabins prepared at startup, including across wing changes.
  const cabin=cabins[a.type]??=cockpitView(a.type)
  if(cabin!==interior){interior=cabin;interior.reset()}
  showing=true;model.visible=false
  const ratio=Math.min(2,devicePixelRatio),key=[w,h,ratio].join('x')
  if(stamp!==key){
   stamp=key
   glass.width=w*ratio;glass.height=h*ratio
   Object.assign(glass.style,{width:w+'px',height:h+'px',left:0,top:0,boxShadow:''})
  }
  glass.hidden=false
  const seat=new T.Vector3(0,seats[a.type][1]+.19,seats[a.type][0]).applyQuaternion(model.quaternion).add(model.position)
  const axis=interior.aim(camera,model,seat,direction,a,w/h)
  // Leave out the canopy and ladder of this fighter around the pilot's head.
  camera.near=.28
  camera.setViewOffset(w,h,0,h*(.5-axis/200),w,h)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  const msg=traffic(s,craft,time)
  interior.update(camera,s,craft,wing,index,time,msg)
  const k=glass.height/200,half=100*w/h
  c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,2*half,200)
  if(axis>interior.axis+1)return
  c.save();c.shadowColor=green;c.shadowBlur=k*1.2
  // Markers belong to the view outside, never to the panels in front of it.
  c.save();c.beginPath()
  for(const [x,y] of interior.window)c.lineTo(half+x-160,y)
  c.clip();symbols(camera,s,craft,index,msg,half,100,.6);c.restore()
  circle(c,half,axis,5,green,.28);circle(c,half,axis,.45,green,.1,true)
  for(const d of [-1,1])line(c,half+d*3.4,axis,half+d*8,axis,green,.28)
  line(c,half,axis+3.4,half,axis+6.6,green,.28)
  c.restore()
 }
 function frame(camera,s,craft,wing,index,time){
  const a=craft[index],model=wing[index],id=a.type
  // The classic picture needs the WC2 cockpit art; without it the 3D cockpit stays.
  if(solid(id)&&!(classic&&originals[id]))return modern(camera,s,craft,wing,index,time)
  if(glass.width!==1600||glass.height!==1000){glass.width=1600;glass.height=1000;stamp=''}
  showing=false
  const source=originals[id],image=source?.views[direction]
  const native=image?.ready?source:null,g=native?.gauges
  const [radar,left,right]=g?[g.radarCenter,g.leftVDU,g.rightVDU]:layouts[id]
  const scale=classic?Math.max(1,Math.floor(Math.min(innerWidth/320,innerHeight/200))):0
  const w=scale?320*scale:innerWidth,h=scale?200*scale:innerHeight
  glass.style.width=w+'px';glass.style.height=h+'px'
  glass.style.left=(innerWidth-w)/2+'px';glass.style.top=(innerHeight-h)/2+'px'
  glass.style.boxShadow=scale?'0 0 0 100vmax black':''
  const axis=direction?100:[59,59,68,0,66,47][id]
  glass.hidden=false;model.visible=false
  camera.position.copy(model.position).add(new T.Vector3(0,seats[id][1]+.19,seats[id][0]).applyQuaternion(model.quaternion))
  camera.quaternion.copy(model.quaternion)
  camera.rotateY([0,Math.PI/2,-Math.PI/2,Math.PI][direction])
  camera.fov=65;camera.near=.04
  camera.setViewOffset(w,h,(w-innerWidth)/2,(h-innerHeight)/2+h*(.5-axis/200),innerWidth,innerHeight)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  const layer=native?image:layers[[0,1,null,0,1,0][id]]
  const key=[id,index,direction,classic,!!native,layers[0].ready,layer?.ready,Math.floor(time*24)].join('/')
  if(stamp===key)return
  stamp=key
  c.setTransform(5,0,0,5,0,0);c.clearRect(0,0,320,200)
  const rect=(x,y,w,h,color='#040d10')=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  const accent=['#b59671','#797ebc','#8997a2',null,'#558969','#b46742'][id]
  if(direction){
   if(native){c.imageSmoothingEnabled=false;c.drawImage(image,0,0);return}
   rect(0,0,320,8,accent);rect(0,182,320,18,accent)
   for(const x of [18,302])line(c,x,0,x+(x<160?-16:16),185,accent,10)
   rect(100,183,120,16)
   type(c,160,194,['','PORT','STARBOARD','AFT'][direction]+' / '+a.pilot.callsign,6,green,112,'center')
   return
  }
  if(layer?.ready){
   c.imageSmoothingEnabled=false
   c.drawImage(layer,0,0,320,200)
  }
  if(!native&&(id===2||!layer?.ready)){
   // Standalone fallback when the external WC2 files are unavailable.
   for(const r of [147,87])for(const [width,ink] of [[8,'#11151b'],[5,'#767b81'],[1,'#c7c4c0']]){
    c.beginPath();c.ellipse(160,131,r,r*.86,0,Math.PI,2*Math.PI)
    c.lineWidth=width;c.strokeStyle=ink;c.stroke()
   }
   rect(0,98,320,102,'#343842')
   rect(48,96,224,104,'#55575a')
   rect(100,166,120,34)
   type(c,135,173,'SET',6,gold);type(c,135,182,'KPS',6,gold)
  }
  const msg=traffic(s,craft,time),mate=craft[index^1]
  symbols(camera,s,craft,index,msg,160,100)
  circle(c,160,axis,5,green,.45)
  for(const d of [-1,1])line(c,160+d*3,axis,160+d*8,axis,green,.5)
  const [rx,ry]=radar
  c.save();c.translate(rx+.5,ry+.5);circle(c,0,0,19,'#030803',1,true);c.scale(.181,.181)
  scope(c,0,0,100,a,[s,...craft,...screenGroup(s),...sectorTraffic(s).filter(a=>!a.gone),...raiders(s)],1200);c.restore()
  const speed=Math.hypot(a.vx-s.vx,a.vy,a.vz-s.vz)
  function readout(x,y,w,h,text,color=green){
   rect(x,y,w,h,'#030606')
   type(c,x+w/2,y+h*.81,text,h*.86,color,w-1,'center')
  }
  const level=(x,y,w,h,fraction,vertical=false)=>{
   rect(x,y,w,h,'#30150e')
   for(let j=0;j<10;j++){
    const ink=j/10<fraction?(j>7?'#ff8b21':'#f9d947'):'#682320'
    if(vertical)rect(x+w*j/10,y+h*(1-fraction),w*.08,h*fraction,ink)
    else rect(x+w*j/10,y,w*.085,h,ink)
   }
  }
  const fuelLeft=(a.fuel??100)/100,hull=a.frame.condition/100
  const auto=a.mode==='patrol'&&!a.fault?'#aaff41':'#70533a'
  const eject=hull<.45?'#ff5135':'#703b2c'
  const limit=kps(a.mode==='bay'?0:a.fault?limpSpeed[+(a.mode==='return')]:a.patrolSpeed)
  // The Ferret stick sits to the right of the pilot's knees.
  const hand=layers[0]
  if((native||id===2)&&hand.ready&&seated(a)){
    c.save();c.imageSmoothingEnabled=false
    c.translate(id===2?251:165,200)
    c.rotate((a.bank??0)*.003)
    if(id===2)c.scale(.92,.9)
    c.translate(-165,-200+a.pitch*.04)
    // Trace the thumb and stick cap separately above the grip. The source
    // dashboard is visible in the two-pixel notch between them.
    c.clip(new Path2D(
     'M144 157H145V156H146V155H150V156H151V157H152V156H153V155H157V156H158V157H159V158'+
     'H164V159H165V160H166V161H167V163H168V164H169V165H170V166H171V169H172'+
     'L171 176 167 181 174 186 191 200 153 200 149 194 152 188 146 181 145 171 144 171V169H145V164H144Z'))
    c.drawImage(hand,0,0,320,200);c.restore()
  }
  if(native){
   for(const [key,n] of [['setSpeed',limit],['kps',kps(speed)]]){
    const [x,y]=g[key]
    readout(x,y,16,6,String(n).padStart(3,'0'))
   }
   for(const [key,box] of Object.entries(native.bars)){
    if(!box)continue
    const [x,y,r,b]=box,w=r-x+1,h=b-y+1
    // Sabre gun coordinates encompass the dial. Keep its radar unobstructed.
    if(key==='guns'&&id===1){
     for(const x of [127,190])rect(x,109,3,43)
     continue
    }
    const value=key==='fuel'?fuelLeft:key==='guns'?a.gunPower:key.startsWith('shield')?a.shields:hull
    if(value==null){rect(x,y,w,h,'#10151a');continue}
    const vertical=h>w
    rect(x,y,w,h,'#3b1a14')
    rect(x,y+(vertical?h*(1-value):0),vertical?w:w*value,vertical?h*value:h,key==='fuel'?gold:key.startsWith('shield')?blue:green)
    for(let i=3;i<(vertical?h:w);i+=4)rect(x+(vertical?0:i),y+(vertical?i:0),vertical?w:.5,vertical?.5:h,'#020a0b88')
   }
   for(const [key,on,color] of [['autoLamp',a.mode==='patrol'&&!a.fault,green],['ejectLamp',hull<.45,red],['lockLamp',a.locked,gold]]){
    const pos=g[key]
    if(!pos||!on)continue
    const [x,y]=pos
    if(id===2&&key==='ejectLamp'){
     for(const u of [56,256])rect(u,129,7,27,'#ff401e99')
    }else{
     const label=key.slice(0,-4),width=key==='ejectLamp'?23:19
     readout(x,y,width,6,label,color)
    }
   }
  }else if(id===0||id===5){
   level(95,13,40,6,fuelLeft)
   readout(138,12,43,6.5,'SET '+limit);readout(138,18.5,43,6.5,'KPS '+kps(speed))
   level(184,13,41,6,hull);readout(184,20,41,5,'ARMOR',gold)
   readout(143,112,32,10,'AUTO',auto)
   readout(128,122,61,6,'LOCK    EJECT    LOCK',eject)
   rect(196,115,43,36)
   profileSmall(217,133,33)
  }else if(id===1||id===4){
   readout(32,121,37,8,'KPS '+kps(speed));readout(247,121,37,8,'SET '+limit)
   readout(74,105,47,8,'LOCK   EJECT',eject);readout(190,105,56,8,'EJECT   AUTO',auto)
   rect(134,106,38,5);level(135,107,36,3,hull)
   rect(77,117,43,36);profileSmall(98,135,33)
   level(201,125,39,16,fuelLeft,true)
   readout(200,143,39,9,'HULL '+a.frame.condition+'%')
  }else if(id===2){
   readout(155,167,23,7,limit);readout(155,176,23,7,kps(speed))
   level(51,168,17,30,fuelLeft,true);level(74,168,17,30,hull,true)
   readout(73,162,20,5,'HULL',gold)
   for(const x of [98,202])readout(x,102,19,6,'AUTO',auto)
   readout(83,112,19,6,'LOCK',a.locked?red:'#753823')
   for(const x of [56,256]){
    rect(x,129,7,28,'#36100b')
    for(let i=0;i<5;i++)type(c,x+3.5,134+i*5,'EJECT'[i],5,eject,6,'center')
   }
   rect(201,112,49,47)
   type(c,225,119,'AIRFRAME',5,blue,44,'center')
   profileSmall(226,136,30)
   readout(202,151,47,7,'HULL '+a.frame.condition+'%')
  }
  function profileSmall(x,y,w){
   c.save();c.translate(x,y);c.scale(w/220,w/220)
   profile(c,a,model,0,0,210);c.restore()
  }
  function panel(bounds,nav){
   const [u,v,r,b]=bounds
   if(!native)rect(u-2,v-2,r-u+4,b-v+4,'#0e171c')
   c.save();c.translate(u,v);c.scale((r-u+1)/300,(b-v+1)/270)
   fighterDisplay(c,a,mate,s,model,nav,!left,msg,time)
   c.restore()
  }
  if(left)panel(left,false)
  panel(right,true)
 }
 return {frame,toggle(){classic=!classic},hide(){glass.hidden=true;showing=false},get interior(){return showing?interior:null},cycle(){direction=(direction+1)%4},reset(){direction=0;interior?.reset()}}
}
