import {faceGeometry,complexion,flightSuit,webbing} from './anatomy.js'
import {character,profile} from './heads.js'
import {glove as gauntlet} from './hands.js'
import {flightHelmet} from './flight-helmet.js'
import {glazing,boardingSteps} from './boarding.js'
import {deckPose,departing,route,builds,ridingPose,shooterStation,shooterPose} from './crew-motion.js'
import {boardingPose,boardingStart,seated} from './boarding-motion.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {speaking} from './comm-video.js'
import * as T from 'three'
import {group,box,batch,glow,tube} from './models.js'
import {stand,settled,railSide,railAlignment,departure,tugTurn} from './flight.js'
import {service,railStop,launchPower} from './deck.js'
import {landingGear} from './landing-gear.js'
import {serviceCart} from './hangar-detail.js'

// Cockpit centres and sill heights relative to each centred fighter mesh.
import {seats,sink,well} from './seats.js'
const floor=6.156,steel=0x516174,dark=0x121c28,gold=0xf5ae31
const armLength=.168
const ramp=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)

function cockpit(f,id){
 const [z,y,length,wide,,tail,slope,deck]=seats[id],drop=sink(id)
 const body=f.children[0].children[0]
 // Cut a recessed seat in the original single-piece model under the glazing.
 const material=body.material=body.material.clone()
 material.customProgramCacheKey=()=>'seat'+id
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 seatPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nseatPos=position*.27;')
  shader.fragmentShader='varying vec3 seatPos;\n'+shader.fragmentShader.replace('void main() {',
   `void main() {
   // Open the well along the outline of the canopy, as in glazing().
   float along=(seatPos.z-(${z}))/${length},sill=float(${y})+(seatPos.z-(${z}))*float(${slope});
   if(abs(along)<.99 && seatPos.y>sill-${(well(id)-.01).toFixed(3)}){
    float side=${tail?'along>0.?1.-.1*along*along:':''}sqrt(1.-along*along*along*along);
    // A painted canopy wider than ours goes too, down to the sill.
    if(abs(seatPos.x)<side*(${deck?'seatPos.y>sill+.004?'+(wide*1.3).toFixed(4)+':':''}${(wide*1.02).toFixed(4)}))discard;
   }`)
   if(deck)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   if(along>.98 && seatPos.z<${(z+length+deck).toFixed(3)} && seatPos.y>sill-.03 && abs(seatPos.x)<${(wide*1.3).toFixed(4)}){
    float tone=dot(diffuseColor.rgb,vec3(.3,.59,.11));
    if(tone<.03 || tone<.13 && diffuseColor.r>diffuseColor.g*.97)diffuseColor.rgb=${id===1?'vec3(.075,.135,.065)':'vec3(.25,.265,.1)'};
   }`)
 }
 const seat=group(f,0,y/.27,z/.27)
 seat.scale.setScalar(1/.27);seat.rotation.x=-slope
 const tub=group(seat,0,-drop,0)
 tub.scale.x=wide/.19
 const trim=[0x697471,0x596653,0x878b93,null,0x6b7048,0x8b9098][id]
 const panel=-Math.min(.235,length*.57)
 for(const d of [-1,1]){
  box(tub,'#80eeff',d*.06,.063,panel+.043,.059,.028,.002)
  for(let k=0;k<6;k++)box(tub,steel,d*.199,-.047,k*.038-.17,.012,.022,.021)
  for(let k=0;k<8;k++)box(tub,k%3?steel:k?'#ff8b38':'#71faff',d*.132,.051,k*.023-.128,.026,.007,.01)
 }
 // Padded helmet rest just in front of the instrument panel.
 box(tub,dark,0,.098,-.134,.083,.012,.064)
 for(const d of [-1,1])box(tub,steel,d*.039,.107,-.134,.008,.018,.058)
 batch(tub)
 const {hinge,bay}=glazing(seat,seats[id],trim,drop,well(id))
 const helmet=group(seat)
 return {hinge,helmet,bay}
}

// Helmet, pressure suit and jointed limbs share instance buffers across
// the whole shift. Coordinates below are metres in the carrier's deck frame.
function suits(parent){
 const mesh=(geometry,material=new T.MeshStandardMaterial({roughness:.82,metalness:.04}),capacity=1200)=>{
  const m=new T.InstancedMesh(geometry,material,capacity)
  m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);parent.add(m)
  return m
 }
 // Radii along a longitudinal section. Vary width and depth at draw time.
 const tailored=(rows,fold=.063)=>{
  const profile=rows.flatMap(([y,r],i)=>{
   if(!fold||!i||r===0||rows[i-1][1]===0)return [new T.Vector2(r,y)]
   const [py,pr]=rows[i-1]
   return Array.from({length:Math.ceil((y-py)*20)},(_,j)=>{
    const t=(j+1)/Math.ceil((y-py)*20)
    return new T.Vector2(pr+(r-pr)*t,py+(y-py)*t)
   })
  })
  const geo=new T.LatheGeometry(profile,20)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
   const a=Math.atan2(p.getX(i),p.getZ(i)),y=p.getY(i)
   const crease=fold*(Math.sin(5*a+8*y)*Math.sin(19*y-2*a)+.67*Math.sin(46*y+3*Math.sin(a*2))*Math.abs(y)*2)
   p.setXYZ(i,p.getX(i)*(1+crease),y+crease*.31,p.getZ(i)*(1+crease))
  }
  geo.computeVertexNormals()
  return mesh(geo)
 }
 const sleeve=tailored([[-.5,0],[-.48,.31],[-.35,.35],[-.31,.43],[-.27,.37],[-.16,.41],
  [.02,.44],[.21,.49],[.36,.47],[.45,.31],[.5,0]],.042)
 const round=mesh(new T.SphereGeometry(.5,16,12)),square=mesh(new RoundedBoxGeometry(1,1,1,1,.16))
 const ring=mesh(new T.CylinderGeometry(.5,.5,1,16)),glass=mesh(new T.SphereGeometry(.5,22,12))
 glass.material.metalness=.65;glass.material.roughness=.19
 // Flared shell rim, fitted jaw and tapered trouser legs.
 const helmet=tailored([[-.43,0],[-.43,.45],[-.39,.5],[-.24,.47],[.04,.46],[.21,.41],[.36,.32],[.46,.2],[.5,0]],0)
 const colors=[0x283e76,0xe29b2e,0x3083bd,0x278e80]
 const tones=[0xb17a5b,0x87523b,0xc08a65,0x995f42,0x764331,0xda9a76]
 const uniform=flightSuit()
 const jackets=colors.map((c,i)=>mesh(uniform,webbing(c,i===0),12))
 const launchJacket=mesh(uniform,webbing(0xffb521,false,true),6)
 const trousers=tailored([[-.5,0],[-.44,.24],[-.32,.42],[-.12,.49],[.14,.49],[.4,.43],[.5,.34]],.019)
 const faces=tones.map((skin,i)=>mesh(faceGeometry(i,false),complexion(skin,i),30))
 const thighMesh=tailored([[-.5,0],[-.46,.32],[-.37,.39],[-.31,.35],[-.24,.42],[.09,.47],[.28,.5],[.43,.45],[.5,0]],.04)
 const shin=tailored([[-.5,0],[-.42,.32],[-.25,.36],[-.18,.41],[-.12,.39],[.1,.48],[.18,.46],[.24,.5],[.31,.43],[.37,.46],[.47,.33],[.5,0]])
 // Gloved hands at the scale of the deck crew, one buffer per pose and side.
 const leather=new T.MeshStandardMaterial({roughness:.7,metalness:.03})
 const poses={grip:{base:.95,middle:1.2,across:.95,bend:.55,lift:.1},brace:{base:.16,middle:.24,across:.3,bend:.12,spread:.05},
  ease:{base:.32,middle:.5,across:.45,bend:.25}}
 const gloves=Object.fromEntries(Object.entries(poses).map(([k,p])=>[k,Object.fromEntries([-1,1].map(d=>[d,mesh(gauntlet(d,.000285,p),leather,160)]))]))
 const buffers=[...Object.values(gloves).flatMap(g=>Object.values(g)),round,square,sleeve,ring,glass,helmet,thighMesh,shin,trousers,launchJacket,...faces,...jackets]
 const contacts=new T.InstancedMesh(new T.CircleGeometry(1,16),
  new T.MeshBasicMaterial({transparent:true,opacity:.48,color:0x030916,depthWrite:false}),60)
 contacts.frustumCulled=false;parent.add(contacts)
 const skull=new T.Object3D()
 const joint=new T.Object3D(),part=new T.Object3D(),color=new T.Color()
 function draw(m,c,x,y,z,w,h,l,angle=0,roll=0){
  part.position.set(x,y,z);part.scale.set(w,h,l);part.rotation.set(angle,0,roll);part.updateMatrix()
  m.setMatrixAt(m.count,part.matrix.premultiply(joint.matrix))
  m.setColorAt(m.count++,color.set(c))
 }
 // Bend in the plane of the target and a preferred knee/elbow direction.
 const axis=new T.Vector3(0,1,0)
 function bend(a,b,pole,l1,l2){
  const line=b.clone().sub(a),length=Math.max(.0001,line.length())
  line.divideScalar(length)
  const along=(length*length+l1*l1-l2*l2)/(2*length)
  const height=Math.sqrt(Math.max(0,l1*l1-along*along))
  pole.addScaledVector(line,-pole.dot(line)).normalize()
  return a.clone().addScaledVector(line,along).addScaledVector(pole,height)
 }
 function segment(m,c,a,b,width,extra=0,at=.5,length=null){
  const delta=a.clone().sub(b)
  part.position.lerpVectors(a,b,at)
  part.scale.set(width,length??delta.length()+extra,width*1.08)
  part.quaternion.setFromUnitVectors(axis,delta.normalize())
  part.updateMatrix()
  m.setMatrixAt(m.count,part.matrix.premultiply(joint.matrix))
  m.setColorAt(m.count++,color.set(c))
 }
 // Place a glove with its fingers along one direction and the palm facing another.
 const across=new T.Vector3(),wristward=new T.Vector3(),palmward=new T.Vector3()
 function holdGlove(kind,d,at,fingers,palm,tint=0x2a333b){
  wristward.copy(fingers).normalize().negate()
  palmward.copy(palm).addScaledVector(wristward,-palm.dot(wristward)).normalize()
  across.crossVectors(wristward,palmward)
  const m=gloves[kind][d]
  part.matrix.makeBasis(across,wristward,palmward).setPosition(at)
  m.setMatrixAt(m.count,part.matrix.premultiply(joint.matrix))
  m.setColorAt(m.count++,color.set(tint))
 }
 function limbs(pose,d,suit,build,sway,shoulder,role,reach,time,phase,handle,twist){
  const local=p=>p.sub(pose.hip).applyAxisAngle(axis,-pose.yaw).addScaledVector(axis,.255)
  const {point,yaw,lift,pitch,heel=0}=pose.foot(d)
  // On its toes or its heel, the boot pivots where it meets the deck.
  point.y+=heel<0?-.055*Math.sin(heel):.03*Math.sin(heel)
  const ankle=local(point).addScaledVector(axis,.029)
  const hip=new T.Vector3(.028*d*build,.255,0)
  const forward=pose.launch?.hand===d
  const knee=bend(hip,ankle,new T.Vector3(forward?1.58*d:.1*d,forward?.85:.55,-1),.115*pose.leg,.111*pose.leg)
  segment(thighMesh,suit,hip,knee,.053*build,.04)
  segment(shin,suit,knee,ankle,.038*build,0,.305,.092*pose.leg)
  segment(sleeve,suit,knee,ankle,.04*build,0,.03,.055)
  segment(shin,dark,knee,ankle,.035,0,.81,.072)
  for(const at of [.6,.76,.88])segment(ring,0x303940,knee,ankle,.0365,0,at,.004)
  const pocket=hip.clone().lerp(knee,.42)
  const angle=Math.atan2(-knee.z,hip.y-knee.y)
  draw(square,suit,pocket.x+d*.025,pocket.y,pocket.z,.012,.043,.036,angle)
  draw(square,0x344043,pocket.x+d*.031,pocket.y+.011*Math.cos(angle),pocket.z+.011*Math.sin(angle),.003,.004,.03,angle)
  skull.position.copy(ankle)
  skull.rotation.set(pitch??.16*lift,yaw-pose.yaw,0,'YXZ')
  skull.updateMatrix();joint.matrix.multiply(skull.matrix)
  // Rubber sole moulded to the boot rather than a flat plate under it.
  draw(round,0x10161c,0,-.02,-.02,.032,.013,.083)
  draw(round,dark,0,-.011,-.02,.031,.028,.08)
  draw(round,dark,0,-.003,-.006,.031,.037,.05)
  for(let j=0;j<3;j++)draw(square,0x394349,0,j*.006,-.031+j*.002,.019,.002,.004)
  joint.updateMatrix()
  const upper=new T.Vector3(d*.049*build+sway,shoulder+d*.004*pose.gait-.008,-pose.lean-d*.054*twist)
  let glove
  if(pose.hand)glove=local(pose.hand(d))
  else if(handle)glove=local(new T.Vector3(handle.x,handle.y-floor,handle.z+d*.074))
  else{
   const work=role===2?reach*(d===1?1:.57):reach
   const arm=-.16+.11*d*Math.sin(phase+1)+d*pose.gait*.41+work*(role===1?2.16:1.04)+.036*Math.sin(time*1.7+phase+d)
   const wrist=arm+.4+.12*Math.sin(phase+d)+.42*Math.max(0,d*pose.gait)+work*(role===2?.48:.24)
   glove=new T.Vector3(d*(.07*build+.017*work)+sway,
    upper.y-.085*Math.cos(arm)-.079*Math.cos(wrist),
    upper.z-.085*Math.sin(arm)-.079*Math.sin(wrist))
  }
  if(pose.grips)glove.lerp(pose.grips[d],pose.hold)
  if(pose.launch){
   const {arm,weight,hand}=pose.launch
   const offset=d===hand?arm:new T.Vector3(hand*.012,-.11,.007+.075*pose.launch.duck)
   glove.lerp(upper.clone().add(offset),weight)
  }
  // Shoulder to wrist is a third of the standing height. The shoulder gives a
  // little towards a far hold; beyond that the arm lets go instead of stretching.
  const far=glove.distanceTo(upper),give=ramp(far,.135,.185)
  upper.lerp(glove,.013*give/Math.max(far,.02))
  const slack=pose.hand?ramp(far,.195,.26):0
  if(slack)glove.lerp(upper.clone().add(new T.Vector3(d*.045,-.125,-.07)),slack)
  glove.sub(upper).clampLength(0,armLength-.002).add(upper)
  const elbow=bend(upper,glove,new T.Vector3((.48+(pose.hold??0))*d,-1,.54-1.3*(pose.hold??0)),armLength*.52,armLength*.48)
  segment(sleeve,suit,upper,elbow,.0345*build,.03)
  draw(round,suit,upper.x-d*.007,upper.y+.001,upper.z,.043*build,.033,.039,0,-d*.42)
  segment(ring,0xbec5b5,upper,elbow,.0355*build,0,.34,.005)
  segment(sleeve,suit,elbow,glove,.03*build,0,.39,.085)
  segment(ring,dark,elbow,glove,.029,0,.85,.021)
  const {x:hx,y:hy,z:hz}=glove
  if(pose.launch&&d===pose.launch.hand){
   const angle=d*(pose.launch.angle-.18*(1-pose.launch.duck))
   const finger=(x,y,z)=>new T.Vector3(hx+x,hy+y,hz+z)
   const tip=(l,z)=>finger(l*Math.sin(angle),l*Math.cos(angle),z)
   draw(round,dark,hx,hy,hz,.028,.034,.031,0,-angle)
   for(let j=0;j<4;j++)segment(round,0x263344,tip(.007,j*.0062-.0093),tip(j<2?.04-j*.003:.02,j*.0062-.0093),.0078,.004)
   segment(round,dark,glove,finger(.003*d,.029,-.006),.011,.005)
   return glove
  }
  const along=glove.clone().sub(elbow).normalize()
  if(role===1||role===2&&d===1){
   // Fist around the baton or the tool: the shaft runs across the palm.
   const tilt=role===1?batonTilt(d,reach,phase,time):-.32-ramp(reach,.3,.85)*.65
   const shaft=new T.Vector3(0,Math.cos(tilt),Math.sin(tilt))
   const fingers=along.clone().addScaledVector(shaft,-along.dot(shaft))
   if(fingers.lengthSq()<.04)fingers.set(0,-shaft.z,shaft.y)
   holdGlove('grip',d,glove,fingers,new T.Vector3(-d,0,0))
   return glove
  }
  // Hanging hands turn their palms to the thigh and keep a loose curl.
  let kind='ease'
  const fingers=along.clone(),palm=new T.Vector3(-d,0,.12)
  if(pose.grasp||handle){
   const g=handle?{grip:1,fingers:new T.Vector3(0,-.25,-1),palm:new T.Vector3(0,-1,0),hold:1}:pose.grasp(d)
   const turned=v=>handle?v:v.clone().applyAxisAngle(axis,-pose.yaw)
   g.hold*=1-slack
   fingers.lerp(turned(g.fingers),g.hold);palm.lerp(turned(g.palm),g.hold)
   if(g.hold>.45)kind=g.grip>.5?'grip':'brace'
  }
  if(pose.hold>0){
   // Both palms on the ear cups while the helmet is lifted and seated.
   fingers.lerp(new T.Vector3(-d*.1,.8,-.6),pose.hold);palm.lerp(new T.Vector3(-d,0,0),pose.hold)
   if(pose.hold>.4)kind='brace'
  }
  holdGlove(kind,d,glove,fingers,palm)
  return glove
 }
 function batonTilt(d,signal,phase,time){
  return T.MathUtils.lerp(-1.6+d*.19*Math.sin(phase+time*.84),-.12,signal)
 }
 // One head moves between the deck and the flight mesh with its owner.
 // Keep the helmet separate while the hands lift it from the cradle.
 const actors=new Map(),scale=new T.Vector3(.294,.294,.294)
 function place(name,root,time,face,visor,wearing){
  if(!actors.has(name)){
   const actor=character(root,name)
   if(name!=='Sparks')actor.helmet=flightHelmet(root,name)
   actors.set(name,actor)
  }
  const actor=actors.get(name)
  function mount(model,matrix){
   if(model.parent!==root)root.add(model)
   model.visible=true
   model.matrixAutoUpdate=false
   model.matrix.copy(matrix).scale(scale)
   model.matrixWorldNeedsUpdate=true
  }
  mount(actor.head,face)
  actor.hair.visible=!wearing
  if(actor.helmet)mount(actor.helmet,visor)
  actor.blink(time,speaking(name))
 }
 function person(index,role,time,pose,signal=0,handle=null,name=null){
  const first=pose.launch&&!pose.lit&&buffers.map(m=>m.count)
  const pilot=role===0,suit=colors[role]
  const id=(index*5+role)%6
  const skin=name?profile(name).skin:tones[id],build=pilot?(profile(name).build??1):builds[id],phase=id*2.39+role
  const {lean,gait,hip,yaw}=pose
  const reach=role===2?signal*(.92+.08*Math.sin(time*4+phase)):signal
  const breathe=.0017*Math.sin(time*2.7+phase)
  for(const d of [-1,1]){
   const {point,lift}=pose.foot(d)
   if(lift>.5||point.y>hip.y-.18)continue
   part.position.set(point.x,floor+point.y+.006,point.z)
   part.rotation.set(-Math.PI/2,0,yaw);part.scale.set(.026,.05,1);part.updateMatrix()
   contacts.setMatrixAt(contacts.count++,part.matrix)
  }
  joint.position.set(hip.x,floor+hip.y-.255,hip.z);joint.rotation.y=yaw;joint.updateMatrix()
  const drive=pose.launch?pose.launch.hand*pose.launch.duck:0
  const sway=.0016*Math.sin(time*1.6+phase)-.004*gait-(pose.sway??0)*.35+.068*drive
  const twist=-.135*gait+.032*Math.sin(time*1.35+phase)
  const drop=lean*lean/.28+.022*Math.abs(drive)
  const shoulder=.389+breathe-drop
  skull.position.set(0,.27,0)
  skull.rotation.set(0,twist,0);skull.updateMatrix();joint.matrix.multiply(skull.matrix)
  draw(pose.launch?launchJacket:jackets[role],0xffffff,pose.launch?sway*.5:sway,.068+breathe-drop*.5,-lean*.5,build,1,1,-lean*6.4,-sway*8)
  joint.updateMatrix()
  if(pose.launch){
   draw(trousers,suit,0,.247,.004,.115,.074,.091,-.19)
   draw(ring,dark,0,.269,.003,.121,.015,.096,-.13)
   draw(square,dark,-drive*.036,.263,.043,.026,.031,.019)
   draw(square,steel,-drive*.036,.269,.053,.019,.008,.003)
  }
  draw(ring,dark,0,.27,0,.114*build,.013,.082)
  draw(square,steel,0,.27,-.042,.022,.011,.005)
  draw(ring,dark,sway,.415+breathe-drop,-lean,.052,.018,.053)
  draw(ring,pilot?0xdd8538:suit,sway,.422+breathe-drop,-lean,.053,.006,.054)
  if(pilot)for(let k=0;k<3;k++)draw(ring,0xffb957,sway,.426+k*.003+breathe-drop,-lean,.047,.002,.048)
  // The pressure suit seals under the helmet on both sides of the handoff.
  const suited=pilot&&pose.helmetTime>=1,fitted=pilot||name
  draw(ring,suited?dark:skin,sway,.431+breathe-drop,-lean-.003,fitted?.03:.038,fitted?.024:.033,fitted?.031:.039)
  // Rotate around the upper neck, independently of the stance and shoulder lean.
  skull.position.set(sway,.437+breathe-drop,-.009-lean)
  const glance=Math.tanh(2.4*Math.sin(time*.72+phase))
  skull.rotation.set(-.05-.19*signal+.038*Math.sin(time*1.3+phase),
   .22*glance*(1-.7*signal)-.45*twist,.038*Math.cos(time+phase),'YXZ')
  skull.scale.setScalar(.91)
  if(pose.launch){
   const {weight,go}=pose.launch
   skull.rotation.y=T.MathUtils.lerp(skull.rotation.y,pose.launch.hand*(.57-1.09*go),weight)
   skull.rotation.x+=(.28-.39*go)*weight
  }
  if(pilot){
   const look=ramp(pose.helmetTime,-.16,.06)*(1-ramp(pose.helmetTime,.32,.71))
   skull.rotation.x=-.37*look+.12*pose.climb-.32*pose.turn+.24*pose.lower
   skull.rotation.y=skull.rotation.y*.25+.36*Math.sin(Math.PI*pose.turn)
  }
  skull.updateMatrix();joint.matrix.multiply(skull.matrix)
  skull.scale.setScalar(1)
  if(pilot)pose.headMatrix=joint.matrix.clone()
  else if(name)place(name,parent,time,joint.matrix,null,false)
  else{
   draw(faces[id],0xffffff,0,0,0,.292,.294,.294)
   if(role===2)draw(round,0x302820,0,.045,.002,.051,.039,.065,.14)
   draw(round,0x271f1c,0,.024,.021,.049,.047,.025)
  }
  if(pilot){
   // One rigid assembly in torso coordinates. Both palms follow its ear cups.
   // First lift clear of the rest, then pass the brow before seating the rim.
   const t=pose.helmetTime
   const lift=ramp(t,.19,.74),over=ramp(t,.53,.85),fit=ramp(t,.83,1.02)
   const pos=pose.cradle.clone().sub(hip).applyAxisAngle(axis,-yaw).addScaledVector(axis,.255)
   pos.lerp(new T.Vector3(sway,skull.position.y+.071,skull.position.z-.097),lift)
   pos.z=T.MathUtils.lerp(pos.z,skull.position.z,over)
   pos.y-=.071*fit
   // Cancel the walker's yaw so the stowed visor always faces the nose.
   const rotation=new T.Quaternion().setFromEuler(new T.Euler(
    pose.restPitch*(1-lift)-.35*lift*(1-over),-yaw,0,'YXZ'))
   rotation.slerp(skull.quaternion,over)
   pose.hold=ramp(t,0,.18)*(1-ramp(t,1.02,1.2))
   pose.grips={}
   for(const d of [-1,1])pose.grips[d]=new T.Vector3(d*.039,.019,0).applyQuaternion(rotation).add(pos)
   joint.updateMatrix()
   joint.matrix.multiply(new T.Matrix4().compose(pos,rotation,new T.Vector3(.91,.91,.91)))
   pose.helmetMatrix=joint.matrix.clone()
   if(name)place(name,parent,time,pose.headMatrix,pose.helmetMatrix,fit>.48)
  }else if(!name){
   if(role!==2)draw(helmet,suit,0,.049,.001,.064,.043,.076)
   if(pose.launch){
    draw(round,0x174d55,0,.041,.002,.071,.068,.084)
    draw(round,0xf5ebca,0,.042,.002,.034,.07,.086)
    draw(round,0xd94725,0,.043,.002,.016,.07,.087)
    for(const d of [-1,1])draw(round,gold,d*.035,.024,0,.022,.038,.034)
   }
   draw(ring,dark,0,.032,.001,.065,.003,.078)
   if(role!==2){
    // Visor stowed above the eyes during deck work.
    draw(glass,0x243849,0,.043,-.026,.052,.014,.022,.17)
   }
   if(role===2){
    draw(round,0x245d91,0,.052,.003,.064,.025,.068)
    draw(square,0x245d91,0,.047,-.034,.055,.006,.027)
   }
   if(role!==2)draw(square,role===1?dark:gold,0,.069,0,.006,.002,.021)
   for(const d of [-1,1]){
    draw(round,dark,d*.026,.018,0,.014,.028,.026)
    draw(round,steel,d*.032,.018,0,.007,.02,.018)
    draw(square,dark,d*.032,.03,0,.004,.021,.006)
   }
   draw(round,dark,.023,.009,-.017,.004,.004,.049,-.41)
   draw(round,dark,.019,.001,-.036,.014,.007,.008)
  }
  joint.updateMatrix()
  for(const d of [-1,1]){
   draw(square,dark,d*.052*build,.27,.005,.014,.024,.031)
   const {x:hx,y:hy,z:hz}=limbs(pose,d,suit,build,sway,shoulder,role,reach,time,phase,handle,twist)
   if(role===2&&d===1){
    const working=ramp(signal,.3,.85),tilt=-.32-working*(.65+.08*Math.sin(time*4+phase))
    const wand=(mesh,color,offset,w,h)=>draw(mesh,color,hx,hy+offset*Math.cos(tilt),hz+offset*Math.sin(tilt),w,h,w,tilt)
    wand(ring,dark,.02,.026,.13)
    wand(ring,steel,.108,.015,.09)
    wand(ring,gold,.143,.024,.021)
    wand(round,working>.8?0x78edff:steel,.161,.021,.022)
   }
   if(role===1&&!pose.launch){
    const tilt=batonTilt(d,signal,phase,time)
    draw(ring,0xff8424,hx,hy+.083*Math.cos(tilt),hz+.083*Math.sin(tilt),.013,.115,.013,tilt)
    draw(ring,dark,hx,hy,hz,.014,.055,.014,tilt)
   }
  }
  // Only the shooter is backlit. The rest of the crew share these buffers.
  if(first)buffers.forEach((m,k)=>{
   for(let j=first[k];j<m.count;j++){
    m.getColorAt(j,color)
    color.r*=.004
    color.g*=.007
    color.b*=.014
    m.setColorAt(j,color)
   }
  })
 }
 return {person,seat(parent,index,drop){
  // Freeze one seated pose on the aircraft using the same geometry and materials.
  this.begin()
  const pose=boardingPose(seated+1.2,.8,0,0,-floor-.8,drop)
  person(index,0,0,pose)
  for(const m of buffers)if(m.count){
   const copy=new T.InstancedMesh(m.geometry,m.material,m.count)
   copy.instanceMatrix.array.set(m.instanceMatrix.array.subarray(0,m.count*16))
   copy.instanceColor=new T.InstancedBufferAttribute(m.instanceColor.array.slice(0,m.count*3),3)
   parent.add(copy)
  }
  return (name,time)=>place(name,parent,time,pose.headMatrix,pose.helmetMatrix,true)
 },begin(){
  for(const actor of actors.values()){
   actor.head.visible=false
   if(actor.helmet)actor.helmet.visible=false
  }
  contacts.count=0
  for(const m of buffers)m.count=0
 },end(){
  contacts.instanceMatrix.needsUpdate=true
  for(const m of buffers)if(m.count)m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true
 }}
}

// Low tow tractor with a fork around the nose skid. It disengages toward
// the centre aisle as the fighter swings its nose onto the launch rail.
function deckTractor(root,i,id){
 const tractor=group(root),side=railSide(i),fork=id===1?1.79:1.52
 const body=group(tractor,0,0,-fork-.68)
 box(body,dark,0,.1,0,.57,.11,.73)
 box(body,gold,0,.19,0,.63,.115,.77)
 box(body,steel,0,.266,.08,.54,.04,.48)
 box(body,dark,0,.29,-.17,.4,.13,.22)
 box(body,'#ffb32a',0,.374,-.17,.17,.04,.08)
 for(const d of [-1,1]){
  box(body,steel,d*.084,.047,.55,.045,.065,.64)
  box(body,gold,d*.084,.078,.75,.05,.024,.22)
  box(body,'#fff1c2',d*.22,.19,-.39,.11,.045,.016)
  for(const z of [-.245,.245]){
   tube(body,dark,d*.30,.095,z,.095,.095,.09).rotation.set(0,0,Math.PI/2)
   tube(body,steel,d*.35,.095,z,.049,.049,.012).rotation.set(0,0,Math.PI/2)
  }
 }
 batch(body)
 return a=>{
  const active=a.mode==='launch'
  tractor.visible=active||a.mode==='bay'&&a.deck.prep>312
  if(!tractor.visible)return
  const t=active?a.u:0
  const pivot=tugTurn(i)
  const [x,,z,yaw]=departure(i,Math.min(t,pivot),id)
  tractor.rotation.y=-yaw*Math.PI/180
  const clear=ramp(t,pivot,pivot+.64)
  tractor.position.set(x-side*clear*3.8,floor,z)
  body.position.z=-fork-.68-(active?0:1.7*(1-ramp(a.deck.prep,312,457)))
 }
}

// The same timing drives the installed canopy, the rolling steps and the
// pilot on either deck. A returning pilot runs the climb in reverse: the
// clock rewinds from climbOut once exit passes 2 s, so the boots reach the
// deck at exit `landed`. The steps and canopy key off that moment, so a
// longer cockpit entry or exit can never pull the steps from under the pilot.
const climbOut=seated+1.2,landed=climbOut+2-boardingStart
function boardingCycle(returning,t,r,exit=r){
 const clock=returning?Math.max(0,climbOut-Math.max(0,exit-2)):t
 const open=returning?ramp(r,0,1.4)*(1-ramp(exit,landed+.7,landed+2.7)):ramp(t,.55,2)*(1-ramp(t,climbOut,seated+2.2))
 const bring=returning?ramp(r,0,1.9):ramp(t,0,boardingStart-.23)
 const remove=returning?ramp(exit,landed+.4,landed+3.3):ramp(t,climbOut,seated+2.8)
 const amount=bring*(1-remove),pace=Math.sqrt(4*amount*(1-amount))
 return {clock,open,amount,load:remove>0?-pace:pace}
}

function boardingParty(people,i,time,deploy,cycle,pilot,id,height,x,z,tilt,ladderOffset){
 const handle=deploy(cycle.amount),load=cycle.load
 people.person(i,3,time,ridingPose(handle,time,(i*5+3)%6,load),load,handle)
 if(!pilot)return
 const pose=boardingPose(cycle.clock,height,x,z,0,sink(id),ladderOffset)
 pose.restPitch=tilt-seats[id][6]
 pose.cradle.sub(new T.Vector3(x,height,z))
  .applyAxisAngle(new T.Vector3(1,0,0),pose.restPitch).add(new T.Vector3(x,height,z))
 pose.lean-=.16*tilt*pose.lower
 people.person(i,0,time,pose,0,null,pilot.callsign)
}

export function serviceCrew(parent,stations){
 const people=suits(group(parent,0,-floor,0))
 return time=>{
  people.begin()
  stations.forEach(([x,z,yaw],i)=>{
   const pose=deckPose(()=>({x,z,yaw}),0,2,time,i)
   people.person(i,1+i%2,time,pose)
  })
  people.end()
 }
}

export function stationCrew(parent,lane=5,stop=61){
 const root=group(parent,0,-floor,stop),people=suits(root)
 const ladders=new Map()
 return (time,run,craft)=>{
  people.begin()
  for(const entry of ladders.values())entry.g.visible=false
  for(let i=0;i<2;i++){
   const side=i?1:-1,a=craft[i],id=a.type,x=side*lane
   const key=i+'/'+a.stand+'/'+id
   const tilt=(settled[id]?.pitch??0)*Math.PI/180,[along,up]=seats[id]
   const z=along*Math.cos(tilt)+up*Math.sin(tilt)
   const height=stand(a.stand,id)[1]-floor+up*Math.cos(tilt)-along*Math.sin(tilt)
   const offset=id===4?.18:0
   if(!ladders.has(key)){
    const g=group(root)
    ladders.set(key,{g,deploy:boardingSteps(g,x-.48-offset,floor,z,height)})
   }
   const {g,deploy}=ladders.get(key)
   g.visible=true
   const c=a.visit?.cycle
   boardingParty(people,i,time,deploy,c?boardingCycle(c.returning,c.t,c.r):{amount:0,load:0},
    c&&a.pilot,id,height,x,z,tilt,offset)
   // Mirror the carrier rail frame through 180 degrees for an outward launch.
   const pose=shooterPose({x:-side*(lane-4.2),z:-3.9,yaw:side*Math.PI/2,hand:side},run-i*4,time,(i*5+1)%6)
   pose.hip.x*=-1;pose.hip.z*=-1;pose.yaw+=Math.PI
   const foot=pose.foot
   pose.foot=d=>{
    const boot=foot(d)
    boot.point.x*=-1;boot.point.z*=-1;boot.yaw+=Math.PI
    return boot
   }
   pose.lit=true
   people.person(i,1,time,pose)
  }
  people.end()
 }
}

export function deckCrew(root,wing,craft){
 const people=suits(root),fixed=group(root)
 // Pool of light on each launch rail, fading as the fighter clears the spot.
 const railLights=[-1,1].map(side=>{
  const key=new T.PointLight(0xfff0d9,0,7.8)
  const rim=new T.PointLight(0xc3e6ff,0,8.5)
  root.add(key,rim)
  return {key,rim,side}
 })
 const systems=[]
 const stations=wing.map((f,i)=>{
  const id=craft.find(a=>a.stand===i).type,[x,y,z]=stand(i,id)
  const tow=x===0?deckTractor(root,i,id):null
  // Where the cockpit sits once the aircraft has settled into its parked pose.
  const tilt=(settled[id]?.pitch??0)*Math.PI/180,[along,up]=seats[id]
  const nose=along*Math.cos(tilt)+up*Math.sin(tilt),sill=up*Math.cos(tilt)-along*Math.sin(tilt)
  const canopy=cockpit(f,f.userData.type)
  canopy.occupant=people.seat(canopy.helmet,i,sink(f.userData.type))
  const ladderOffset=id===4?.18:0
  // The centre forward fighter backs out past the aft centre stand's port
  // side, so that stand parks its steps closer in, clear of the wings.
  const reach=x===0&&i===1?1.92:3.37
  const height=y+sill-floor,deploy=boardingSteps(root,x-.48-ladderOffset,floor,z+nose,height,reach)
  const aft=[2.7,2.1,1.46,0,2.36,2.12][id]
  const engineX=id===2?.11:.52
  // Where the engine crew wait and work. The Sabre's and Broadsword's
  // wingtips sweep back past their nozzles, so their crews wait outboard of
  // and behind the tips, and walk in behind them. The centre forward fighter
  // backs out across its own port quarter and past the aft centre stand's, so
  // the centre stands' port technicians wait by the nose.
  const swept=id===1||id===4,wait=id===1?4:3.1
  // Stand lights sit outboard of the wingtips too.
  const lights=swept?wait+.35:3.1
  for(const d of [-1,1]){
   box(fixed,dark,x+d*lights,floor+.09,z+2.7,.42,.18,.28)
   box(fixed,gold,x+d*lights,floor+.189,z+2.7,.42,.026,.29)
  }
  const status=new T.MeshBasicMaterial()
  for(const d of [-1,1])box(root,status,x+d*lights,floor+.22,z+2.7,.29,.034,.15)
  const rest=id===1?3.7:id===4?3.85:aft+.48,work=aft+(id===1?.35:id===4?.3:.17)
  const portPost=x===0?[x-3.1,z+nose+.3]:[x-wait,z+rest]
  const lamp=glow(root,x+engineX,floor+.49,z+aft-.035,.57,0x8ddfff)
  const cart=serviceCart(root,i)
  const jets=[]
  const [spacing,dy,dz]=[[1.94,.04,9.85],[1.9,-.85,7.23],[0,-.68,5.25],null,[2.7,-.9,8.48],[1.49,.03,7.58]][f.userData.type]
  for(const side of spacing?[-1,1]:[0]){
   const plume=new T.Mesh(new T.ConeGeometry(.56,1,16),new T.MeshBasicMaterial({
    color:0x84e7ff,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
   plume.rotation.x=Math.PI/2;plume.position.set(side*spacing,dy,dz);f.add(plume)
   const flare=glow(plume,0,-.46,0,3.8,0x79cfff)
   jets.push({plume,flare})
  }
  systems.push({...canopy,jets,gear:f.userData.type===2?null:landingGear(f,f.userData.type)})
  const heading=new Map()
  return (a,time,incident,lead)=>{
   tow?.(a)
   const {hinge,helmet,jets,bay,gear}=systems[a.i]
   const emergency=incident?.slot===a.i
   const t=a.deck.prep/60,r=a.turnaround&&(!emergency||a.fault)?(service-a.turnaround)/60:0
   // The pilot disembarks while engineering holds the service countdown.
   const exit=emergency&&a.turnaround?Math.max(r,Math.min(landed+2.7,a.u)):r
   const parked=a.mode==='bay'&&!!a.frame
   if(a.visit)gear?.(a.visit.gear,a.visit.height/f.scale.y,Math.max(0,a.visit.height-(y-floor))/f.scale.y)
   else gear?.(a.mode==='bay'?1:a.mode==='launch'?1-ramp(a.u,railAlignment+.15,railAlignment+1.15):a.mode==='land'?ramp(a.u,4.55,6.3):0,
    (a.y-floor)/f.scale.y,Math.max(0,a.y-y)/f.scale.y)
   const visit=a.visit?.cycle
   helmet.visible=!parked&&!visit&&!!a.frame
   if(helmet.visible)systems[a.i].occupant(a.pilot.callsign,time)
   const returning=!!a.turnaround
   const cycle=boardingCycle(returning,t,r,exit)
   bay.value=parked||visit?1:0
   hinge.rotation.x=(visit?boardingCycle(visit.returning,visit.t,visit.r):cycle).open*1.07
   const worker=(index,role,path,progress,steps,signal)=>{
    // Crew heading back out walk facing forward, so remember which way each one is going.
    const key=index+'/'+role,last=heading.get(key)
    const leaving=last&&progress!==last.progress?progress<last.progress:!!last?.leaving
    heading.set(key,{progress,leaving})
    const pose=deckPose(leaving?path.back??departing(path):path,progress,steps,time,(index*5+role)%6,signal)
    people.person(index,role,time,pose,signal,null,role===2&&index===i&&a===lead?'Sparks':null)
   }
   boardingParty(people,i,time,deploy,cycle,parked&&a.pilot,id,height,x,z+nose,tilt,ladderOffset)
   if(a.mode==='launch'){
    const station=shooterStation(railSide(i),z,id)
    people.person(i,1,time,shooterPose(station,a.u-railAlignment,time,(i*5+1)%6))
   }
   const clear=ramp(t,seated+1.8,seated+3.4),signal=ramp(t,2,3)*(1-ramp(t,4.1,4.6))
   const step=parked?(a.turnaround?ramp(r,9,12):1-clear):0
   const approach=a.mode==='land'?ramp(a.u,4,7):0
   worker(i,1,p=>({x:x+2.38-p*1.1,z:z-3.1,yaw:1.57+.96*ramp(p,.73,1)}),
    step,8,(signal+approach)*(.84+.16*Math.sin(time*5)))
   const staged=emergency&&!!a.fault?ramp(time-incident.start/60,8,14):0
   const inspect=T.MathUtils.lerp(staged*.72,1,ramp(r,0,3))*(1-ramp(emergency?a.u:r,10,13.8))
   const preflightTech=parked&&!returning?ramp(t,.1,1.3)*(1-ramp(t,seated+2,seated+3.4)):0
   const ready=Math.max(preflightTech,staged*(1-ramp(emergency?a.u:r,5,9)))
   const port=emergency?engineX-.18:engineX
   const serviceX=engineX+.049
   // Original lanes, unless the wingtips or a centre fighter backing out are in the way.
   const tech=preflightTech?route([[x===0?x-3.1:x-wait,z+nose+.3],[x-.75-ladderOffset,z+nose+.3]],-.4):
    route([portPost,...x===0?[[x-wait,z+nose+.3],[x-wait,z+rest]]:[],...swept?[[x+port,z+rest]]:[],[x+port,z+(swept?work:aft+.17)]],-.4)
   worker(i,2,tech,ready,Math.max(26,Math.round(tech.length/.125)),ready*(.94+.16*Math.sin(time*3)))
   const trolley=swept?route([[x+wait+.39,z+rest+.1],[x+1.3,z+rest+.1],[x+1.3,z+aft+.48]],0):null
   const cartAt=trolley?.(inspect)
   cart.position.set(cartAt?cartAt.x:x+3.49-inspect*2.19,floor,cartAt?cartAt.z:z+aft+.48)
   const servicing=swept?route([[x+wait,z+rest],[x+serviceX,z+rest],[x+serviceX,z+work]],.22):
    p=>({x:x+3.1-p*(3.1-serviceX),z:z+aft+.42-.26*p,yaw:1.47-1.25*ramp(p,.82,1)})
   worker(i+3,2,servicing,inspect,swept?Math.round(servicing.length/.125):21,inspect*(1.12+.17*Math.sin(time*4)))
   lamp.visible=inspect>.92;lamp.material.opacity=.58+.16*Math.sin(time*6)
   status.color.set(a.turnaround?0xff932d:t||a.mode==='land'?0x55ffb3:0x72a0c6)
   let power=a.visit?.power??(parked?0:a.mode==='launch'?launchPower(a.u):
    a.mode==='land'?.35*(1-ramp(a.u,4.8,7.9)):.45)
   const surge=a.fault==='surge'
   if(surge)power*=.24+1.47*Math.max(0,Math.sin(time*16)+.28*Math.sin(time*39))
   for(const {plume:jet,flare} of jets){
    jet.material.color.set(surge?0xff7d32:0x84e7ff)
    flare.material.color.set(surge?0xff5924:0x79cfff)
    jet.visible=power>.01;jet.scale.y=power*(4+.28*Math.sin(time*49+i))
    flare.position.y=.35;flare.scale.set(4,4/Math.max(.1,jet.scale.y),1)
    flare.material.opacity=power*1.75
    jet.position.z=dz+jet.scale.y/2;jet.material.opacity=.58*power
   }
  }
 })
 batch(fixed)
 const guides=[]
 for(const d of [-1,1])for(let j=0;j<20;j++){
  const mat=new T.MeshBasicMaterial()
  for(const edge of [-1,1])box(root,mat,22.5*d+edge*3.7,6.22,48-9*j,.23,.06,2)
  guides.push({d,j,mat})
 }
 return (craft,time,ops)=>{
  for(const {key,rim,side} of railLights){
   const a=craft.find(f=>f.mode==='launch'&&railSide(f.stand)===side)
   const light=a?ramp(a.u,railStop-.65,railStop)*(1-ramp(a.u,railAlignment+.12,railAlignment+.5)):0
   key.intensity=76*light
   rim.intensity=86*light
   if(light){
    const z=stand(a.stand,a.type)[2]-5.1
    key.position.set(side*19.1,8.85,z-1.6)
    rim.position.set(side*24.3,10.65,z+1.6)
   }
  }
  people.begin()
  const lead=craft.find(a=>a.i===ops.incident?.slot)??craft.find(a=>a.turnaround)??craft[0]
  stations.forEach((draw,i)=>draw(craft.find(a=>a.stand===i),time,ops.incident,lead))
  people.end()

  for(const {d,j,mat} of guides){
   const moving=craft.find(a=>(a.mode==='land'||a.mode==='launch')&&d===railSide(a.stand))
   const active=!!moving
   const landing=moving?.mode==='land'
   const phase=(j+(landing?1:-1)*time*8)*Math.PI/4
   mat.color.set(active?(landing?0x4fffc3:0xffac43):0x395578)
   if(active)mat.color.multiplyScalar(.45+2.5*Math.max(0,Math.cos(phase))**3)
  }
 }
}
