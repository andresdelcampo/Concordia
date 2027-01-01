import * as T from 'three'
import {charted,systems,systemOf,flashTicks,followsJump,airborne,jumpGateAhead,jumpVanish,jumpPhase} from './systems.js'

const $=id=>document.getElementById(id)
export function sectorChart(s,craft,order){
 let selected=null
 const stars=systems.map(({name,x,y,sun},i)=>{
  const star=document.createElement('button')
  star.style.left=x+'%';star.style.top=y+'%'
  star.style.setProperty('--star','#'+sun.toString(16).padStart(6,'0'))
  star.textContent=name
  star.onclick=()=>{if(!s.jump){selected=i;update()}}
  $('starMap').append(star)
  return star
 })
 const field=$('starMap').querySelector('svg')
 for(let i=1;i<=180;i++){
  const point=document.createElementNS(field.namespaceURI,'ellipse')
  point.setAttribute('cx',i*61.803%100)
  point.setAttribute('cy',i*i*3.721%100)
  point.setAttribute('rx',.11);point.setAttribute('ry',.21)
  point.setAttribute('fill',i%4?'#badcff55':'#badcffaa')
  field.prepend(point)
 }
 $('recallJump').onclick=()=>order(selected,'recall')
 $('jumpNow').onclick=()=>order(selected,'now')
 $('abort').onclick=()=>order(null,'cancel')
 function update(){
  if(s.jump)selected=s.jump.to
  if(selected===s.system)selected=null
  const from=systemOf(s),to=systems[selected]
  stars.forEach((star,i)=>{
   const waiting=craft.filter(a=>a.away?.system===i)
   const label=systems[i].name+(waiting.length?' · '+waiting.length+' OUT':'')
   if(star.textContent!==label)star.textContent=label
   star.title=[systems[i].station?.name??'No station',...waiting.map(a=>a.pilot.callsign)].join(', ')
   star.classList.toggle('waiting',!!waiting.length)
   star.disabled=i===s.system
   star.hidden=!charted(s,i)
   star.setAttribute('aria-pressed',i===selected)
  })
  $('courseLine').setAttribute('d',to?'M'+from.x+' '+from.y+' L'+to.x+' '+to.y:'')
  $('route').textContent=from.name+(to?' → '+to.name:' · Select a star')
  const out=craft.filter(a=>airborne(a)&&!followsJump(a)).length,waiting=craft.filter(a=>a.away?.system===selected).length
  const departure=out?'Jump now leaves up to '+out+' behind in '+from.name+'.':craft.some(followsJump)?'Patrolling Broadswords will jump with us.':craft.some(a=>a.away)?'All local craft aboard.':'All fighters aboard.'
  $('manifest').textContent=s.jump?.phase==='jump'?'Resume to jump':s.jump?.phase==='charge'?'Charging jump drive · '+Math.floor(s.reactor.jump)+'%':s.jump?'Recalling wings · '+out+' still out':
   (to?(to.station?.name??'No station')+' / ':'')+departure+(waiting?' Recover '+waiting+' on arrival.':'')
  $('abort').hidden=!['recall','charge'].includes(s.jump?.phase)
  for(const id of ['recallJump','jumpNow']){
   $(id).disabled=!to||!!s.jump
   $(id).hidden=!!s.jump
  }
 }
 return update
}

// The jump point: a blue-white star with cross spikes and converging streams.
// t rises 0→1 as a ship reaches it, peak flares at the crossing. The corona is
// child 0. Every ship that jumps, Concordia or civilian, uses this one look.
export function jumpGate(){
 const gate=new T.Group()
 const field=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  uniforms:{energy:{value:0},pulse:{value:0}},
  vertexShader:`varying vec2 v;
   void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;
   uniform float energy,pulse;
   float rays(vec2 p){
    vec2 a=abs(p);
    return exp(-min(a.x,a.y)*90./(.22+length(a)) - 4.8*length(a));
   }
   void main(){
    float r=length(v);
    float spikes=rays(v)+.42*rays(mat2(.707,.707,-.707,.707)*v*1.35);
    float hot=exp(-r*r*100.)*6.+exp(-r*13.)*2.;
    float glow=exp(-r*6.)*.78;
    vec3 col=vec3(.12,.48,1.)*(glow+spikes*6.)+vec3(.74,1.,1.)*hot;
    col+=vec3(.15,.55,1.)*pulse*exp(-r*r*15.)*5.;
    gl_FragColor=vec4(col*energy*(1.-smoothstep(.76,1.,r)),1.);
   }`
 })
 const corona=new T.Mesh(new T.PlaneGeometry(2,2),field)
 gate.add(corona)
 // Short, tapered streams converge from both sides of the crossing plane.
 const count=140,buffer=new T.BufferGeometry()
 const vertices=new T.BufferAttribute(new Float32Array(count*6),3)
 const colors=new T.BufferAttribute(new Float32Array(count*6),3)
 for(let i=0;i<count;i++){
  colors.setXYZ(i*2,.32,.82,1.5)
  colors.setXYZ(i*2+1,0,0,0)
 }
 buffer.setAttribute('position',vertices);buffer.setAttribute('color',colors)
 const streaks=new T.LineSegments(buffer,new T.LineBasicMaterial({vertexColors:true,
  blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
 streaks.frustumCulled=false
 gate.add(streaks)
 gate.visible=false
 const draw=(t,peak)=>{
  corona.scale.setScalar(45+225*t+510*peak)
  field.uniforms.energy.value=T.MathUtils.smoothstep(t,0,.32)*(1.3+peak*2)
  field.uniforms.pulse.value=peak
  streaks.material.opacity=t*t
  for(let i=0;i<count;i++){
   const a=i*2.39996,u=(i*.75487766+2*t)%1
   for(let j=0;j<2;j++){
    const q=1-u+j*(.04+.14*peak),r=q*(90+(i*137)%260)
    vertices.setXYZ(i*2+j,r*Math.cos(a),r*Math.sin(a),q*((i*113)%480-240))
   }
  }
  vertices.needsUpdate=true
 }
 return {gate,draw}
}
export {jumpTravel,jumpGateAhead,jumpVanish,jumpPhase} from './systems.js'

// A fixed star on the flight axis. Its light and depth-tested corona share
// the hull's world coordinates. The camera watches the ship overtake it.
export function jumpEffect(scene){
 const {gate,draw}=jumpGate()
 scene.add(gate)
 const light=new T.PointLight(0x78dfff,0,950,2)
 // Keep the light count constant so the jump never recompiles hull shaders.
 scene.add(light)
 const secondary=Array.from({length:3},()=>{
  const effect=gate.clone(),glow=new T.PointLight(0x78dfff,0,500,2)
  scene.add(effect,glow)
  return {effect,glow}
 })
 return (camera,at,s,ship,wing,craft,active,contacts=[])=>{
  gate.visible=active
  if(!active){light.intensity=0;secondary.forEach(({effect,glow})=>{effect.visible=false;glow.intensity=0});return}
  const {side,t,travel,peak}=jumpPhase(s.jump.ticks/flashTicks-1)
  const surge=t**3,gateZ=-side*jumpGateAhead
  const shift=at(0,0,-side*travel).sub(at(0,0,0))
  ship.position.add(shift)
  ship.visible=travel<jumpVanish
  wing.forEach((m,i)=>{
   if(!airborne(craft[i])||craft[i].mode==='land'||craft[i].mode==='launch'){
    m.position.add(shift);m.visible&&=ship.visible
   }
  })
  gate.position.copy(at(0,0,gateZ))
  gate.rotation.y=-s.h*Math.PI/180
  draw(t,peak)
  const scale=45+225*t+510*peak
  light.position.copy(gate.position)
  light.intensity=t*t*2400000
  secondary.forEach(({effect,glow},i)=>{
   const a=contacts[i]
   effect.visible=!!a
   if(!a){glow.intensity=0;return}
   const offset=at(0,0,gateZ).sub(at(0,0,0))
   effect.position.set(a.x,a.y,a.z).add(offset)
   effect.rotation.y=-s.h*Math.PI/180
   effect.scale.setScalar(a.kind==='cruiser'?.48:.34)
   effect.children[0].scale.setScalar(scale)
   glow.position.copy(effect.position)
   glow.intensity=t*t*(a.kind==='cruiser'?550000:300000)
  })
  const wide=Math.max(1,1.56/camera.aspect)
  camera.fov=46
  const fleet=contacts.length?2.7:1
  camera.position.copy(at(side*(505-130*t)*wide*fleet,135*wide*fleet,side*(360*wide*fleet-270*t)))
  camera.lookAt(at(0,0,-side*(120+465*surge)))
 }
}
