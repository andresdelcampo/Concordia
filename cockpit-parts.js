import * as T from 'three'
import {legs,hand} from './cockpit-rapier.js'
import {reach} from './cockpit-kit.js'

// Assemblies shared by the bubble-canopy fighters. Every part takes its layout
// pixels from the ship, so the gauges stay where Wing Commander II had them.
const sizes={
 set:[450,84],kps:[450,84],radar:[504,504],eject:[300,84],lock:[216,76],auto:[216,76],
 shell:[440,386],tank:[440,386],armour:[440,386],reserves:[440,386],roster:[500,460],
 fuel:[176,310],power:[176,310],dials:[440,380],gunsWide:[700,74],gunsTall:[52,480],ejectTall:[80,300],notes:[348,216]
}
// Shelf-pack only the instruments a ship carries, to keep each upload small.
export function pack(names){
 const regions={};let x=0,y=0,row=0
 for(const name of names.slice().sort((a,b)=>sizes[b][1]-sizes[a][1])){
  const [w,h]=sizes[name]
  if(x+w>1024){x=0;y+=row+6;row=0}
  regions[name]=[x,y,w,h];x+=w+6;row=Math.max(row,h)
 }
 return {regions,size:[1024,Math.ceil((y+row)/4)*4]}
}

export function parts(kit,gripKit,{left,right,panel},regions,colors){
 const {axis,mats,put,spot,plate,block,turned,screw,screws,knob,spar,pipe,sheet,within,screen,sweep,rand,RoundedBoxGeometry}=kit
 const {base,light,deep}=colors,black=0x100e0d,steel=0x8e8a84
 const P=(x,y,z,w)=>{const a=spot(x,y,z).toArray();if(w)a.push(w);return a}
 const mirror=list=>[...list,...list.slice(0,-1).reverse().map(([x,y,z,w])=>w?[-x,y,z,w]:[-x,y,z])]
 const both=work=>{for(const d of [-1,1])work(d,x=>d<0?x:320-x)}

 // A recessed instrument: hole in the plate, dark surround, lit face.
 const recess=([x0,y0,x1,y1],name,z=0,gain=1.1)=>{
  block(x0-1,y0-1,x1+1,y1+1,z-2,2,0x050505,mats.rubber)
  screen(x0+.7,y0+.7,x1-.7,y1-.7,z-1.1,panel,regions[name],gain)
 }
 const lamp=(box,name,z=0)=>{
  const [x0,y0,x1,y1]=box
  plate(z+.7,{box:[x0-1.4,y0-1.4,x1+1.4,y1+1.4],r:1.2},{depth:1,bevel:.35,tint:0x35322f,material:mats.metal,holes:[{box,r:.6}]})
  screen(x0,y0,x1,y1,z+.35,panel,regions[name],1.25)
 }
 const readout=(box,name,z=0)=>{
  const [x0,y0,x1,y1]=box
  plate(z+.9,{box:[x0-1.5,y0-1.5,x1+1.5,y1+1.5],r:1.4},{depth:1.4,bevel:.4,tint:0x2c2a28,material:mats.metal,holes:[{box,r:.8}]})
  screen(x0,y0,x1,y1,z+.2,panel,regions[name])
 }
 function radar(x,y,r=19.4,z=0){
  turned(x,y,z,[[r,-1.6],[r,.2],[r+.5,.9],[r+1.9,.9],[r+2.8,.2],[r+2.8,0]],0x33302c,mats.metal,72)
  for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;screw(x+(r+1.2)*Math.cos(a),y+(r+1.2)*Math.sin(a),z+.8,.45)}
  screen(x-r-.6,y-r-.6,x+r+.6,y+r+.6,z-1,panel,regions.radar,1.15)
 }
 const button=(x,y,w,h,tint,z=0,on=false)=>{
  block(x-w/2-.8,y-h/2-.8,x+w/2+.8,y+h/2+.8,z+.2,.8,black,mats.rubber,.5)
  block(x-w/2,y-h/2,x+w/2,y+h/2,z+1.3,1.6,tint,on?mats.lamp:mats.plastic,.5)
 }
 // Main displays: housing, pale trim ring, gasket and glass.
 function display(which,[x0,y0,x1,y1],outer,z,depth=8){
  const o=outer??[x0-4,y0-4,x1+4,y1+4]
  plate(z,{box:o,r:3},{tint:base,depth,bevel:1.1,holes:[{box:[x0-1.6,y0-1.6,x1+1.6,y1+1.6],r:2.4}]})
  plate(z-.9,{box:[x0-2.2,y0-2.2,x1+2.2,y1+2.2],r:2.4},{tint:0x8f95a8,material:mats.metal,depth:2,bevel:.4,holes:[{box:[x0-.4,y0-.4,x1+.4,y1+.4],r:2}]})
  block(x0-2,y0-2,x1+2,y1+2,z-3.2,1.4,0x020403,mats.rubber)
  screen(x0+1.6,y0+1.2,x1-1.6,y1-1.2,z-2.8,which<0?left:right,null,1.1)
  for(const x of [o[0]+1.9,o[2]-1.9])for(const y of [o[1]+1.9,(o[1]+o[3])/2,o[3]-1.9])if(x>-4&&x<324)screw(x,y,z,.75)
 }

 // Cabin side below the canopy rail. Heights are measured from the eye.
 function sides(W,rail,{slats=false,pipes=0,accent=0x7e1710}={}){
  for(const d of [-1,1]){
   sweep(rail.map(([z,y])=>[d*W,y,z]),15,7,{tint:base,lip:light,rivets:26})
   const top=z=>{let i=1;while(i<rail.length-1&&rail[i][0]<z)i++;const [a,b]=rail[i-1],[c,e]=rail[i];return b+(e-b)*(z-a)/(c-a)}
   within([d*W,0,reach],[0,0,d],[0,1,0],()=>{
    const u=z=>d*(z-reach)
    const span=rail.map(([z,y])=>[u(z),y-1])
    plate(-2,[[u(rail[0][0]),-206],...span,[u(rail.at(-1)[0]),-206]],{tint:slats?deep:base,depth:6,bevel:.4})
    if(slats)for(let z=rail[0][0]+6;z<rail.at(-1)[0]-4;z+=7){
     const y=top(z)-9
     block(u(z)-1.9,y-72,u(z)+1.9,y,.2,2,0x0c0b0b,mats.rubber,1.4)
    }
    else for(let z=90;z<320;z+=76){
     const y=top(z+30)-16
     plate(0,{box:[Math.min(u(z),u(z+68)),y-46,Math.max(u(z),u(z+68)),y],r:2},{tint:base,depth:2,bevel:.7})
     for(const q of [z+4,z+64])for(const h of [y-4,y-42])screw(u(q),h,0,.9)
    }
    // Shoulder console: switches, breakers, jettison handle.
    const c=150,y=top(c)-(slats?52:22)
    const box=(a,b,e,f)=>({box:[Math.min(u(a),u(e)),b,Math.max(u(a),u(e)),f]})
    plate(6,box(c-70,y-30,c+34,y),{tint:light,depth:8,bevel:1.2})
    plate(7.6,box(c+2,y-24,c+30,y-6),{tint:0xa3170f,depth:3,material:mats.plastic,holes:[box(c+5,y-21.5,c+27,y-8.5)]})
    block(u(c+27),y-21,u(c+5),y-9,6.6,1,black,mats.rubber)
    for(let k=0;k<5;k++)plate(9,[[u(c+6+k*4),y-18],[u(c+10+k*4),y-18],[u(c+12+k*4),y-12],[u(c+8+k*4),y-12]],{depth:2,bevel:.15,tint:k%2?black:0xd09a1c,material:mats.plastic})
    for(let i=0;i<8;i++)for(let j=0;j<3;j++){
     const x=u(c-64+i*7),h=y-7-j*8
     block(x-2.2,h-2.2,x+2.2,h+2.2,6.5,1,black,mats.rubber,.5)
     const g=new T.SphereGeometry(1.2,8,6);g.translate(x,h,7.2)
     const on=rand()>.35;put(g,on?mats.lamp:mats.plastic,on?[0x63d552,0xd23a20,0xe0a030][j]:0x2c100c)
    }
    plate(1,box(60,y-84,250,y-40),{tint:accent,depth:3,bevel:1.4,holes:[box(110,y-74,170,y-52)]})
    block(u(170),y-74,u(110),y-52,-.6,1,black,mats.paint)
   })
   for(let k=0;k<pipes;k++)pipe([[d*(W-5),top(-60)-30-k*11,-60],[d*(W-6),top(60)-32-k*11,60],[d*(W-6),top(180)-58-k*11,180],[d*(W-6),top(320)-58-k*11,320]],3.4,0x2e3a86,mats.plastic)
  }
 }
 function footwell(W,row){
  const top=(axis-row)*(reach+72)/reach
  // Wider than the cabin, so no sky shows between it and the walls.
  sheet([[-W-16,-200,-72],[W+16,-200,-72],[W+16,top,-72],[-W-16,top,-72]],0x0e0b0a,mats.rubber)
  sheet([[-W-16,-200,-72],[W+16,-200,-72],[W+16,-200,335],[-W-16,-200,335]],0x15110f,mats.rubber)
  kit.raise(axis-59)
  for(let j=0;j<11;j++)spar([-34,-150-j*2.2,-66+j*11],[34,-150-j*2.2,-66+j*11],7,3,0x7c3a14,[0,1,.35])
  for(const d of [-1,1]){
   spar([d*38,-146,-70],[d*38,-174,56],4,6,0x2a201a,[0,1,0])
   pipe([[d*38,-104,-12],[d*56,-120,-20],[d*88,-116,-30],[d*120,-128,-40]],2.1,0x161412)
  }
  legs(kit);kit.raise(0)
 }
 const stick=(x=0,y=0)=>{
  gripKit.raise(axis-59+y,x)
  const pivot=hand(gripKit);gripKit.raise(0);pivot.x+=x;pivot.y+=axis-59+y
  return pivot
 }
 const pad=(x,y,z,w,h,l,tint=0xc2590d)=>put(new RoundedBoxGeometry(w,h,l,6,Math.min(w,h,l)*.42).translate(x,y,z),mats.leather,tint)
 // Ejection seat in front of a solid bulkhead, with the canopy open above it.
 function seat(W,rim){
  within([0,0,338],[-1,0,0],[0,1,0],()=>{
   plate(0,[[-W-4,-200],[W+4,-200],[W+4,rim[0]],[W*.72,rim[1]],[W*.4,rim[2]],[-W*.4,rim[2]],[-W*.72,rim[1]],[-W-4,rim[0]]],{tint:base,depth:10,bevel:1.2})
   for(const d of [-1,1]){turned(d*62,rim[2]-22,0,[[12,0],[12,2],[10,3],[9,1],[0,1]],0x2b2723,mats.metal,32);for(let k=0;k<5;k++)screw(d*(50+k*20),rim[0]-12,0,1)}
   plate(1.5,{box:[-20,rim[2]-32,20,rim[2]-12],r:2},{tint:light,depth:2})
   for(let k=0;k<9;k++)block(-16+k*4-1,rim[2]-29,-16+k*4+1,rim[2]-15,1.8,1,black,mats.rubber,.6)
  })
  for(const d of [-1,1]){pad(d*34,-34,238,34,52,22);pad(d*58,-104,236,46,82,26);spar([d*86,-190,250],[d*64,-12,262],8,10,0x2a2622,[0,0,-1],mats.metal)}
  pad(0,-22,236,52,62,24);pad(0,-104,240,74,84,22);pad(0,-166,180,120,26,110)
 }
 // The two-seaters end in a turret: a ring window behind a gun tracking set.
 function turret(W){
  const ring=(rx,ry,y,z)=>{const list=[];for(let i=0;i<16;i++){const a=i*Math.PI/8;list.push([rx*Math.cos(a),y+ry*Math.sin(a),z])}return list}
  within([0,0,338],[-1,0,0],[0,1,0],()=>{
   const hole=[];for(let i=0;i<40;i++){const a=i*Math.PI/20;hole.push([128*Math.cos(a),8+70*Math.sin(a)])}
   const dome=[[-W-4,-206],[W+4,-206]];for(let i=0;i<=28;i++){const a=i*Math.PI/28;dome.push([(W+4)*Math.cos(a),-30+128*Math.sin(a)])}
   plate(0,dome,{tint:base,depth:12,bevel:1.2,holes:[hole]})
   for(let i=0;i<20;i++){const a=(i+.5)*Math.PI/10;turned(138*Math.cos(a),8+79*Math.sin(a),0,[[1.8,0],[1.6,.8],[0,1]],steel,mats.metal,14)}
  })
  sweep([...ring(131,73,8,334),ring(131,73,8,334)[0]],12,6,{tint:light,lip:light})
  sweep([...ring(58,40,4,352),ring(58,40,4,352)[0]],5,4,{tint:base,lip:light})
  for(const [a,b] of [[.5,.5],[2.64,2.64],[-.8,-.8],[-2.34,-2.34]])spar([58*Math.cos(a),4+40*Math.sin(a),352],[128*Math.cos(b),8+70*Math.sin(b),342],4,4,base,[0,0,-1])
  within([0,-74,262],[-1,0,0],[0,1,0],()=>{
   plate(0,{box:[-46,-34,46,34],r:5},{tint:base,depth:26,bevel:1.6,holes:[{x:0,y:0,r:26}]})
   turned(0,0,0,[[25.6,-2],[25.6,.4],[26.4,1.2],[28.6,1.2],[29.6,.2],[29.6,0]],0x33302c,mats.metal,56)
   screen(-26.4,-26.4,26.4,26.4,-1.2,panel,regions.radar,1.15)
   for(let k=0;k<8;k++){button(-38,-24+k*6.8,4,3.4,k<5?0xd24a20:0x3a120c,0,k<5);button(38,-24+k*6.8,5,5.4,[0xc32a18,0xc32a18,0xd8a52a,0xd8a52a,0xd8a52a,0x4fc84a,0x4fc84a,0x4fc84a][k],0,k<6)}
   screws(0,-42,-30,42,30,1)
  })
  for(const d of [-1,1])within([d*104,-92,268],[-1,0,d*.35],[0,1,0],()=>{
   plate(0,{box:[-32,-16,32,16],r:3},{tint:light,depth:12,bevel:1.2,holes:[{box:[-27,-11,27,11],r:1.4}]})
   block(-28,-12,28,12,-2,2,black,mats.rubber)
   for(let i=0;i<8;i++)for(let j=0;j<3;j++)button(-21+i*6,-6+j*6,3.4,3.2,j?0x9c1c12:0x4fc84a,-1.6,rand()>.4)
  })
  spar([0,-110,262],[0,-200,270],18,14,0x2a2622,[0,0,-1],mats.metal)
 }
 return {P,mirror,both,recess,lamp,readout,radar,button,display,sides,footwell,stick,seat,turret,black,steel}
}
