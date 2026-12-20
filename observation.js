import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// Concordia's Forward Observation Deck, after the Wing Commander II lounge:
// green ribbed glazing, two crystal chandeliers, a leather sofa and a grand
// piano. Built in metres facing -z, then scaled to the hull like the bridge.
const W=7.2,D=13,H=4.3,sill=.55
function canvasTexture(w,h,paint,repeat=[1,1]){
 const c=document.createElement('canvas');c.width=w;c.height=h
 paint(c.getContext('2d'),w,h)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...repeat);return t
}
let seed=5
const rand=()=>(seed=seed*16807%2147483647)/2147483647
// Fine carpet pile with a darker woven border pattern.
const carpet=canvasTexture(512,512,(c,w,h)=>{
 c.fillStyle='#1f4714';c.fillRect(0,0,w,h)
 const img=c.getImageData(0,0,w,h)
 for(let i=0;i<img.data.length;i+=4){const n=(rand()-.5)*26;img.data[i]+=n*.6;img.data[i+1]+=n;img.data[i+2]+=n*.4}
 c.putImageData(img,0,0)
 c.strokeStyle='rgba(10,30,6,.35)';c.lineWidth=3
 for(let k=0;k<4;k++){c.strokeRect(64+k*8,64+k*8,w-128-k*16,h-128-k*16)}
 c.fillStyle='rgba(120,160,60,.07)'
 for(let k=0;k<9;k++)for(let j=0;j<9;j++)if((k+j)%2)c.fillRect(96+k*36,96+j*36,18,18)
},[2,2])
// Lacquered bulkhead panels: soft seams, rivets and faint wear.
const panels=canvasTexture(512,512,(c,w,h)=>{
 c.fillStyle='#b9c2b4';c.fillRect(0,0,w,h)
 for(let i=0;i<4000;i++){c.fillStyle='rgba(60,70,60,'+rand()*.05+')';c.fillRect(rand()*w,rand()*h,1+rand()*2,4+rand()*30)}
 c.fillStyle='rgba(30,40,28,.55)'
 for(const y of [0,170,340])c.fillRect(0,y,w,3)
 for(const x of [0,256])c.fillRect(x,0,3,h)
 c.fillStyle='rgba(255,255,255,.25)'
 for(const y of [3,173,343])c.fillRect(0,y,w,1)
 c.fillStyle='rgba(20,30,20,.5)'
 for(let x=12;x<w;x+=40)for(const y of [10,180,350]){c.beginPath();c.arc(x,y,2,0,7);c.fill()}
},[.5,.5])
const lit=(color,glow=.05,extra={})=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:glow,roughness:.6,metalness:.15,...extra})
const green=lit(0x3f7a2a,.06,{map:panels,bumpMap:panels,bumpScale:1.2}),dark=lit(0x1d4a12,.06,{map:panels,bumpMap:panels,bumpScale:1.2}),deep=lit(0x10300a,.05)
const inset=lit(0x2c5c1e,.06,{map:panels,bumpMap:panels,bumpScale:.8}),grille=lit(0x0b1d07,.02,{metalness:.5,roughness:.5})
const trim=lit(0x9db08f,.05,{metalness:.6,roughness:.35}),floor=lit(0xffffff,.04,{map:carpet,roughness:.95,metalness:0})
const leather=lit(0x8a5634,.05,{roughness:.45}),seam=lit(0x4a2a17,.05),lacquer=lit(0x0a0807,.02,{roughness:.12,metalness:.35})
const chrome=lit(0xc9ced4,.1,{metalness:.85,roughness:.18}),ivory=lit(0xf2eadb,.15),crystal=new T.MeshBasicMaterial({color:0xfdfcf4})
const add=(g,geo,mat,x=0,y=0,z=0)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m}
const soft=(g,mat,x,y,z,w,h,d,r=.06)=>add(g,new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2,h/2,d/2)),mat,x,y,z)

// A wall with soft hexagonal window openings, extruded and bevelled.
function glazed(g,mat,width,windows,depth){
 const s=new T.Shape()
 s.moveTo(-width/2,0);s.lineTo(width/2,0);s.lineTo(width/2,H);s.lineTo(-width/2,H);s.closePath()
 for(const [cx,half] of windows){
  const p=new T.Path(),knee=1.95,top=H-.55,flare=.38
  p.moveTo(cx-half,sill);p.lineTo(cx-half-flare,knee);p.lineTo(cx-half,top)
  p.lineTo(cx+half,top);p.lineTo(cx+half+flare,knee);p.lineTo(cx+half,sill);p.closePath()
  s.holes.push(p)
 }
 const geo=new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:.08,bevelSize:.07,bevelSegments:3,curveSegments:4})
 return add(g,geo,mat)
}
function chandelier(g,x,z){
 const c=new T.Group();c.position.set(x,H,z);g.add(c)
 add(c,new T.CylinderGeometry(.05,.05,.35,8),chrome,0,-.17,0)
 add(c,new T.CylinderGeometry(.82,.62,.16,40),chrome,0,-.42,0)
 add(c,new T.TorusGeometry(.8,.03,8,48),trim,0,-.36,0).rotation.x=Math.PI/2
 const drop=new T.OctahedronGeometry(.045)
 for(let ring=0;ring<4;ring++){
  const r=.72-ring*.17,n=26-ring*5
  for(let i=0;i<n;i++){
   const a=i/n*Math.PI*2+ring*.3,len=.45+ring*.18+rand()*.25
   const strand=add(c,new T.CylinderGeometry(.008,.008,len,4),crystal,Math.cos(a)*r,-.5-len/2,Math.sin(a)*r)
   strand.renderOrder=1
   for(let k=1;k<=3;k++){
    const d=add(c,drop,crystal,Math.cos(a)*r,-.5-len*k/3,Math.sin(a)*r)
    d.scale.set(1,1.8,1)
   }
  }
 }
 // Warm halo so the crystals read as a lit fitting.
 const halo=canvasTexture(128,128,(p,w)=>{const r=p.createRadialGradient(64,64,0,64,64,64)
  r.addColorStop(0,'rgba(255,248,225,.85)');r.addColorStop(.3,'rgba(255,240,200,.25)');r.addColorStop(1,'rgba(255,240,200,0)')
  p.fillStyle=r;p.fillRect(0,0,w,w)})
 const s=new T.Sprite(new T.SpriteMaterial({map:halo,blending:T.AdditiveBlending,depthWrite:false,transparent:true}))
 s.position.set(0,-.85,0);s.scale.setScalar(1.6);c.add(s)
 // Pool of light on the carpet below.
 const pool=new T.Mesh(new T.CircleGeometry(1.9,32),new T.MeshBasicMaterial({map:halo,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.35}))
 pool.rotation.x=-Math.PI/2;pool.position.set(0,-H+.012,0);c.add(pool)
}
function sofa(g,x,z,yaw){
 const s=new T.Group();s.position.set(x,0,z);s.rotation.y=yaw;g.add(s)
 soft(s,seam,0,.2,0,3.3,.32,1,.05)
 for(let i=-1;i<=1;i++)soft(s,leather,i*1.02,.46,.06,1,.22,.86,.09)
 soft(s,leather,0,.78,-.4,3.2,.72,.26,.11)
 for(let i=-1;i<=1;i++)soft(s,leather,i*1.02,.82,-.25,.98,.5,.16,.08)
 for(const d of [-1,1])soft(s,leather,d*1.6,.56,0,.24,.56,1.02,.1)
 for(const [dx,dz] of [[-1.5,-.4],[1.5,-.4],[-1.5,.4],[1.5,.4]])add(s,new T.CylinderGeometry(.04,.03,.06,8),chrome,dx,.03,dz)
}
function piano(g,x,z,yaw){
 const p=new T.Group();p.position.set(x,0,z);p.rotation.y=yaw;g.add(p)
 // Grand piano outline: straight keyboard side, curved bentside, round tail.
 const s=new T.Shape(),w=1.5,l=2.1
 s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(w/2,-.75)
 s.bezierCurveTo(w/2,-1.35,.05,-1.15,.05,-1.65)
 s.bezierCurveTo(.05,-2.25,-w/2,-l-.05,-w/2,-1.55);s.closePath()
 const body=new T.ExtrudeGeometry(s,{depth:.34,bevelEnabled:true,bevelThickness:.03,bevelSize:.03,bevelSegments:3,curveSegments:24})
 body.rotateX(Math.PI/2)
 add(p,body,lacquer,0,1.02,0)
 const lid=new T.ExtrudeGeometry(s,{depth:.02,bevelEnabled:false,curveSegments:24});lid.rotateX(Math.PI/2)
 const top=add(p,lid,lacquer,0,1.05,0)
 // Keyboard and fallboard on the straight side.
 soft(p,lacquer,0,.78,.2,w+.08,.12,.42,.03)
 add(p,new T.BoxGeometry(w-.14,.025,.16),ivory,0,.85,.27)
 for(let k=0;k<36;k++)if(![2,6,9,13,16,20,23,27,30,34].includes(k%36))add(p,new T.BoxGeometry(.018,.03,.09),lacquer,-w/2+.12+k*.036,.87,.24)
 soft(p,lacquer,0,.98,.08,w-.1,.16,.05,.02)
 for(const [lx,lz] of [[-.62,.05],[.62,.05],[-.4,-1.75]]){
  add(p,new T.CylinderGeometry(.07,.045,.68,10),lacquer,lx,.34,lz)
  add(p,new T.SphereGeometry(.05,8,6),chrome,lx,.02,lz)
 }
 add(p,new T.BoxGeometry(.06,.3,.16),lacquer,0,.2,-.1)
 // Bench.
 soft(p,lacquer,0,.5,.85,.9,.08,.38,.03)
 for(const dx of [-.38,.38])for(const dz of [.7,1])add(p,new T.CylinderGeometry(.025,.02,.46,8),lacquer,dx,.23,dz)
 top.renderOrder=0
}
const glowing=c=>new T.MeshBasicMaterial({color:c})
// A canvas screen in green phosphor, like the ship's other displays.
function screen(draw){
 const t=canvasTexture(512,300,(c,w,h)=>{
  c.fillStyle='#021206';c.fillRect(0,0,w,h)
  c.strokeStyle='#58e08a';c.fillStyle='#58e08a';c.lineWidth=2;c.font='bold 18px Consolas,monospace'
  draw(c,w,h)
  for(let y=0;y<h;y+=3){c.fillStyle='rgba(0,0,0,.25)';c.fillRect(0,y,w,1)}
 })
 return new T.MeshBasicMaterial({map:t,color:0xb8c8b8})
}
// Concordia in plan, a simple outline with her flight decks.
const schematic=screen((c,w,h)=>{
 c.fillText('TCS CONCORDIA  CVS-65',18,30)
 c.beginPath();c.moveTo(60,150);c.lineTo(120,100);c.lineTo(400,96);c.lineTo(470,120);c.lineTo(470,180);c.lineTo(400,204);c.lineTo(120,200);c.closePath();c.stroke()
 c.strokeRect(130,118,250,22);c.strokeRect(130,160,250,22)
 c.beginPath();c.arc(300,150,14,0,7);c.stroke()
 for(let x=140;x<380;x+=20){c.beginPath();c.moveTo(x,129);c.lineTo(x+10,129);c.stroke()}
 c.font='14px Consolas,monospace';c.fillText('FLIGHT DECK  ALPHA / BRAVO',150,240);c.fillText('HULL 100%   SHIELDS ONLINE',150,264)
})
// The Enigma sector with the three nav points.
const chart=screen((c,w,h)=>{
 c.fillText('ENIGMA SECTOR',18,30)
 c.strokeStyle='#1e6a3a';c.lineWidth=1
 for(let x=40;x<w;x+=40){c.beginPath();c.moveTo(x,45);c.lineTo(x,h-10);c.stroke()}
 for(let y=45;y<h;y+=40){c.beginPath();c.moveTo(10,y);c.lineTo(w-10,y);c.stroke()}
 c.strokeStyle='#58e08a';c.lineWidth=2
 const pts=[[110,220],[230,110],[380,170],[300,250]]
 c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()
 pts.forEach(([x,y],i)=>{c.beginPath();c.arc(x,y,7,0,7);c.stroke();c.fillText(i?'NAV '+i:'GWYNEDD',x+10,y-8)})
})
const sign=canvasTexture(512,96,(c,w,h)=>{
 c.fillStyle='#0b1708';c.fillRect(0,0,w,h)
 c.fillStyle='#e9d9a8';c.font='bold 40px Consolas,monospace';c.textAlign='center';c.fillText('OBSERVATION  DECK',w/2,62)
})
// A wall sconce: a brushed plate with a warm up-lit glass.
function sconce(g,x,y,z,yaw=0){
 const s=new T.Group();s.position.set(x,y,z);s.rotation.y=yaw;g.add(s)
 soft(s,trim,0,0,.03,.22,.42,.06,.02)
 add(s,new T.CylinderGeometry(.12,.07,.16,16,1,true),new T.MeshBasicMaterial({color:0xfff0c8,side:T.DoubleSide}),0,.12,.13)
 add(s,new T.CylinderGeometry(.02,.02,.12,6),chrome,0,0,.09).rotation.x=Math.PI/2
}
// Louvred return-air grille.
function vent(g,x,y,z,w,h,yaw=0){
 const v=new T.Group();v.position.set(x,y,z);v.rotation.y=yaw;g.add(v)
 soft(v,trim,0,0,0,w+.06,h+.06,.04,.015)
 add(v,new T.BoxGeometry(w,h,.02),grille,0,0,.015)
 for(let k=0;k<Math.floor(h/.05);k++)add(v,new T.BoxGeometry(w-.02,.012,.03),trim,0,-h/2+.03+k*.05,.03).rotation.x=-.5
}
// Raised panels, sconces and grilles on the window wall, side walls and ceiling.
function wallDetail(room){
 const f=-D+.02
 for(const d of [-1,1]){
  // Pillars between the windows: an inset panel, a sconce and a rib line.
  soft(room,inset,d*2.52,1.1,f+.03,.5,.9,.06,.03)
  soft(room,inset,d*2.52,3.35,f+.03,.62,.6,.06,.03)
  sconce(room,d*2.52,2.3,f)
  // Outer pillars.
  soft(room,inset,d*6.6,1.2,f+.03,.7,1.1,.06,.03)
  sconce(room,d*6.6,2.4,f)
 }
 // Under the sill: grilles between kick lights.
 for(const x of [-5.6,-3.4,-1,1,3.4,5.6])vent(room,x,.3,f+.02,.7,.22)
 // Side walls: sconces between the windows and a panelled aft section.
 for(const d of [-1,1]){
  const x=d*(W-.02)
  sconce(room,x,2.3,-D/2-(-.6),-d*Math.PI/2)
  soft(room,inset,x-d*.03,1.6,-.68,.06,1.8,.8,.03)
  vent(room,x-d*.01,3.5,-.68,.6,.3,-d*Math.PI/2)
 }
 // Ceiling coffers between the ribs, with a soft cove light.
 for(const d of [-1,1])for(const z of [-1.2,-3.9,-6.9,-9.9]){
  soft(room,deep,d*3.4,H-.06,z,2.2,.06,1.6,.03)
  add(room,new T.BoxGeometry(2,.01,.04),glowing(0xd8f0c0),d*3.4,H-.1,z-.82)
 }
 // Baseboard around the room.
 for(const d of [-1,1])soft(room,deep,d*(W-.05),.06,-D/2,.08,.12,D,.02)
}
// The aft bulkhead: entry doors, two wall displays, pilasters and a long bench.
function backWall(room){
 const b=new T.Group();b.rotation.y=Math.PI;room.add(b)
 // Panelled wall with a cornice and baseboard. Local +z faces into the lounge.
 add(b,new T.PlaneGeometry(2*W,H),dark,0,H/2,0)
 soft(b,green,0,H-.18,.06,2*W,.36,.16,.05)
 soft(b,deep,0,.07,.04,2*W,.14,.1,.02)
 for(const x of [-6.4,-2.1,2.1,6.4])soft(b,inset,x,H/2,.1,.42,H,.22,.06)
 // Sliding double doors in a heavy frame.
 soft(b,trim,0,1.4,.08,2.3,2.9,.14,.06)
 soft(b,deep,0,1.33,.12,2.0,2.66,.08,.02)
 for(const d of [-1,1]){
  soft(b,inset,d*.5,1.33,.17,.96,2.6,.05,.03)
  soft(b,deep,d*.5,1.9,.2,.12,.9,.02,.01)
  soft(b,trim,d*.5,1.0,.2,.6,.06,.02,.01)
 }
 add(b,new T.BoxGeometry(.01,2.6,.01),deep,0,1.33,.2)
 const plate=add(b,new T.PlaneGeometry(1.8,.34),new T.MeshBasicMaterial({map:sign}),0,3.05,.16)
 // Door control beside the frame.
 soft(b,trim,1.45,1.25,.1,.22,.36,.05,.02)
 add(b,new T.BoxGeometry(.14,.06,.01),glowing(0x5cff8a),1.45,1.32,.13)
 add(b,new T.BoxGeometry(.14,.06,.01),glowing(0xff4a32),1.45,1.2,.13)
 // Wall displays.
 for(const [x,mat] of [[-4.25,schematic],[4.25,chart]]){
  soft(b,trim,x,2.25,.1,2.3,1.42,.08,.04)
  add(b,new T.PlaneGeometry(2.1,1.23),mat,x,2.25,.145)
  sconce(b,x,3.35,.06)
 }
 // Upholstered bench under each display.
 for(const x of [-4.25,4.25]){
  soft(b,seam,x,.22,.36,2.4,.3,.6,.04)
  soft(b,leather,x,.44,.38,2.36,.16,.56,.07)
  soft(b,leather,x,.8,.1,2.36,.5,.12,.06)
 }
 // Vents above the doors.
 vent(b,-1.6,3.5,.05,.7,.3);vent(b,1.6,3.5,.05,.7,.3)
}
// The lounge is its own scene with its own lights, drawn over the exterior view,
// so the sun cannot light the inside of its walls.
export function observationDeck(place){
 const scene=new T.Scene(),g=new T.Group();scene.add(g);g.matrixAutoUpdate=false
 const room=new T.Group();g.add(room)
 scene.add(new T.HemisphereLight(0xcfe8c0,0x1a2614,.45))
 // Carpet, ceiling and the back bulkhead with its door.
 const f=add(room,new T.PlaneGeometry(2*W,D),floor,0,0,-D/2);f.rotation.x=-Math.PI/2
 const ceil=add(room,new T.PlaneGeometry(2*W,D),deep,0,H,-D/2);ceil.rotation.x=Math.PI/2
 backWall(room)
 // Ceiling: a spine beam and diagonal ribs converging on it, as in WC2.
 soft(room,green,0,H-.12,-D/2,.7,.3,D,.08)
 for(const d of [-1,1]){
  for(const z of [-2.2,-5.6,-9]){
   const rib=soft(room,green,d*3.3,H-.14,z,6.8,.24,.45,.08);rib.rotation.y=d*.42
  }
  soft(room,green,d*(W-.35),H-.2,-D/2,.7,.4,D,.1)
 }
 // Forward glazing: three tall hexagonal windows in a bevelled green frame.
 const front=glazed(room,green,2*W,[[-4.55,1.25],[0,1.75],[4.55,1.25]],.5)
 front.position.set(0,0,-D-.5)
 // Side glazing on the forward half of each wall.
 for(const d of [-1,1]){
  const side=glazed(room,green,D,[[-2.4*d,1.1],[1.4*d,1.25]],.4)
  side.rotation.y=d*Math.PI/2;side.position.set(d*W,0,-D/2)
 }
 // Sill rail and a lit kick strip under the windows.
 soft(room,trim,0,sill-.04,-D+.1,2*W-.2,.08,.3,.03)
 add(room,new T.BoxGeometry(2*W-.4,.03,.02),new T.MeshBasicMaterial({color:0x9fe08a}),0,.08,-D+.26)
 // A faint tinted pane so the glass reads without hiding the view.
 const pane=new T.MeshBasicMaterial({color:0x5a8f8a,transparent:true,opacity:.07,depthWrite:false})
 add(room,new T.PlaneGeometry(2*W,H),pane,0,H/2,-D-.25)
 wallDetail(room)
 chandelier(room,-3.2,-8)
 chandelier(room,3.4,-8.8)
 for(const [x,z] of [[-3.2,-8],[3.4,-8.8]]){
  const lamp=new T.PointLight(0xffe6bb,1.6,6,1);lamp.position.set(x,H-1.2,z);room.add(lamp)
 }
 // Cool light through the glazing.
 const sky=new T.DirectionalLight(0xbcd2ff,.55);sky.position.set(.3,1,-1);room.add(sky,sky.target)
 sofa(room,-4.3,-10,.5)
 piano(room,3.6,-9.8,-.35)
 // Recessed downlights along the side beams.
 const spot=new T.MeshBasicMaterial({color:0xfff2d0})
 for(const d of [-1,1])for(let k=0;k<5;k++)add(room,new T.CircleGeometry(.09,16),spot,d*(W-.35),H-.41,-1.2-k*2.3).rotation.x=Math.PI/2
 const eye=new T.Vector3(),ahead=new T.Vector3()
 // Back of the lounge, or standing at the centre window.
 const spots=[new T.Vector3(0,1.65,-4.4),new T.Vector3(0,1.68,-D+.85)]
 const local=new T.Matrix4().compose(new T.Vector3(...place),new T.Quaternion(),new T.Vector3(.31,.31,.31))
 return {scene,
  // Stand at the back of the lounge; pan and tilt turn the view within the glazing.
  look(camera,ship,pan,tilt,spot=0){
   ship.updateWorldMatrix(true,false)
   g.matrix.multiplyMatrices(ship.matrixWorld,local);g.matrixWorld.copy(g.matrix)
   eye.copy(spots[spot]).applyMatrix4(g.matrixWorld)
   camera.position.copy(eye)
   ahead.set(-Math.sin(pan)*Math.cos(tilt),Math.sin(tilt),-Math.cos(pan)*Math.cos(tilt)).transformDirection(g.matrixWorld)
   camera.up.set(0,1,0).transformDirection(g.matrixWorld)
   camera.lookAt(eye.add(ahead))
   camera.up.set(0,1,0)
  }}
}
