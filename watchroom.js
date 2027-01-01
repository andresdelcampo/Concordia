import {panelize} from './surfaces.js'
import * as T from 'three'
import {group,box,batch,tube,hull} from './models.js'

const navy=0x152334,black=0x090f17,pad=0x202935,trim=0x435369,ice='#92e5ff',amber='#ffba65'
import {signal} from './command-watch.js'
import {officer,rounded} from './officers.js'
import {stationLight} from './crew-materials.js'
import {terminal,tactical} from './terminals.js'
import {stations} from './bridge-stations.js'
import {keyboard,deck as tray} from './keyboard.js'
export function watchroom(ship){
 const g=group(ship),shell=group(g,0,-1.7,0)
 g.scale.setScalar(.31)
 box(shell,0x344c81,0,-.12,0,12,.24,12)
 box(shell,black,0,3.54,0,12,.18,12)
 box(shell,navy,0,.39,-5,12,.78,.42)
 box(shell,trim,0,.81,-5,12,.08,.5)
 box(shell,navy,0,3.23,-4.55,12,.5,1.2)
 for(let n=-5;n<=5;n++){
  rounded(shell,trim,n*.943,3.126,-3.94,.923,.232,.057,.024)
  box(shell,black,n*.943,3.123,-3.9,.85,.155,.05)
  // Overhead breaker banks alternate with recessed air returns.
  const x=n*.943
  if(n%3){
   for(let k=-8;k<=8;k++)box(shell,trim,x+k*.045,3.123,-3.861,.012,.123,.033).rotation.y=.38
  }else{
   for(let k=-5;k<=5;k++){
    box(shell,trim,x+k*.068,3.115,-3.861,.049,.078,.026).rotation.x=.29
    box(shell,k%3===0?amber:ice,x+k*.068,3.173,-3.87,.031,.014,.008)
   }
  }
  for(const d of [-1,1])for(const h of [3.05,3.2])
   tube(shell,black,x+d*.441,h,-3.905,.009,.009,.02,8)
  box(shell,black,x,2.991,-4.01,.934,.052,.25)
  box(shell,trim,x,2.963,-4.03,.916,.018,.062)
  box(shell,black,n*.943,.84,-4.73,.91,.134,.115)
  box(shell,ice,n*.943,.85,-4.665,.54,.014,.026)
 }
 for(let j=0;j<20;j++)box(shell,black,0,.001,-4.5+j*.47,10,.003,.012)
 box(shell,ice,0,2.978,-4.08,11,.023,.052)
 for(const d of [-1,1]){
  box(shell,navy,d*5.48,1.7,0,.34,3.5,10)
  for(let j=0;j<10;j++){
   box(shell,trim,d*5.23,1.7,j-4.5,.17,3.52,.24)
   const z=j-4.5
   rounded(shell,black,d*5.127,1.9,z,.064,.74,.147,.027)
   rounded(shell,ice,d*5.094,1.9,z,.023,.55,.058,.011)
   for(const h of [1.58,2.22])box(shell,trim,d*5.086,h,z,.024,.038,.128)
   if(j<9){
    // Gasketed service covers between the frame ribs.
    rounded(shell,black,d*5.295,1.66,z+.5,.078,1.6,.716,.036)
    rounded(shell,trim,d*5.255,1.66,z+.5,.047,1.54,.663,.023)
    rounded(shell,navy,d*5.224,1.66,z+.5,.029,1.497,.623,.014)
    for(const h of [1,2.31])for(const side of [-1,1])
     tube(shell,trim,d*5.204,h,z+.5+side*.258,.017,.017,.02,8).rotation.y=Math.PI/2
    for(let k=0;k<8;k++)box(shell,black,d*5.2,1.91+k*.038,z+.5,.026,.021,.48).rotation.z=d*.38
    box(shell,black,d*5.2,1.56,z+.5,.039,.183,.47)
    for(let k=0;k<6;k++){
     box(shell,trim,d*5.174,1.55,z+.32+k*.072,.03,.084,.049)
     box(shell,(k+j)%5?0x50898e:amber,d*5.153,1.615,z+.32+k*.072,.014,.014,.043)
    }
    for(const h of [1.12,1.28])box(shell,trim,d*5.194,h,z+.5,.038,.025,.44)
    for(const side of [-1,1])tube(shell,trim,d*5.178,1.2,z+.5+side*.19,.019,.019,.182,10).rotation.x=0
   }
   box(shell,black,d*2.6,3.41,j-4.5,5.1,.12,.19)
  }
  for(const x of [1.95,4.52]){
   const strut=group(shell,x*d,1.85,-4.83)
   strut.rotation.x=.38;strut.rotation.z=-d*.29
   rounded(strut,0x8597b4,0,0,0,.205,3.2,.37,.025)
   for(const side of [-1,1]){
    rounded(strut,black,side*.098,0,.033,.035,3.13,.345,.013)
    rounded(strut,trim,side*.109,0,.089,.025,3.11,.204,.009)
    tube(strut,0x92a1ae,side*.062,0,.192,.013,.013,2.91).rotation.x=0
   }
   for(const end of [-1,1]){
    rounded(strut,trim,0,end*1.14,.039,.266,.24,.43,.024)
    rounded(strut,black,0,end*1.14,.261,.201,.166,.024,.009)
    for(const side of [-1,1])for(const dy of [-.05,.05])
     tube(strut,0xa9b8c5,side*.068,end*1.14+dy,.276,.014,.014,.014,6)
   }
   for(let j=-3;j<=3;j++){
    box(strut,black,0,j*.422,.204,.156,.016,.018)
    box(strut,0x91a3ae,.041,j*.422+.025,.211,.014,.014,.011)
   }
   box(strut,black,0,0,.19,.086,3,.023)
   box(strut,ice,.082*d,0,.19,.012,2.1,.02)
   batch(strut)
  }
  for(const x of [1.4,3.7]){
   box(shell,0x7d8499,d*x,3.32,0,.42,.14,9)
   box(shell,ice,d*x,3.24,0,.125,.02,8.94)
  }
  box(shell,trim,d*.66,.005,0,.052,.012,6)
  box(shell,amber,d*.72,.006,0,.015,.013,6)
 }
 // Continuous console apron, raised aft gallery and access ladder.
 for(let j=-20;j<=20;j++){
  const t=j*.065
  box(shell,trim,4.51*Math.sin(t),.73,.63-4.51*Math.cos(t),.35,.16,.3).rotation.y=-t
 }
 box(shell,trim,0,1.4,4.28,10,.18,2.4)
 for(let j=-5;j<=5;j++)box(shell,trim,j,1.93,3.14,.043,.95,.043)
 for(const y of [1.9,2.4])box(shell,ice,0,y,3.14,10,.035,.035)
 for(const x of [-4.6,-4.05])box(shell,trim,x,.86,2.95,.055,1.72,.055)
 for(let j=1;j<=6;j++)box(shell,trim,-4.325,j*.24,2.95,.58,.047,.09)
 const boards=[]
 // One red tactical board. The storage repeater lives on the Repair Deck.
 for(const d of [-1]){
  const board=group(shell,d*4.56,2.14,-3.61)
  // Yaw toward the operators without rolling the display.
  board.rotation.y=-d*.94
  for(const x of [-.61,.61]){
   tube(board,trim,x,.98,-.09,.043,.043,.84).rotation.x=0
   rounded(board,black,x,.672,-.06,.15,.19,.16,.022)
   tube(board,trim,x,.67,.026,.045,.045,.028)
  }
  box(board,trim,0,0,0,1.97,1.39,.14)
  rounded(board,black,0,0,.075,1.91,1.31,.048,.023)
  batch(board)
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=1024
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const bezel=new T.Mesh(new T.PlaneGeometry(1.83,1.22),new T.MeshBasicMaterial({map}))
  bezel.position.z=.103;board.add(bezel)
  // Hover halo, as on the desk consoles.
  const halo=new T.Mesh(new T.PlaneGeometry(1.93,1.32),new T.MeshBasicMaterial({color:0x65ddff,transparent:true,opacity:.17,blending:T.AdditiveBlending,depthWrite:false}))
  halo.position.z=.107;halo.visible=false;board.add(halo);bezel.userData.halo=halo
  boards.push({map,port:d<0,bezel})
 }
 // Removable floor panels, fasteners and recessed aisle channels.
 for(let j=0;j<20;j++){
  const z=-4.265+j*.47
  for(const d of [-1,1]){
   for(const x of [.58,.84,2.24,2.38,3.78]){
    if(x!==.84)box(shell,black,d*x,.003,z,.008,.004,.46)
    for(const h of [-.184,.184])tube(shell,black,d*(x-.033),.006,z+h,.011,.011,.006,8).rotation.x=0
   }
   box(shell,black,d*.688,.004,z,.13,.004,.46)
   for(let k=-3;k<=3;k++)box(shell,trim,d*.688,.009,z+k*.058,.045,.009,.024)
  }
 }
 batch(shell);panelize(shell,3.8)
 const lights=[]
 for(const [x,y,z,c] of [[0,2.6,-2,0xc8dbff],[-3.1,1.4,-3,0x74ffce],[3.1,1.4,-3,0x74ffce],[0,2.7,.5,0xffba70]]){
  const lamp=new T.PointLight(c,.22,1.65)
  lamp.position.set(x,y,z);shell.add(lamp);lights.push(lamp)
 }
 const shadow=document.createElement('canvas');shadow.width=shadow.height=128
 const ctx=shadow.getContext('2d'),fade=ctx.createRadialGradient(64,64,0,64,64,64)
 fade.addColorStop(0,'rgba(0,4,10,.94)');fade.addColorStop(1,'rgba(0,4,10,0)')
 ctx.fillStyle=fade;ctx.fillRect(0,0,128,128)
 const contact=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadow),transparent:true,depthWrite:false})
 // Console screens in watch order, then the radar board: pick targets for the captain.
 const screens=[],operators=[]
 const crew=stations.map(([x,z,yaw],i)=>{
  const desk=group(shell,x,0,z)
  desk.rotation.y=yaw
  const operator=group(desk)
  operators.push(operator)
  const press=keyboard(operator),animate=officer(operator,i,press)
  // The sunlight's shadows are coarser than a person: see officers.js for theirs.
  operator.traverse(m=>{m.castShadow=false})
  const frame=stationLight(operator,{side:Math.sign(x),screen:[0xa5dcec,0xa5dcec,0x8fe8b0,0xa5dcec,0xf0c088,0xa5dcec][i]})
  // Soft contact under the seat pedestal and the desk.
  const shadows=group(desk)
  for(const [offset,w,h] of [[.65,.53,.44],[.02,1.18,.52]]){
   const shade=new T.Mesh(new T.PlaneGeometry(w*2,h*2),contact)
   shade.position.set(0,.016,offset);shade.rotation.x=-Math.PI/2;shadows.add(shade)
  }
  // The worktop is notched for a keyboard tray at elbow height, just above
  // the lap. The side wings keep the switch banks at the height of the glass.
  hull(desk,navy,0,.43,[[-.48,.61,.41],[-.26,.79,.43],[-.02,.76,.4]])
  rounded(desk,trim,0,.825,-.155,1.59,.065,.32,.027)
  rounded(desk,black,0,.864,-.09,1.495,.034,.17,.012)
  for(const d of [-1,1]){
   rounded(desk,trim,d*.605,.825,.1,.38,.065,.43,.027)
   rounded(desk,black,d*.593,.864,.1,.31,.034,.37,.012)
   // Wing cheeks down to the tray and the runners that carry it.
   rounded(desk,navy,d*.424,.755,.13,.026,.17,.35,.01)
   box(desk,black,d*.408,.7,.14,.012,.026,.3)
   box(desk,ice,d*.4095,.775,.14,.002,.005,.2)
  }
  rounded(desk,black,0,.752,-.012,.83,.16,.03,.01)
  box(desk,ice,0,.79,.004,.62,.004,.003)
  for(const d of [-1,1]){
   for(let j=0;j<3;j++){
    const x=d*(.49+j*.093)
    tube(desk,trim,x,.899,.177,.034,.036,.038).rotation.x=0
    box(desk,ice,x,.92,.19,.004,.003,.025)
    for(let k=0;k<5;k++){
     box(desk,0x263344,x,.894,.084-k*.044,.079,.023,.039)
     box(desk,k===j?amber:k%2?'#3ae28c':0x53636a,x,.907,.084-k*.044,.058,.004,.009)
    }
   }
  }
  // Footwell, ventilation and cable glands below each station.
  for(const d of [-1,1]){
   rounded(desk,black,d*.535,.385,.08,.374,.51,.083,.035)
   rounded(desk,trim,d*.535,.385,.126,.336,.465,.031,.015)
   rounded(desk,navy,d*.535,.385,.146,.302,.435,.024,.012)
   for(let j=0;j<9;j++)box(desk,black,d*.535,.24+j*.023,.161,.247,.012,.013)
   for(const side of [-1,1])for(const y of [.19,.58])
    tube(desk,trim,d*.535+side*.124,y,.162,.009,.009,.01,8)
   for(let k=0;k<3;k++){
    const x=d*(.253+k*.032)
    tube(desk,k===1?trim:black,x,.35,.088,.013,.013,.57,10).rotation.x=0
    for(const y of [.19,.61])box(desk,trim,x,y,.086,.034,.023,.042)
   }
   rounded(desk,black,d*.605,.81,.322,.36,.074,.045,.02)
   box(desk,ice,d*.605,.774,.314,.24,.005,.009)
  }
  rounded(desk,black,0,.058,0,1.44,.093,.379,.034)
  batch(desk);panelize(desk,2.7)
  const shelf=group(desk)
  // Tray: a thin shelf with a raised lip and a padded edge for the palms.
  rounded(shelf,trim,0,tray.top-.012,.142,.815,.018,.29,.007)
  rounded(shelf,black,0,tray.top-.003,.142,.785,.012,.262,.005)
  for(const d of [-1,1]){
   const plate=group(shelf,d*tray.x,tray.top+.002,tray.z)
   plate.rotation.y=-d*tray.yaw
   rounded(plate,0x10161d,0,0,0,.243,.009,.121,.004);batch(plate)
  }
  rounded(shelf,pad,0,tray.top+.001,.272,.79,.013,.03,.006)
  for(let k=0;k<3;k++)box(shelf,k===1?amber:0x4d9a96,(k-1)*.021,tray.top+.004,.055,.012,.003,.005)
  batch(shelf)
  const panel=group(desk,0,1.127,-.22)
  panel.rotation.x=-.47
  rounded(panel,trim,0,0,-.015,1.635,.712,.118,.043)
  rounded(panel,black,0,0,.025,1.588,.658,.063,.029)
  for(const d of [-1,1]){
   for(let k=0;k<9;k++){
    box(panel,trim,d*.77,.25-k*.062,.061,.031,.047,.018)
    box(panel,k===i?amber:'#458d84',d*.77,.25-k*.062,.072,.018,.008,.006)
   }
   for(let k=0;k<5;k++)box(panel,k===i?ice:0x111921,d*(.15+k*.12),-.335,.052,.09,.013,.012)
  }
  batch(panel)
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=600
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const screen=new T.Mesh(new T.PlaneGeometry(1.48,.578),new T.MeshBasicMaterial({map}))
  panel.add(screen);screen.position.z=.06
  screens[i]=screen
  // Hover halo, hidden until the captain points at this console.
  const halo=new T.Mesh(new T.PlaneGeometry(1.56,.65),new T.MeshBasicMaterial({color:[0x65ddff,0x65ddff,0x73ffad,0x65ddff,0xffc768,0x65ddff][i],transparent:true,opacity:.17,blending:T.AdditiveBlending,depthWrite:false}))
  halo.position.z=.064;halo.visible=false;panel.add(halo);screen.userData.halo=halo
  const c=canvas.getContext('2d')
  let previous=''
  return (s,craft,time,wing)=>{
   const o=s.ops.officers[i],e=s.ops.incident
   animate(time,o,e,signal(s,time*60)?.role===o.role)
   desk.updateWorldMatrix(true,false);frame.copy(desk.matrixWorld).invert()
   // The console being worked refreshes faster and on every click or hover.
   const stamp=Math.floor(time*(focused===i?20:10))+'/'+(focused===i?ui?.version:0)
   if(previous===stamp)return
   previous=stamp
   terminal(c,i,s,craft,wing,time,ui)
   map.needsUpdate=true
  }
 })
 screens.push(boards[0].bezel)
 const ray=new T.Raycaster()
 let lit=-1,stamp='',ui=null,focused=-1
 const sizes=screens.map(m=>[m.geometry.parameters.width,m.geometry.parameters.height])
 return {g,
 // Controls and actions drawn onto the terminals (see terminals.js).
 bind(state){ui=state},
 // The console under the pointer (6 is the wall board) and where on its
 // glass, in the terminal's logical pixels; null when nothing is hit.
 pick(camera,x,y){
  ray.setFromCamera({x,y},camera)
  const hit=ray.intersectObjects(screens,false)[0]
  if(!hit)return null
  const i=screens.indexOf(hit.object)
  return {i,x:hit.uv.x*768,y:(1-hit.uv.y)*(i===6?512:300)}
 },
 // Hover glow only: the bridge looks untouched otherwise.
 glow(i){
  if(i===lit)return
  const halo=n=>screens[n].userData.halo??screens[n]
  if(lit>=0){const h=halo(lit);if(h===screens[lit])h.material.color.setScalar(1);else h.visible=false}
  lit=i
  if(i>=0){const h=halo(i);if(h===screens[i])h.material.color.setScalar(1.6);else h.visible=true}
 },
 // The pose that fills the view with a console's glass, square to it.
 frame(camera,i,top=0,bottom=0){
  const screen=screens[i],[w,h]=sizes[i]
  const center=screen.getWorldPosition(new T.Vector3())
  const normal=screen.getWorldDirection(new T.Vector3())
  const scale=screen.getWorldScale(new T.Vector3()).x
  const fov=i===6?40:34,tan=Math.tan(fov*Math.PI/360)
  const room=Math.max(.2,1-top-bottom)
  const d=Math.max(w*scale*.53/(tan*camera.aspect),h*scale*.53/(tan*room))
  // Shift the glass down below the header bar.
  const position=center.clone().addScaledVector(normal,d)
  const up=new T.Vector3(0,1,0).applyQuaternion(screen.getWorldQuaternion(new T.Quaternion()))
  position.addScaledVector(up,d*tan*(top-bottom))
  // Keep the keyboard in front of the near plane at any aspect ratio.
  const near=i===6?d*.55:d-.5*scale
  return {position,quaternion:screen.getWorldQuaternion(new T.Quaternion()),fov,near:Math.max(.02,near)}
 },
 // Use the interpolated camera on both legs of a console glide. Hide the
 // whole seated figure before the near plane can slice through the headset.
 frameCrew(camera){
  const forward=camera.getWorldDirection(new T.Vector3()),center=new T.Vector3()
  const radius=.24*g.scale.x
  for(const operator of operators){
   operator.localToWorld(center.set(0,1.23,.52))
   operator.visible=center.sub(camera.position).dot(forward)>camera.near+radius
  }
 },
 set focused(i){focused=i},
 update(s,craft,time,wing){
  const key=Math.floor(time*(focused===6?20:8))+'/'+(focused===6?ui?.version:0)
  if(stamp!==key){
   stamp=key
   for(const {map} of boards){
    tactical(map.image.getContext('2d'),s,craft,time,ui)
    map.needsUpdate=true
   }
  }
  lights[3].color.set(s.ops.incident?0xff5824:0xffba70)
  lights[3].intensity=s.ops.incident?.slot!=null?.6+.17*Math.sin(time*3):.32
  crew.forEach(draw=>draw(s,craft,time,wing))
 }}
}
