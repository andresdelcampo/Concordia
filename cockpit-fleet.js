import {parts,pack} from './cockpit-parts.js'

// The bubble-canopy fighters. Outlines, window shapes and gauge positions are
// measured from the Wing Commander II layouts and modelled afresh.
const common=['set','kps','radar','eject','lock','auto']

// F-57A Sabre: blue-violet arch, two canopy posts and a low windscreen ring.
const sabreKit=pack([...common,'shell','tank','gunsTall'])
export const sabre={axis:59,...sabreKit,window:[[0,60],[40,52],[84,34],[160,23],[236,34],[280,52],[320,60],[320,120],[298,120],[242,102],[78,102],[22,120],[0,120]],flood:[44,-40],glow:[116,-100],
 build(kit,gripKit,screens,parent){
  const base=0x6a6abc,light=0xa6a8d8,deep=0x3c3c7c
  const {plate,block,sweep,knob,screws,screw,mats}=kit
  const {P,mirror,both,recess,lamp,readout,radar,button,display,sides,footwell,stick,turret}=parts(kit,gripKit,screens,sabreKit.regions,{base,light,deep})
  const holes=[[82.5,117,123.5,153],[196.5,117,237.5,153],[127,108,131,152.4],[189,108,193,152.4]]
  plate(0,[[-12,121.5],[22,121.5],[78,103.5],[242,103.5],[298,121.5],[332,121.5],[332,131],[240,131],[240,161],[200,155.5],[160,154.4],[120,155.5],[80,161],[80,131],[-12,131]],{tint:base,depth:10,bevel:1.2,holes:[...holes.map(box=>({box,r:1})),{x:160,y:132.5,r:19.6}]})
  recess(holes[0],'shell');recess(holes[1],'tank');recess(holes[2],'gunsTall');recess(holes[3],'gunsTall')
  for(const x of [134.4,185.6])block(x-.5,106,x+.5,153,.3,.8,deep,mats.paint,.2)
  radar(160,132.5)
  lamp([79.5,106.5,97.5,112.7],'lock');lamp([101,106.5,123.5,112.7],'eject');lamp([196.5,106.5,219,112.7],'eject');lamp([222.5,106.5,240.5,112.7],'auto')
  block(141,107.4,179,111.4,.6,1,0x0d0b0a,mats.plastic,.4)
  for(let i=0;i<12;i++)button(143.6+i*3,109.4,1.6,2.2,i%2?0xd8a52a:0xb3261a,0,true)
  for(const x of [139.4,180.6]){button(x,114.8,4,2.6,0xc3301c,0,true);knob(x,150.4,0,1.8)}
  both((d,X)=>{
   readout([Math.min(X(42),X(77)),121.2,Math.max(X(42),X(77)),127.4],d<0?'kps':'set')
   for(let i=0;i<5;i++)button(X(60+i*3.6),i>2?112.8:115.8,2.4,1.8,i<3?0xd8b02a:0xc3301c,0,true)
   display(d,[Math.min(X(3.6),X(78)),132,Math.max(X(3.6),X(78)),198.5],[Math.min(X(-8),X(81.6)),129.6,Math.max(X(-8),X(81.6)),210],2,3.5)
   button(X(91),157.4,4.6,2.6,0xb3261a)
   plate(1,{box:[Math.min(X(81),X(87)),161,Math.max(X(81),X(87)),212],r:1},{tint:light,depth:8})
   for(let y=166;y<200;y+=8)screw(X(84),y,1,.7)
   // Posts run back over the pilot's head.
   sweep([P(X(70),38,9,20),P(X(60),8,20,22),[d*70,68,86,24],[d*82,72,190,22],[d*104,50,330,20]],22,8,{tint:base,lip:light,rivets:26})
  })
  sweep(mirror([[-164,-72,14,24],P(-14,86,16,25),P(0,72,17,24),P(28,50,19,21),P(57,36.5,20,18),P(84,28,21,15),P(120,19.5,22,14),P(160,16.5,22,14)]),20,8,{tint:base,lip:light,rivets:30})
  sweep(mirror([P(98,112,-34),P(108,101,-34),P(124,91,-34),P(142,86,-34),P(160,84.5,-34)]),6,4,{tint:base,lip:light})
  block(76,104,244,108,-9,20,deep)
  sides(171,[[-60,-100],[10,-76],[90,-50],[200,-46],[338,-46]])
  footwell(171,122);turret(171)
  return {pivot:stick()}
 }}

// A-17D Broadsword: the wide green greenhouse with a flat header.
const broadswordKit=pack([...common,'armour','reserves','gunsWide'])
export const broadsword={axis:66,...broadswordKit,window:[[0,0],[320,0],[320,102],[262,114],[240,108],[200,108],[190,100],[128,100],[120,108],[80,108],[58,114],[0,102]],flood:[44,-38],glow:[116,-92],
 build(kit,gripKit,screens,parent){
  const base=0x6f8f4a,light=0xb2c48c,deep=0x35592a
  const {plate,block,sweep,knob,screw,sheet,turned,mats}=kit
  const {P,mirror,both,recess,lamp,readout,radar,button,display,sides,footwell,stick,turret,steel}=parts(kit,gripKit,screens,broadswordKit.regions,{base,light,deep})
  const holes=[[90.5,115.5,131,150.5],[189,115.5,229.5,150.5],[130,104.6,190,111]]
  plate(0,[[-12,127],[11,127],[21,117.4],[78,117.4],[84,110.6],[120,110.6],[128,101],[192,101],[200,110.6],[236,110.6],[242,117.4],[299,117.4],[309,127],[332,127],[332,132],[238,132],[238,161],[200,156],[160,155],[120,156],[82,161],[82,132],[-12,132]],{tint:base,depth:10,bevel:1.2,holes:[...holes.map(box=>({box,r:1})),{x:160,y:133.5,r:19.6}]})
  recess(holes[0],'armour');recess(holes[1],'reserves');recess(holes[2],'gunsWide')
  radar(160,133.5);for(const x of [139.6,180.4]){knob(x,151.6,0,1.7);knob(x,116.4,0,1.4)}
  both((d,X)=>{
   const order=(a,b)=>[Math.min(X(a),X(b)),Math.max(X(a),X(b))]
   let [a,b]=order(24,58);readout([a,120.6,b,126.8],d<0?'kps':'set')
   ;[a,b]=order(64,82);lamp([a,121,b,127],d<0?'lock':'auto')
   ;[a,b]=order(3,79.4);display(d,[a,133,b,198.5],[order(-8,82.6)[0],130.4,order(-8,82.6)[1],210],2,3.5)
   button(X(83.4),114.6,2.8,2.2,0xd23a20,0,true)
   for(let i=0;i<3;i++)button(X(93.6+i*5),154.2,3.2,2.6,0xb3261a)
   // Ribbed latch beside each screen
   for(let k=0;k<9;k++)block(X(86)-1.7,134+k*2.5,X(86)+1.7,135.7+k*2.5,2.2,2.2,0xb9bdb4,mats.metal,.5)
   ;[a,b]=order(81.4,87);plate(1,{box:[a,161,b,212],r:1},{tint:light,depth:8})
   // Sill deck between the frame and the panel
   sheet([[d*172,-38,20],P(X(-30),103,0),P(X(0),104,-8),P(X(64),116,-30),P(X(40),124,-12),P(X(-12),129,-8),[d*172,-50,20]],base)
   // Arch, then the struts that sweep up and back from its corners.
   sweep([P(X(-14),120,-22,22),P(X(14),118,-20,20),P(X(29),102,-14,17),P(X(39),84,0,14),P(X(55),62,13,13),P(X(80),42,17,13),P(X(106),29.5,20,13),P(X(124),25.6,21,11)],13,7,{tint:base,lip:light,rivets:30})
   sweep([P(X(114),28,21,11),P(X(101),11,26,15),[d*64,72,70,20],[d*70,80,170,20],[d*80,74,334,20]],16,7,{tint:base,lip:light,rivets:30})
   sweep([[d*170,-30,30],[d*164,34,52],[d*130,74,88],[d*70,86,108]],16,8,{tint:deep,lip:base,rivets:26})
   sweep([[d*166,-34,196],[d*158,40,196],[d*76,82,196]],7,6,{tint:base,lip:light})
  })
  sweep([P(116,25.4,22),P(160,25,22),P(204,25.4,22)],10,7,{tint:base,lip:light})
  plate(34,{box:[145,27.4,175,37.4],r:1.6},{tint:light,depth:8,bevel:.8,holes:[{box:[148,29.4,172,35.6],r:.8}]})
  recess([148,29.4,172,35.6],'eject',34)
  sides(172,[[-60,-92],[10,-50],[100,-40],[200,-40],[338,-40]],{accent:0x2a3f24})
  footwell(172,122);turret(172)
  return {pivot:stick()}
 }}

// F-54C Epee: a single copper hoop over two high-set screens.
const epeeKit=pack([...common,'shell','tank','gunsWide'])
export const epee={axis:47,...epeeKit,window:[[30,115],[40,78],[60,52],[90,32],[125,21],[160,17],[195,21],[230,32],[260,52],[280,78],[290,115],[272,90],[256,75],[212,75],[200,84],[184,90],[136,90],[120,84],[108,75],[64,75],[48,90]],flood:[40,-40],glow:[66,-66],
 build(kit,gripKit,screens,parent){
  const base=0xae7248,light=0xd89c68,deep=0x573522
  const {plate,block,sweep,knob,screw,turned,mats,spar,within}=kit
  const {P,mirror,both,recess,lamp,readout,radar,button,display,sides,footwell,stick,seat}=parts(kit,gripKit,screens,epeeKit.regions,{base,light,deep})
  plate(0,[[133,91],[187,91],[187,155],[183,158],[137,158],[133,155]],{tint:base,depth:8,bevel:1,holes:[{x:160,y:124.4,r:19.6},{box:[139,147.4,181,151.4],r:.8}]})
  radar(160,124.4);recess([139,147.4,181,151.4],'gunsWide')
  lamp([138.6,94.6,154.6,100.4],'lock');lamp([165.4,94.6,181.4,100.4],'auto')
  button(160,97.4,4.6,4,0xe8b93a,0,true)
  for(const x of [138.6,181.4])for(let k=0;k<8;k++)button(x,111+k*2.9,1,1.2,k<5?0xd23a20:0x34100c,0,k<5)
  for(const x of [140.4,179.6]){button(x,106.4,2.6,2.6,0xe08a2a,0,true);knob(x,143.6,0,1.5)}
  both((d,X)=>{
   const order=(a,b)=>[Math.min(X(a),X(b)),Math.max(X(a),X(b))]
   plate(5,[[X(47),160],[X(47),93],[X(49),86],[X(55),80],[X(65),76.4],[X(108),76.4],[X(115),79],[X(121),84.4],[X(134),84.6],[X(135.6),87],[X(135.6),158],[X(133),160]],{tint:base,depth:4,bevel:1.1,holes:[{box:[order(54,131)[0],89.4,order(54,131)[1],157],r:2.4}]})
   let [a,b]=order(55,130);display(d,[a+2,92,b-2,154.6],[a-.6,89.6,b+.6,156.8],5.2,5)
   ;[a,b]=order(70.5,104);readout([a,80.6,b,86.8],d<0?'kps':'set',5)
   for(const x of [61,113])button(X(x),84,2.8,2.4,0xd23a20,5,true)
   // Lower instruments
   ;[a,b]=order(50,97.6);plate(6,{box:[a,161,b,212],r:2},{tint:base,depth:10,bevel:1,holes:[{box:[order(53.6,94)[0],164,order(53.6,94)[1],199],r:1.2}]})
   ;[a,b]=order(53.6,94);recess([a,164,b,199],d<0?'shell':'tank',6)
   // Keypads angled on the cabin sides
   within([d*128,-118,36],[d*-.0+1,0,d*.55],[0,.8,-.6],()=>{
    plate(0,{box:[-20,-13,20,13],r:2},{tint:light,depth:8,bevel:1,holes:[{box:[-16,-9.6,16,9.6],r:1}]})
    block(-17,-10,17,10,-1.6,2,0x0c0a09,mats.plastic)
    for(let i=0;i<4;i++)for(let j=0;j<3;j++)button(-11.4+i*7.6,-6+j*6,5,3.6,(i+j)%4===1?0xc9c4ba:0xb3261a,-1.4,(i*j)%3===1)
   })
   sweep([[d*52,74,200],[d*112,52,262],[d*160,-30,330]],14,8,{tint:base,lip:light,rivets:24})
  })
  sweep(mirror([[-172,-104,34,22],P(0,136,8,21),P(13,127,5,20),P(22,112,4,18),P(29,94,5,15),P(38,76,7,13),P(52,57,10,12),P(74,38,14,12),P(108,21.5,18,11.5),P(134,15.4,20,11),P(160,13.6,20,11)]),13,7,{tint:base,lip:light,rivets:24})
  plate(32,{box:[145.6,17.4,174.4,26.6],r:1.6},{tint:light,depth:8,bevel:.8,holes:[{box:[148.6,19,171.4,25],r:.8}]})
  recess([148.6,19,171.4,25],'eject',32)
  sides(164,[[-100,-118],[0,-94],[90,-72],[200,-62],[338,-40]],{slats:true})
  footwell(164,126);seat(164,[-34,30,44])
  return {pivot:stick()}
 }}

// P-64C Ferret: gray double hoop around one large centre screen.
const ferretKit=pack([...common,'roster','fuel','power','dials','ejectTall'])
export const ferret={axis:68,...ferretKit,single:true,window:[[20,104],[34,82],[54,55],[80,30],[115,12],[160,6],[205,12],[240,30],[266,55],[286,82],[300,104],[268,110],[226,97],[200,94],[120,94],[94,97],[52,110]],flood:[62,-40],glow:[0,-62],
 build(kit,gripKit,screens,parent){
  const base=0x77787b,light=0xa9aaac,deep=0x3b3c3f
  const {plate,block,sweep,knob,screw,screws,turned,mats,within}=kit
  const {P,mirror,both,recess,lamp,readout,radar,button,display,sides,footwell,stick,seat}=parts(kit,gripKit,screens,ferretKit.regions,{base,light,deep})
  const tall=[[56,129,63.4,157],[256.6,129,264,157]]
  plate(0,[[51,161],[51,113],[94,98.4],[226,98.4],[269,113],[269,161]],{tint:base,depth:9,bevel:1.2,holes:[{x:92.6,y:137.6,r:19.6},{box:[203,113,250,158],r:1.2},...tall.map(box=>({box,r:.8}))]})
  display(1,[123.4,99.4,196.6,163],[119,95,201,168],6,10)
  radar(92.6,137.6);recess([203,113,250,158],'roster');for(const box of tall)recess(box,'ejectTall')
  lamp([98.6,102.6,116.4,108.4],'auto');lamp([203.6,102.6,221.4,108.4],'auto');lamp([83.6,111.6,101.4,116.2],'lock')
  for(const x of [79.6,105.6])button(x,114,2.2,2.2,0xa3402a)
  for(const x of [72.6,112.6])knob(x,155,0,1.7)
  both((d,X)=>{
   button(X(89),107,5,2.2,0xd23a20,0,true)
   for(const x of [57,62])for(const y of [117,122])button(X(x),y,2,2,0xc3301c,0,true)
   sweep([P(X(44),73.4,10),P(X(70),71.4,-6),P(X(97),70.4,-37)],7,5,{tint:base,lip:light})
   // The post that drops to the cabin wall
   sweep([P(X(12),110,10,12),P(X(8),132,18,11),[d*150,-96,40,11]],11,6,{tint:base,lip:light})
   sweep([[d*62,74,170],[d*128,44,236],[d*164,-30,330]],13,8,{tint:base,lip:light,rivets:24})
   within([d*140,-104,52],[1,0,d*.9],[0,.9,-.4],()=>{
    plate(0,{box:[-15,-20,15,20],r:2},{tint:light,depth:8,bevel:1,holes:[{box:[-11.6,-16,11.6,16],r:1}]})
    block(-12.4,-17,12.4,17,-1.6,2,0x0c0a09,mats.plastic)
    for(let i=0;i<4;i++)for(let j=0;j<6;j++)button(-8+i*5.4,-13+j*5.2,3.4,3,d<0?0xc3401c:0x4fb83a,-1.4,(i*3+j)%4!==0)
   })
  })
  sweep(mirror([[-169,-77,108,18],P(-26,121,10,22),P(0,120,9,20),P(14,112,8,18),P(22,99,6,15),P(32,84,6,13),P(48,59,9,12),P(74,32,14,11.5),P(110,10.6,18,11),P(136,4,20,10),P(160,2,20,10)]),12,7,{tint:base,lip:light,rivets:26})
  sweep(mirror([P(78,112,-30),P(82,94,-30),P(90,77,-30),P(104,61,-30),P(126,48,-30),P(144,43.4,-30),P(160,42,-30)]),6,5,{tint:base,lip:light})
  // The side stick stays clear of the centre screen, as in the original.
  // Fuel and power columns, set speed plate, clock panel
  plate(8,{box:[47.6,161.4,95.4,212],r:2},{tint:light,depth:12,bevel:1,holes:[{box:[51,168,68.4,198],r:.8},{box:[73.4,168,90.8,198],r:.8}]})
  recess([51,168,68.4,198],'fuel',8);recess([73.4,168,90.8,198],'power',8)
  plate(8,{box:[224.6,161.4,272.4,212],r:2},{tint:light,depth:12,bevel:1,holes:[{box:[228.4,165,268,198],r:1.4}]})
  recess([228.4,165,268,198],'dials',8)
  plate(2,{box:[138,166,182,187],r:1.6},{tint:base,depth:6,bevel:.8,holes:[{box:[141,168.2,179,175.6],r:.8},{box:[141,177.6,179,185],r:.8}]})
  recess([141,168.2,179,175.6],'set',2);recess([141,177.6,179,185],'kps',2)
  sides(168,[[-100,-92],[0,-86],[90,-78],[200,-66],[338,-40]],{slats:true,pipes:2,accent:0x35373b})
  footwell(168,129);seat(168,[-34,30,46])
  return {pivot:stick(95,-10)}
 }}
