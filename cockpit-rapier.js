import * as T from 'three'
import {reach,organic,union,capsule} from './cockpit-kit.js'

// F-44G Rapier II. Panel outlines follow the Wing Commander II layout: twin
// screens flanking the radar, keypad and shield panels, the slab pillars and the
// overhead console. Coordinates are layout pixels, see cockpit-kit.js.
const tan=0x9a734c,light=0xb08a60,deep=0x6d4e33,dark=0x14110e,steel=0x8e8a84
const W=160,sill=-29

export const setup={axis:59,size:[1024,1152],build:rapier,window:[[84,28],[236,28],[310,91],[10,91]],flood:[46,-34],glow:[112,-74]}
// Regions of the shared instrument canvas: left, top, width, height.
export const regions={
 overhead:[0,0,648,228],set:[660,0,252,84],kps:[660,96,252,84],
 radar:[0,240,504,504],shields:[508,240,516,480],
 eject:[0,750,564,84],lock:[0,840,216,72],auto:[230,840,216,72],
 digits:[580,750,132,240],codes:[724,750,132,240],notes:[0,924,348,216]
}
setup.regions=regions
export function rapier(kit,gripKit,screens,parent){
 const {mats,put,spot,plate,block,turned,screw,screws,knob,toggle,spar,pipe,sheet,within,screen,canvas,rand,RoundedBoxGeometry}=kit
 const {left,right,panel}=screens
 const at=(x,y,z)=>spot(x,y,z).toArray()

 // ---- Main instrument panel -------------------------------------------------
 block(70,100,252,172,-6,6,0x2a2019,mats.rubber)
 const bolts=(x0,y0,x1,y1,r=.95)=>screws(0,x0,y0,x1,y1,r)
 // Radar
 plate(0,[[80.5,109],[128.4,109],[128.4,158],[84,158],[80.5,154.5]],{tint:tan,holes:[{x:105.2,y:133.5,r:19.6}]})
 turned(105.2,133.5,0,[[19.4,-1.6],[19.4,.2],[19.9,.9],[21.3,.9],[22.2,.2],[22.2,0]],0x33302c,mats.metal,72)
 for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;screw(105.2+20.6*Math.cos(a),133.5+20.6*Math.sin(a),.8,.5)}
 screen(84.9,113.2,125.5,153.8,-1,panel,regions.radar,1.15)
 for(const x of [86.4,124])knob(x,153.6,0,2)
 bolts(85.4,112.6,125,112.6)
 // Centre: warning lamps, code displays and the red keypad
 plate(0,[[129.6,109],[191.4,109],[191.4,166],[188,169.5],[133,169.5],[129.6,166]],{tint:light,holes:[
  {box:[136,112,185,121],r:.8},{box:[131.6,122.4,151.4,129.6],r:.8},{box:[168.6,122.4,188.4,129.6],r:.8},
  {box:[133,134,146,156],r:.8},{box:[174,134,187,156],r:.8},{box:[149,135.4,171,163.5],r:1}]})
 const lamp=(x0,y0,x1,y1,region)=>{
  block(x0-.4,y0-.4,x1+.4,y1+.4,-1.1,3,0x1a0d0b,mats.plastic)
  screen(x0,y0,x1,y1,-.9,panel,region,1.25)
 }
 lamp(137,113,184,120,regions.eject);lamp(132.5,123,150.5,129,regions.lock);lamp(169.5,123,187.5,129,regions.auto)
 screen(134,135,145,155,-1.6,panel,regions.digits);screen(175,135,186,155,-1.6,panel,regions.codes)
 block(148,134.6,172,164.4,-3.2,2,0x0c0a09,mats.plastic)
 for(let j=0;j<4;j++)for(let i=0;i<3;i++){
  if(j===3&&i!==1)continue
  const x=153.2+i*6.8,y=139.4+j*6.8
  block(x-2.9,y-2.9,x+2.9,y+2.9,.5,3,0x8f1a12,mats.plastic,.9)
  block(x-1.1,y-.35,x+1.1,y+.35,.75,.3,0xe9c9a8,mats.plastic,.1)
 }
 toggle(160,126,0);for(const x of [154.6,165.4])turned(x,126,0,[[1.3,0],[1.2,.7],[0,1]],0x5d1612,mats.plastic,16)
 bolts(132,132,189,132,.8);bolts(134,166.4,187,166.4)
 // Shields and armour
 plate(0,[[192.6,109],[241.5,109],[241.5,154.5],[238,158],[192.6,158]],{tint:tan,holes:[
  {box:[194.4,112,237.4,121],r:.9},{box:[200.5,122.8,231.5,144.8],r:1.2},{box:[194.4,146.4,237.4,155],r:.9}]})
 screen(195,112.6,236.4,120.4,-1.4,panel,[508,240,516,92]);screen(201,123.4,230.8,144.2,-1.8,panel,[578,364,376,244]);screen(195,147,236.4,154.4,-1.4,panel,[508,632,516,88])
 for(const x of [196.6,235.4]){knob(x,128,0,1.7);knob(x,138.6,0,1.7)}

 // ---- Screens ---------------------------------------------------------------
 for(const d of [-1,1]){
  const X=x=>d<0?x:320-x,z=6
  plate(z,[[X(-6),92.5],[X(75),92.5],[X(78.4),96],[X(78.4),167],[X(75),171],[X(-6),171]],{tint:tan,depth:8,bevel:1.1,holes:[{box:[X(-2),96.6,X(75.4),167],r:2.4}]})
  // Dark gasket and the pale machined trim ring of the original.
  plate(z-1.4,{box:[X(-2.6),95.8,X(76),167.8],r:2.4},{tint:0x8f95a8,material:mats.metal,depth:3,bevel:.4,holes:[{box:[X(-.6),98,X(74),165.6],r:2}]})
  plate(z-2.6,{box:[X(-1),97.6,X(74.4),166],r:2},{tint:dark,material:mats.rubber,depth:4,bevel:.5,holes:[{box:[X(1.6),99.4,X(73),164.4],r:2}]})
  block(X(-1),97,X(75),167,z-5,1,0x020403,mats.rubber)
  screen(Math.min(X(3.4),X(71.6)),101,Math.max(X(3.4),X(71.6)),162.8,z-4.6,d<0?left:right,null,1.1)
  for(const [x,y] of [[76.6,95],[76.6,131],[76.6,168.6],[24,94.6],[24,169]])screw(X(x),y,z,.95)
  for(let j=0;j<5;j++)block(X(40+j*5.4)-1.9,168.1,X(40+j*5.4)+1.9,170.1,z+.7,1.4,[0x2c2925,0x2c2925,0x7c6b2a,0x2c2925,0x274a3a][j],mats.plastic,.4)
 }

 // ---- Glareshield -----------------------------------------------------------
 const hood=(x0,x1,profile,tint,material)=>{
  const geo=new T.ExtrudeGeometry(new T.Shape(profile.map(([z,y])=>new T.Vector2(z,y))),{depth:x1-x0,bevelEnabled:true,bevelSize:.5,bevelThickness:.5,bevelSegments:2})
  geo.rotateY(-Math.PI/2);geo.translate(x1-160,0,0);put(geo,material??mats.paint,tint)
 }
 hood(81,239,[[-8,-48.5],[3,-48.5],[6,-46],[6,-44.6],[-2,-42.4],[-30,-41.4],[-30,-48.5]],light)
 hood(84,236,[[-30,-41.6],[-4,-42.6],[-4,-40],[-12,-37.6],[-30,-38.4]],0x1b1815,mats.rubber)
 hood(84,236,[[-120,-61],[-14,-39.6],[-10,-36.2],[-14,-34.8],[-120,-57]],deep)
 for(const [a,b] of [[107,137],[183,213]]){
  hood(a,b,[[-9,-41.6],[2.6,-41.6],[3,-39.4],[0,-37.4],[-9,-36.6]],tan)
  for(let x=a+4;x<b-2;x+=3)block(x-.7,96.9,x+.7,99.1,3.4,1,0x0b0a09,mats.rubber,.2)
 }
 for(let x=142;x<=178;x+=4)block(x-1.2,104.2,x+1.2,106.6,-1.4,1,0x090807,mats.rubber,.3)

 // ---- Overhead console ------------------------------------------------------
 {
  const z=26
  plate(z,[[92,1],[228,1],[228,21],[224,26.5],[219,28],[101,28],[96,26.5],[92,21]],{tint:tan,depth:26,bevel:1.2,holes:[
   {box:[132,4,188,25.6],r:1.4},{box:[100,14.6,123,23],r:1},{box:[197,14.6,220,23],r:1}]})
  screen(133,5,187,24.6,z-2,panel,regions.overhead);screen(101,15.2,122,22.4,z-1.7,panel,regions.set);screen(198,15.2,219,22.4,z-1.7,panel,regions.kps)
  block(130,2.6,190,27,z-3.4,3,dark,mats.rubber);block(98,13,125,24.4,z-3,3,dark,mats.rubber);block(195,13,222,24.4,z-3,3,dark,mats.rubber)
  for(const x of [96.2,127.6,192.4,223.8])for(const y of [12,20])screw(x,y,z,.9)
  for(const d of [-1,1])for(let k=0;k<3;k++)block(160+d*(40+k*6)-2,4,160+d*(40+k*6)+2,7,z+.9,1.5,[0x7a1d14,0x2d2a26,0x2d2a26][k],mats.plastic,.5)
 }

 // ---- Canopy frame ----------------------------------------------------------
 const hole=0x070605
 for(const d of [-1,1]){
  const m=([x,y,z])=>[d*x,y,z]
  const foot=m([174,-45,-12]),head=m([62,50,14])
  const face=[d*-.28,-.12,1]
  const pillar=spar(foot,head,23,11,tan,face)
  // Doubler plates, cable race, bolt rows and the lightening hole.
  const on=(x,y,z,geo,material,tint)=>{geo.translate(x,y,z);put(geo,material,tint,pillar.clone())}
  const side=new T.Vector3(0,1,0).transformDirection(pillar).z>0?1:-1
  for(const [z,l] of [[-50,44],[0,46],[47,38]]){
   on(d*-1.5,side*5.7,z,new RoundedBoxGeometry(17,1.4,l,2,.6),mats.paint,light)
   for(const x of [-8,5])for(const k of [-.42,0,.42])on(d*x,side*6.5,z+k*l,new T.CylinderGeometry(.7,.8,.7,10),mats.metal,steel)
  }
  on(d*9.6,side*6,0,new RoundedBoxGeometry(2.2,2.4,140,2,.9),mats.rubber,0x1c1917)
  const ring=new T.TorusGeometry(4.6,.8,10,32);ring.rotateX(Math.PI/2);ring.scale(1,1,1.7)
  on(d*-1.5,side*6.6,22,ring,mats.metal,0x5f5040)
  const bore=new T.CylinderGeometry(4.5,4.5,.6,32);bore.scale(1,1,1.7);on(d*-1.5,side*6.5,22,bore,mats.rubber,hole)
  // Quarter window: header, rear post and inner seal.
  const a=m([107,23,14]),b=m([W,41,58]),c=m([W,66,102])
  spar(a,b,9,8,tan,face);spar(b,c,12,9,tan,[-d,0,0]);spar(m([W,sill,28]),b,13,9,tan,[-d,0,.4])
  spar(m([165,-30,-4]),m([113,17,13]),1.3,2,0xa9a294,face,mats.metal,.4)
  // Roof skins between the pillars and the side headers.
  const p=m([60,52,12]),q=m([60,82,102])
  sheet([p,a,b,c,q],deep)
  sheet([m([W+14,66,102]),c,q],deep)
  // Angled threat display let into the corner of the roof.
  const origin=new T.Vector3(...p).lerp(new T.Vector3(...b),.64)
  const normal=new T.Vector3().crossVectors(new T.Vector3(...b).sub(new T.Vector3(...p)),new T.Vector3(...a).sub(new T.Vector3(...p))).normalize()
  if(normal.z<0)normal.negate()
  const across=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize().multiplyScalar(d)
  const up=new T.Vector3().crossVectors(normal,across)
  within(origin.addScaledVector(normal,6).toArray(),across.toArray(),up.toArray(),()=>{
   plate(1.2,{box:[-15,-9,15,9],r:1.6},{tint:tan,depth:4,holes:[{box:[-12,-6.4,12,6.4],r:1}]})
   screen(-12.4,-6.8,12.4,6.8,-.4,panel,regions.notes,1)
   screws(1.2,-13.5,-7.6,13.5,7.6,.6)
  })
 }
 spar([-92,33,10],[92,33,10],10,9,tan,[0,-.3,1])
 sheet([[-92,36,10],[92,36,10],[60,52,12],[-60,52,12]],deep)
 sheet([[-60,52,12],[60,52,12],[60,82,102],[-60,82,102]],deep)
 spar([-150,-52,-34],[150,-52,-34],9,12,deep,[0,.5,1])

 // ---- Side walls, port and starboard ---------------------------------------
 for(const d of [-1,1])within([d*W,0,reach],[0,0,d],[0,1,0],()=>{
  const u=x=>-d*x
  const P=list=>list.map(([x,y])=>[u(x),y])
  const box=(x0,y0,x1,y1)=>({box:[Math.min(u(x0),u(x1)),y0,Math.max(u(x0),u(x1)),y1]})
  // x runs forward from the pilot's shoulder.
  plate(0,P([[-190,-150],[168,-150],[168,-33],[130,sill],[112,sill],[112,0],[97,40],[60,70],[-190,70]]),{tint:tan,depth:9,bevel:1.2,holes:[P([[-128,sill+1],[92,sill+1],[92,33],[58,58],[-128,58]])]})
  // Pale seal around the window, then the padded sill with its fittings.
  for(const [p,q] of [[[-128,sill+1],[92,sill+1]],[[92,sill+1],[92,33]],[[92,33],[58,58]],[[58,58],[-128,58]],[[-128,58],[-128,sill+1]]])
   spar([u(p[0]),p[1],.6],[u(q[0]),q[1],.6],2,2,0x8d9484,[0,0,1],mats.metal,.6)
  plate(7,box(-186,-56,150,-34),{tint:light,depth:8,bevel:1.4})
  for(let k=0;k<9;k++){
   block(u(118+k*4)-1,-51,u(118+k*4)+1,-39,7.2,1,0x0a0908,mats.rubber,.8)
   block(u(-150+k*4)-1,-51,u(-150+k*4)+1,-39,7.2,1,0x0a0908,mats.rubber,.8)
  }
  plate(8.4,box(-30,-52,36,-38),{tint:tan,depth:2})
  for(const x of [-28,34])for(const y of [-50,-40])screw(u(x),y,8.4,.8)
  // Canopy jettison handle in its red surround.
  plate(9,box(46,-54,84,-36),{tint:0xa3170f,depth:3,bevel:1,material:mats.plastic,holes:[box(49.5,-51,80.5,-39)]})
  block(u(80.5),-51,u(49.5),-39,7.4,1,0x0b0a09,mats.rubber)
  for(let k=0;k<6;k++)plate(11.6,P([[51+k*4,-47.6],[55+k*4,-47.6],[57+k*4,-42.4],[53+k*4,-42.4]]),{depth:2.4,bevel:.15,tint:k%2?0x15130f:0xd09a1c,material:mats.plastic})
  for(const x of [104,-96]){turned(u(x),-45,7,[[4.6,0],[4.6,1],[3.6,1.8],[2.6,1],[0,1]],steel,mats.metal,28);turned(u(x),-45,8,[[1,0],[1,.6],[0,.8]],0x8f1810,mats.plastic,14)}
  // Lower wall: red access door, breaker bank and lamp columns.
  plate(3,box(-150,-128,36,-64),{tint:0x7e1710,depth:5,bevel:1.6,holes:[box(-98,-112,-40,-92)]})
  block(u(-40),-112,u(-98),-92,.4,2,0x35100c,mats.paint)
  plate(6,box(-24,-140,0,-60),{tint:tan,depth:7,bevel:1.2})
  for(let k=0;k<4;k++){const g=new T.CylinderGeometry(4.6,4.6,14,20);g.rotateZ(Math.PI/2);g.translate(u(-12),-74-k*14,6);put(g,mats.metal,steel)}
  plate(3,box(48,-92,62,-64),{tint:0x1c1a22,depth:4,material:mats.plastic})
  for(let k=0;k<4;k++)block(u(60),-70-k*6,u(50),-66.4-k*6,3.8,1,0x3d4a86,mats.plastic,.4)
  plate(2,box(74,-146,132,-64),{tint:0x211b16,depth:4,material:mats.plastic,bevel:1})
  for(let i=0;i<9;i++)for(let j=0;j<11;j++){
   const on=rand(),x=u(79+i*6),y=-69-j*7
   block(x-1.6,y-1.6,x+1.6,y+1.6,2.6,.8,0x0c0b0a,mats.plastic,.5)
   const g=new T.SphereGeometry(.95,8,6);g.translate(x,y,2.8)
   put(g,on>.3?mats.lamp:mats.plastic,on<=.3?0x3a100c:j===0?0x6fe05a:on>.8?0xe0a030:0xd23a20)
  }
  // Post fittings ahead of the window
  turned(u(102),-8,0,[[3.4,0],[3.4,1],[2.4,1.6],[0,1.4]],steel,mats.metal,24)
  for(let k=0;k<4;k++)block(u(107),-17-k*2.6,u(97),-15.6-k*2.6,.5,1,0x0a0908,mats.rubber,.4)
  for(let k=0;k<7;k++)for(const y of [63.6,-61])screw(u(-120+k*30),y,0,.9)
 })

 // ---- Roof, rear bulkhead and seat -----------------------------------------
 sheet([[-60,82,102],[60,82,102],[60,82,335],[-60,82,335]],deep)
 for(const d of [-1,1]){
  sheet([[d*60,82,102],[d*W,67,102],[d*W,67,335],[d*60,82,335]],deep)
  spar([d*60,81,102],[d*60,81,335],9,5,tan,[0,-1,0])
  sheet([[d*(W+5),-185,-70],[d*(W+5),-185,335],[d*(W+5),-140,335],[d*(W+5),-140,-70]],0x2a211a)
  // Tail fins and the guns under the wing roots, seen through the glass.
  sheet([[d*78,-40,470],[d*128,-40,450],[d*136,58,520],[d*112,66,530]],0x7f8489)
  const z0=60
  for(const [r,a,b,c] of [[13,z0,110,0xc3c5c8],[13.6,z0+50,12,0x9c1d14],[9,z0-60,60,0x8d9196]]){
   const g=new T.CylinderGeometry(r,r,b,28);g.rotateX(Math.PI/2);g.translate(d*300,118,a+b/2);put(g,mats.metal,c)
  }
 }
 for(const z of [150,205,260,315])spar([-W,74,z],[W,74,z],10,7,tan,[0,-1,0])
 within([0,0,338],[-1,0,0],[0,1,0],()=>{
  plate(0,[[-175,-185],[175,-185],[175,84],[-175,84]],{tint:tan,depth:10,bevel:1,holes:[[[-112,-24],[112,-24],[112,34],[84,60],[-84,60],[-112,34]]]})
  for(const d of [-1,1]){
   plate(4,[[d*120,-120],[d*168,-120],[d*168,-30],[d*120,-30]],{tint:light,depth:4})
   for(const y of [-6,28])turned(d*140,y,0,[[11,0],[11,2],[9,3],[8,1],[0,1]],0x2b2723,mats.metal,32)
  }
 })
 const pad=(x,y,z,w,h,l,tint=0xc2590d)=>put(new RoundedBoxGeometry(w,h,l,6,Math.min(w,h,l)*.42).translate(x,y,z),mats.leather,tint)
 for(const d of [-1,1]){pad(d*34,-34,238,34,52,22);pad(d*58,-104,236,46,82,26);spar([d*86,-190,250],[d*64,-12,262],8,10,0x2a2622,[0,0,-1],mats.metal)}
 pad(0,-22,236,52,62,24);pad(0,-104,240,74,84,22);pad(0,-166,180,120,26,110)
 for(const d of [-1,1])pipe([[d*22,-70,226],[d*26,-110,214],[d*30,-150,190]],2.4,0x23282b,mats.cloth)

 // ---- Footwell --------------------------------------------------------------
 sheet([[-W,-185,-72],[W,-185,-72],[W,-64,-72],[-W,-64,-72]],0x120e0b,mats.rubber)
 sheet([[-W,-185,-72],[W,-185,-72],[W,-185,335],[-W,-185,335]],0x1a1511,mats.rubber)
 for(let j=0;j<11;j++)spar([-34,-150-j*2.2,-66+j*11],[34,-150-j*2.2,-66+j*11],7,3,0x7c3a14,[0,1,.35])
 for(const d of [-1,1])spar([d*38,-146,-70],[d*38,-174,56],4,6,0x3a2a1e,[0,1,0])
 // Kept behind the wall plates: two skins in one plane would flicker.
 for(const d of [-1,1])sheet([[d*(W+5),-185,-72],[d*(W+5),-185,10],[d*(W+5),-34,10],[d*(W+5),-64,-72]],0x2a2019)
 block(80,158.6,127,166,-4,20,deep);block(193,158.6,241,166,-4,20,deep)
 for(const d of [-1,1]){
  pipe([[d*38,-104,-12],[d*56,-120,-20],[d*88,-116,-30],[d*120,-128,-40]],2.1,0x161412)
  pipe([[d*30,-106,-12],[d*52,-128,-26],[d*96,-124,-34],[d*130,-140,-44]],1.4,0x5c1d12)
 }

 // ---- Lower consoles --------------------------------------------------------
 plate(12,{box:[12,174,85,212],r:2.4},{tint:tan,depth:8,bevel:1.1,holes:[{box:[17,178,48.5,197],r:1},{box:[51.5,178,81,197],r:1}]})
 plate(12,{box:[236,174,309,212],r:2.4},{tint:tan,depth:8,bevel:1.1,holes:[{box:[241,178,270,197],r:1},{box:[273,178,304,197],r:1}]})
 block(16,177,82,198,8.4,3,0x0d0b0a,mats.plastic);block(240,177,305,198,8.4,3,0x0d0b0a,mats.plastic)
 for(let j=0;j<3;j++)for(let i=0;i<6;i++){
  const x=21+i*4.4+(i>2?2.4:0),y=182.5+j*5
  turned(x,y,8.4,[[1.7,0],[1.6,.8],[1.2,1]],0x3a3630,mats.metal,14)
  const g=new T.SphereGeometry(1.1,10,6);g.translate((x-160)*(reach-9)/reach,(59-y)*(reach-9)/reach,9)
  put(g,j===2?mats.plastic:mats.lamp,j===0?0x59d63f:j===1?0xb3261a:0x3b0d0a)
 }
 for(let j=0;j<3;j++)for(let i=0;i<5;i++)block(53.4+i*5.4,180+j*5.4,57.6+i*5.4,184.2+j*5.4,10.8,3,0x8f1a12,mats.plastic,.7)
 screen(273.6,178.6,300.8,196.4,9.2,panel,regions.notes)
 for(let i=0;i<4;i++){const x=245.6+i*6;toggle(x,189,8.6,i!==2);block(x-1.8,180,x+1.8,182,9,.5,0xb8ab8e,mats.plastic,.2)}
 for(const x0 of [13.4,237.4])screws(12,x0+.6,176,x0+70,176,.8)

 // ---- Stencils and wear ------------------------------------------------------
 const marks=canvas(1944,768,c=>{
  c.scale(12,12);c.translate(-80,-108)
  c.textAlign='center'
  const label=(x,y,t,size=2.1,ink='#eaddbfd0')=>{c.font='600 '+size+'px "Bahnschrift","Arial Narrow",Arial';c.fillStyle=ink;c.fillText(t,x,y)}
  label(105.2,110.9,'RADAR',1.8);
  label(139.5,133.2,'NAV CODE',1.6);label(180.5,133.2,'WPN CODE',1.6);label(160,133.6,'ORDNANCE',1.7)
  label(160,122.4,'ARM',1.5);label(217,111.2,'SHIELD / ARMOUR',1.8)
  label(196.6,133.2,'FWD',1.4);label(235.4,133.2,'AFT',1.4);label(196.6,143.8,'BAL',1.4);label(235.4,143.8,'CHG',1.4)
  // Worn paint where gloves work the switches, and dirt settled around fittings.
  let n=4103
  const r=()=>((n=n*16807%2147483647)/2147483647)
  for(const [x,y,s] of [[86.4,153,5],[124,153,5],[160,127,6],[197,133,5],[237,133,5],[148,150,4],[172,150,4]])for(let i=0;i<46;i++){
   const a=r()*6.3,q=s*(.5+r()*.9)
   c.fillStyle=r()>.4?'rgba(206,196,180,'+(.1+r()*.25)+')':'rgba(24,16,10,'+(.1+r()*.24)+')'
   c.beginPath();c.ellipse(x+Math.cos(a)*q,y+Math.sin(a)*q,.1+r()*.4,.06+r()*.14,r()*3,0,7);c.fill()
  }
  for(const x of [82.5,127,131,190,194,240]){
   const g=c.createLinearGradient(x-1.6,0,x+1.6,0)
   g.addColorStop(0,'#1a0f0800');g.addColorStop(.5,'#1a0f0866');g.addColorStop(1,'#1a0f0800')
   c.fillStyle=g;c.fillRect(x-1.6,109,3.2,48)
  }
 })
 const decal=new T.Mesh(new T.PlaneGeometry(162,64),new T.MeshStandardMaterial({map:marks,transparent:true,depthWrite:false,roughness:.8,polygonOffset:true,polygonOffsetFactor:-2}))
 decal.position.set(161-160,59-140,.06);decal.receiveShadow=true;parent.add(decal)
 const stamp=(text,x,y,z,w,ink='#e8dcc0c8')=>{
  const map=canvas(512,96,c=>{c.font='600 64px "Bahnschrift","Arial Narrow",Arial';c.textAlign='center';c.fillStyle=ink;c.fillText(text,256,70,500)})
  const m=new T.Mesh(new T.PlaneGeometry(w,w*96/512),new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.8,polygonOffset:true,polygonOffsetFactor:-2}))
  m.position.copy(spot(x,y,z+.1));m.receiveShadow=true;parent.add(m)
 }
 stamp('SET',111.5,11.4,26,20);stamp('KPS',208.5,11.4,26,20);stamp('F-44G',66,94.6,12,17,'#2a1c10b0')
 stamp('COUNTERMEASURES',66,176,12,19);stamp('SYSTEMS',33,176,12,17);stamp('LIFE SUPPORT',256,176,12,18);stamp('LOG',288,176,12,14)

 legs(kit)
 return {pivot:hand(gripKit)}
}

// Folds gather behind the knee and at the hip, and fade along the thigh.
// The pilot is the same in every fighter, so each skin is computed only once.
const skins=new Map()
const skin=(key,...shape)=>{if(!skins.has(key))skins.set(key,organic(...shape));return skins.get(key)}
// Built into the kit's separate legs kit when it has one, so they can be hidden.
export function legs(kit){
 const {mats,put,spar}=kit.legs??kit
 const blue=0x3d6c98,seam=0x22405c
 for(const d of [-1,1]){
  const hip=[d*27,-158,168,29],knee=[d*40,-121,18,18.5],ankle=[d*36,-190,-26,14]
  const field=(x,y,z)=>{
   const thigh=capsule(x,y,z,hip,knee),shin=capsule(x,y,z,knee,ankle)
   const along=(z-20)/150,bend=Math.exp(-(((z-34)/22)**2))
   const fold=1.5*Math.sin(z*.34+x*.13*d+2.4*Math.sin(x*.09+y*.07))*(.35+bend)+.8*Math.sin(z*.71-x*.3+y*.16)+.5*Math.sin(x*.5+z*.11)
   return union(thigh,shin,9)-fold*(along<0?.8:1)
  }
  const strap=z=>z>57&&z<66
  put(skin('leg'+d,(x,y,z)=>field(x,y,z)-(strap(z)?1.1:0),[d*36-46,-200,-48],[d*36+46,-80,132],2,(x,y,z)=>strap(z)?0x20282c:Math.abs(x-d*(31+.06*(100-z))-d*19)<.9?seam:blue),mats.cloth)
  // Buckle on the leg restraint
  const t=(61.5-20)/152,x=d*(40-13*t),y=-121-37*t+18.5+10.5*t
  spar([x-5,y+2.4,61.5],[x+5,y+2.4,61.5],8,2,0x8e8a84,[0,1,-.2],mats.metal,.8)
 }
}

// Gloved right hand around the stick. Returned separately so it can move.
export function hand({mats,put,pilotPut=put}){
 const pivot=new T.Vector3(3,-176,34),grip=[3,-92,44]
 const [gx,gy,gz]=grip
 const local=(x,y,z,r)=>[gx+x,gy+y,gz+z,r]
 const turned=(profile,y,tint,material)=>{
  const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),28);g.translate(gx,gy+y,gz);put(g,material,tint)
 }
 turned([[5.4,-22],[6.2,-20],[5.2,-17],[4.8,-8],[5.6,0],[5,8],[6.4,14],[7,19],[6,23],[0,24]],0,0x1b1a19,mats.plastic)
 turned([[2.2,-66],[2.2,-22]],0,0x86817a,mats.metal)
 const boot=[]
 for(let k=0;k<=24;k++)boot.push([15-k*.5+(k%2?1.5:0),-84+k*.9])
 turned(boot,0,0x12110f,mats.rubber)
 turned([[2.5,23],[2.5,25.4],[2,26.4],[0,26.6]],0,0xa3170f,mats.plastic)
 const fingers=[0,1,2,3].map(k=>{
  const y=10.5-k*6.6,r=3.5-k*.17
  return [local(11,y+1,-3,r+.5),local(5.5,y,-10.4,r),local(-5,y-.6,-9,r-.1),local(-8.6,y-1,-1.6,r-.35),local(-4.6,y-1.2,4.2,r-.6)]
 })
 const thumb=[local(13,6,7,4.8),local(6,13.5,9.6,4),local(-2.6,17.4,8,3.4),local(-7.4,18.6,3.6,2.9)]
 const palm=[[local(12,10,0,5.2),local(13,-10,4,5)],[local(11,8,6,5.6),local(14,-12,9,5.6)],[local(13,0,3,6.4),local(19,-14,20,7.6)]]
 const wrist=local(20,-16,22,7.4),elbow=local(58,-62,118,15)
 const chain=(x,y,z,list)=>{
  let v=99
  for(let i=1;i<list.length;i++)v=Math.min(v,capsule(x,y,z,list[i-1],list[i]))
  return v
 }
 const glove=(x,y,z)=>{
  let v=99
  for(const [a,b] of palm)v=union(v,capsule(x,y,z,a,b),5)
  for(const f of fingers)v=union(v,chain(x,y,z,f),1.5)
  v=union(v,chain(x,y,z,thumb),2.4)
  v=union(v,capsule(x,y,z,local(16,-9,13,6.4),wrist),6)
  return v+.16*Math.sin(x*1.5+y*.8)*Math.sin(z*1.2-y*.6)
 }
 const black=0x37322c,pad=0x413b33
 pilotPut(skin('glove',glove,[gx-16,gy-32,gz-18],[gx+34,gy+26,gz+36],.85,(x,y,z)=>{
  // Padded knuckles and the stitched seam down the back of the hand.
  const k=fingers.some(f=>Math.hypot(x-f[0][0]-2,y-f[0][1],z-f[0][2])<4.6)
  return k?0x544b40:y>gy+12&&x<gx+2?pad:black
 }),mats.leather)
 const sleeve=(x,y,z)=>{
  const v=capsule(x,y,z,local(21.5,-18,26,9),elbow)
  const t=(z-gz)/118
  return v-.9*Math.sin(z*.42+x*.3+1.8*Math.sin(y*.2))*(.5+t)-.45*Math.sin(z*.9-y*.5)
 }
 pilotPut(skin('sleeve',sleeve,[gx+6,gy-84,gz+12],[gx+80,gy+2,gz+84],1.6,(x,y,z)=>z<gz+25?0x9c430f:0x3d6c98),mats.cloth)
 return pivot
}
