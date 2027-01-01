import {combatAudio} from './combat-audio.js'
import {battleScore,battleMood} from './score.js'
import {priorities,priorityHints,detection} from './reactor.js'
import {detectedTraffic} from './campaign.js'
import {asteroidField} from './asteroids.js'
import {captainOrders} from './captain.js'
import {signal} from './command-watch.js'
import {traffic,waypoints} from './traffic.js'
import {warband,raiders,detectedRaiders,kilrathi} from './warband.js'
import {battleCamera} from './battle-camera.js'
import {stickView} from './stick-view.js'
import {stickControls} from './stick-keys.js'
import {takeStick,releaseStick,atStick} from './stick.js'
import {warbandModels,raiderSpan} from './warband-view.js'
import {directive,fleetActive} from './fleet-orders.js'
import {trafficModels,cameraDistances} from './traffic-view.js'
import {stationDeck,stationYaw,localCruiser} from './station-flight.js'
import {escortModels} from './escort-models.js'
import {localRadar} from './displays.js'
import {sectorChart,jumpEffect} from './jump-view.js'
import {systems,systemOf,surveys,flashTicks,airborne} from './systems.js'
import {createVoices} from './voices.js'
import {quarters} from './quarters.js'
import {kps,types,wingOrders,screenGroup} from './campaign.js'
import * as T from 'three'
import {advance,command,complement,deployed,driveLimit,elapsed,overheated,fresh,local,range,restore,wrap,rad} from './sim.js'
import {concordia} from './profiles.js'
import {railAlignment,railSide} from './flight.js'
import {engineMix} from './engines.js'
import {deckCrew} from './crew.js'
import {carrierDrive,wingExhaust} from './exhaust.js'
import {direct,deckLens} from './director.js'
import {radio,messages,speaker,phrase,echo,silenced,greets} from './comms.js'
import {deckTask} from './deck.js'
import {seated} from './cockpit-view.js'
import {names,pair,pairOf} from './patrol.js'
import {navTeams,outbound,routeFor,routeLabel,scanRadius} from './missions.js'
import {flagship} from './fleet.js'
import {squadronCraft} from './fighters.js'
import {wearing} from './wrecks.js'
import {spray} from './spray.js'
import {hush,pacer} from './quality.js'
import {software} from './battle-fx.js'
import {hangar} from './hangar.js'
import {cinema} from './cinema.js'
import {panelize} from './surfaces.js'
import {heavens} from './sky.js'
import {connectPortraits} from './instruments.js'
import {pilotView} from './pilot-view.js'
import {watchroom} from './watchroom.js'
import {observationDeck} from './observation.js'
import {missionBeat,objective} from './mission-beats.js'
import {stardate,warCard,castaway,cloaked} from './war.js'
import {rescueView} from './rescue-view.js'
async function initialize(){
window.addEventListener('contextmenu',event=>event.preventDefault())
const pilot=pilotView()
const $=id=>document.getElementById(id), V=T.Vector3
const stage=$('startup').stage
let seed=38
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const context=$('world').getContext('webgl2',{antialias:true,powerPreference:'high-performance'})||$('world').getContext('webgl2')
if(!context)throw new Error('WebGL 2 unavailable. Enable graphics acceleration in Chrome Settings → System and relaunch Chrome.')
const renderer=new T.WebGLRenderer({canvas:$('world'),context})
connectPortraits(renderer)
const draw=cinema(renderer)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.28,30000)
const {sync:syncEscorts,hangar:gettysburg}=escortModels(scene)
const syncTraffic=trafficModels(scene)
let kilrathiFleet,syncRescue
let raiderIndex=0
let trafficIndex=0
let stationView=-1,stationPan=0,stationTilt=0,stationFov=62
let loungePan=0,loungeTilt=-.04,loungeFov=50,loungeSpot=0
const deckViews=[
 ['Bay 3',11,2.1,62,.63,.17,62],
 ['Flight line',12,1.35,53,1.04,.05,55],
 ['Approach',0,4.6,168,0,-.015,46],
 ['Departure',0,1.8,56,Math.PI,.05,62]
]
const onStationDeck=()=>view===0&&mode===9&&stationView>=0
let escortCode,escortIndex=0,escortAz=2.2,escortEl=.34,escortZoom=1
const pace=software(renderer)?null:pacer()
let sharpness=1,lastPicture=0
function resize(){
 renderer.setPixelRatio(sharpness*Math.min(1.5,devicePixelRatio,Math.sqrt(4500000/(innerWidth*innerHeight))))
 renderer.setSize(innerWidth,innerHeight,false)
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
}
resize();window.onresize=resize
let saveEnabled=true,world=fresh(),view=0,mode=0,paused=false,warp=1,hidden=false,az=.97,el=.30,dist=457,pan=0,tilt=0,zoom=59
// The save key predates the game's rename; changing it would lose saved patrols.
const key='meridian-patrol-1'
try{
 const saved=localStorage.getItem(key)
 if(saved)world=restore(saved)
}catch{saveEnabled=false;$('log').textContent='Patrol unavailable  /  Reset to enable saving'}
const s=world.ships.find(a=>a.kind==='carrier'),craft=complement(world,s.id)
// Radio silence is an order for one sortie, not a setting kept between sessions.
if(s.ops)s.ops.silent=s.ops.silentOut=false
// Nobody is holding the stick when a patrol is loaded.
delete s.stick
// Radio plays at 1× and 3×. At 8× calls would pile up, and the ALS
// countdown only matches the touchdown at 1×.
const radioOn=()=>soundOn&&audio?.state==='running'&&warp<=3
const issue=(type,value,system)=>{
 const ok=command(world,s.id,{type,value,system})
 if(ok&&radioOn())transmit?.(type==='launchPair'?'patrol':type==='priority'?'power':type)
 return ok
}
// Older watches finish their current rotation before a manual refit.
if(craft.every(f=>f.type===f.i%3)&&!s.watch)command(world,s.id,{type:'loadout',value:'standard'})
const time=()=>elapsed(world)
const tail=f=>(f.id.includes('/reserve/')?'R':'A')+f.id.split('/').at(-1)
// Mission title cards queue up so simultaneous events each get their moment.
const beats=[];let beatShown=null,beatUntil=0
function showBeat(title,detail){
 if([beatShown,...beats].some(b=>b?.[1]===detail))return
 beats.push([title,detail]);if(beats.length>3)beats.shift()
}
function updateBeat(now){
 if(now>beatUntil&&beats.length){
  beatShown=beats.shift();beatUntil=now+(beats.length?3200:4600)
  $('beat').firstChild.textContent=beatShown[0];$('beat').lastChild.textContent=beatShown[1]
 }else if(now>beatUntil)beatShown=null
 $('beat').hidden=!beatShown
 $('beat').classList.toggle('fade',!!beatShown&&now>beatUntil-500)
}
let killTick=-1,lastScore=''
function onEvent(event){
 const {type,id,relay}=event
 const fly=s.stick?'':' · Z to fly'
 if(type==='stickClear'){sight.note('Skies clear  ·  '+relay+'  ·  L takes you home',7);return}
 if(type==='stickScore'){lastScore=relay;return}
 if(type==='stickLost'){
  // Stay with the fighter as the pilot nurses it home.
  if(view===0&&(mode===13||mode===7)){
   const a=craft.find(a=>a.id===id)
   if(a?.mode==='patrol'){battle.setStyle(0);battle.watch('f'+a.i);setMode(13)}else setMode(6)
  }
  if(relay==='damage')showBeat('Out of the fight',lastScore+'  ·  Z for another fighter')
  return announce(craft.find(a=>a.id===id)?.pilot.callsign+' / '+({damage:'Too badly hit · the pilot takes her home',fault:'Thrust failure · the pilot takes her home',recall:'Recalled · the pilot has the stick'})[relay])
 }
 if(type==='kill'&&s.stick&&craft[s.stick.i]?.id===id)sight.note(relay.replace('Kilrathi ','')+' destroyed',3.2)
 if(type==='kill'){
  const ace=craft.find(a=>a.id===id)
  killTick=event.tick
  return announce((ace?ace.pilot.callsign+(s.stick?.i===ace.i?' (you)':'')+' / '+ace.pilot.career.kills+(ace.pilot.career.kills===1?' kill':' kills')+' · ':'TCS Concordia / ')+relay.replace('Kilrathi ','')+' destroyed')
 }
 if(type==='battleOver')return showBeat('Raid destroyed',relay)
 if(type==='flypast')return announce(craft.find(a=>a.id===id)?.pilot.callsign+' / Requesting a flyby')
 if(type==='ptcCharging'){showBeat('Phase-Transit Cannon','Charging · target '+relay);return announce('Iqbal / Phase-Transit Cannon charging · '+relay)}
 if(type==='ptcFired')return announce('Phase-Transit Cannon / Fired at the '+relay)
 if(type==='ptcFault')return announce('Iqbal / Cannon fault · the coils burnt out before the shot')
 if(type==='ptcStandDown')return announce('Iqbal / Target lost · cannon standing down')
 if(type==='navAmbush'&&outbound(s)?.nav!=null){
  const beat=missionBeat(s,craft,event)
  showBeat(...beat);return announce(beat.join(' / '))
 }
 if(type==='navAmbush'&&cloaked(s.skirmish))return
 if(type==='navAmbush')return announce('Nav '+(relay+1)+' / Kilrathi fighters · scan on hold'+fly)
 if(type==='convoyAttack')return announce('Convoy under attack / '+relay+' Kilrathi inbound'+fly)
 if(type==='transportHit')return announce(relay+' / Taking fire')
 if(type==='transportLost')return announce(relay+' destroyed / Escort failed')
 if(type==='missionClear')return announce('Area clear / '+relay+' kills this sortie')
 if(type==='interceptBombers')return announce('Scramble fighters / Intercept Grikaths')
 if(type==='incomingTorpedo')return announce('Incoming torpedo / '+relay)
 if(type==='strikeIntercepted')return announce(relay+' / Broadsword torpedo shot down')
 if(type==='torpedoStopped')return announce('Point defense / Torpedo destroyed')
 if(type==='torpedoImpact')return announce('Torpedo hit / Shields '+relay+'%')
 if(type==='scramble')return announce('Scramble Broadswords / Fighter escort assigned')
 if(type==='torpedoAway')return announce('Torpedo away / '+relay)
 if(type==='raidWarning'&&warp<=3)battleSounds?.alarm()
 if(type==='raidWarning')return announce('Inbound Kilrathi raid / '+(deployed(craft)?'Flight ops alerted':'P for carrier defence'))
 if(type==='hostiles')return announce('Red alert / '+relay+' Kilrathi contacts')
 if(type==='combatKill'&&relay&&killTick===event.tick)return
 if(type==='combatKill')return announce(relay?'Kill confirmed / '+relay+' hostiles remaining':'Kilrathi group destroyed')
 if(type==='combatDamage')return announce(craft.find(a=>a.id===id).pilot.callsign+' / Combat damage · breaking off')
 const news=warCard(s,event)
 if(news){
  showBeat(...news)
  if(type!=='arrival')return announce(news.join(' / '))
 }
 const beat=missionBeat(s,craft,event)
 if(beat&&(type.startsWith('station')||type.startsWith('gettysburg'))){
  beats.length=0;beatUntil=0
 }
 if(beat)showBeat(...beat)
 if(type==='fleetReport'||type==='fleetLaunch'){
  const entry=s.fleet.log.at(-1)
  return announce(entry.by+' / '+entry.message)
 }
 const mission=outbound(s)
 if(mission?.task&&['navOutbound','navArrival','navClear'].includes(type)){
  const name=mission.op?mission.title:mission.task==='identify'?'Unknown contact':['Rendezvous','Convoy escort','Nav '+((mission.jumpNav??2)+1)+' jump point'][mission.leg]
  return announce(names[mission.team]+' / '+name+' · '+({navOutbound:'En route',navArrival:'Checking in',navClear:'Confirmed'})[type])
 }
 if(['escortJoined','convoyArrived','convoyDocked','convoyJumpOut','convoyJumpIn'].includes(type))return beat&&announce(beat[0]+' / '+beat[1])
 if(type==='arrival'&&id===s.id){enterSystem();return}
 if(type==='intercept')return announce('Point defence / Fragment destroyed · '+s.reactor.debris+' remaining')
 if(type==='impact')return announce('Debris impact / Shields '+Math.floor(s.reactor.shields)+'%')
 if(type==='breach')return announce('Shield breach / Reactor overheating')
 if(type==='survey')return announce('Survey complete  /  Nav '+(relay+1))
 if(type==='holding'&&id===s.id)return announce('Helm  /  Holding station')
 const a=craft.find(f=>f.id===id)
 if(type==='debrief')return announce('Angel / '+routeLabel(s.debrief))
 if(a&&type==='reserveFuel')return announce(a.pilot.callsign+' / Fuel reserve, returning')
 if(a&&type==='navOutbound')return announce(a.pilot.callsign+' / Flight formed, proceeding to Nav '+((relay??0)+1))
 if(a&&type==='navArrival')return announce(a.pilot.callsign+' / Surveying Nav '+(relay+1))
 if(a&&type==='navClear')return announce(a.pilot.callsign+' / Nav '+(relay+1)+' clear · '+(relay===2?'Returning to Concordia':'Proceeding to Nav '+(relay+2)))
 if(type==='onStation'&&a)return announce(names[pairOf(a)]+'  /  On station')
 if(a){
  if(radioOn()&&!silenced(type,s)&&!echo(s.ops.history,event,craft))transmit?.(type,a,warp===1,relay)
  if(messages[type])announce((type==='secured'&&!greets(a)?'Deck  /  Secured':speaker(type,a)+'  /  '+phrase(type,a,relay))+(type==='secured'?'  ·  '+a.pilot.callsign+'  /  Hull '+a.frame.condition+'%  /  Sorties '+a.pilot.sorties:''),false)
  return
 }
}
function save(){if(!saveEnabled)return;try{localStorage.setItem(key,JSON.stringify(world));return true}catch{$('log').textContent='Local save unavailable'}}
window.onpagehide=save;setInterval(save,3000)
function toggleFleet(on){
 if(!issue('fleet',on))return false
 if(on){setView(0);setMode(6)}
 save();refresh()
 return true
}
const interiors=quarters(s,craft,world,save,toggleFleet)
const orders=captainOrders(world,s,craft,text=>announce(text))
let broadcast
function listen(){
 const quiet=s.ops.silent?'Silence':'Audio'
 if($('sound').textContent!==quiet){$('sound').textContent=quiet;$('sound').title=s.ops.silent?'Radio silence ordered · lifts when the wing is back aboard, or order Broadcast freely':'Toggle ambient sound'}
 const line=signal(s,world.tick)
 if(line===broadcast)return
 broadcast=line
 $('signal').hidden=!line
 if(!line)return
 $('signal').firstChild.textContent=line.by+'   /   '+line.channel
 $('signal').lastChild.textContent=line.said??line.text
 if(radioOn()&&!paused)
  voices?.report({...line,text:line.said??line.text,short:line.voice},Object.keys(s.command.staff).indexOf(line.role))
}
if(stage)await stage('Loading star system…')
const jumpShot=jumpEffect(scene)
const {stars,select:selectSky}=heavens(renderer,scene,random)
const light=new T.DirectionalLight(0xfff0de,5.9)
scene.userData.sun=light
scene.add(light,light.target,new T.HemisphereLight(0x9db6df,0x5c6478,.56))
light.castShadow=true;light.shadow.mapSize.set(2048,2048)
Object.assign(light.shadow.camera,{left:-255,right:255,bottom:-255,top:255,near:1,far:1300})
light.shadow.normalBias=.38;light.shadow.bias=-.00028
const rim=new T.DirectionalLight(0xaacbff,1.42);rim.position.set(6,1.25,2);scene.add(rim)
const bay=concordia
// The retired Meridian hull drew 3189 values from this generator at this
// point. Skip them so the asteroid field keeps its familiar layout.
for(let i=0;i<3189;i++)random()
if(stage)await stage('Loading carrier…')
const ship=flagship(scene)
if(stage)await stage('Loading hangar…')
const outside=ship.g.children.length
ship.room=hangar(ship)
const rooms=ship.g.children.slice(outside)
let cockpit
function bridge(){
 if(!cockpit){
  cockpit=watchroom(ship.g)
  cockpit.g.position.set(...bay.eye)
  cockpit.g.visible=false
  cockpit.bind(ui)
 }
 return cockpit
}
// The Forward Observation Deck fronts the island, looking out over the bow.
let lounge
ship.drive=carrierDrive(ship.g,ship.mounts)
// Canopies, ground crew and exhaust depend on the aircraft at each post.
const deckSets=new Map()
function assignDeck(){
 const key=craft.map(a=>a.type).join(',')
 let set=deckSets.get(key)
 if(!set){
  const root=new T.Group()
  ship.g.add(root)
  const models=craft.map(a=>{
   const m=squadronCraft(scene,a.type)
   m.userData.wear=wearing(m,m.userData.length)
   m.userData.type=a.type
   m.scale.setScalar(bay.craftScale)
   return m
  })
  set={root,models,crew:deckCrew(root,models,craft),exhaust:wingExhaust(models,craft)}
  deckSets.set(key,set)
 }
 for(const entry of deckSets.values()){
  entry.root.visible=entry===set
  if(entry!==set)for(const m of entry.models)m.visible=false
 }
 ship.crew=set.crew
 ship.exhaust=set.exhaust
 wing=set.models
}
let wing,followIndex=0,wingAz=2.42,wingEl=.39,wingZoom=1
let storageView=false,runwayView=true
if(stage)await stage('Loading air wing…')
assignDeck()
if(stage)await stage('Loading asteroids…')
const rocks=asteroidField(random)
scene.add(rocks)
function enterSystem(){
 const {sun,name,station}=systemOf(s)
 $('stationExterior').hidden=$('station').hidden=!station
 stationView=-1
 $('region').textContent=$('localName').textContent=name
 $('registry').textContent=bay.id+' / '+name+' · Enigma Sector'
 light.color.setHex(sun)
 rocks.rotation.y=s.system*1.17
 selectSky(s.system)
}
enterSystem()
let audio,gain,engine,battleSounds,score,musicOn=true,updateEngines,transmit,voices,logEnd=0,soundOn=true
function announce(msg,chime=true){
 $('log').textContent='›  '+msg;logEnd=performance.now()+4300
 if(chime&&soundOn&&audio?.state==='running'){
 const osc=audio.createOscillator(),amp=audio.createGain(),t=audio.currentTime
 osc.frequency.value=570;osc.frequency.setValueAtTime(780,t+.07)
 amp.gain.setValueAtTime(.034,t);amp.gain.exponentialRampToValueAtTime(.0001,t+.27)
 osc.connect(amp).connect(audio.destination);osc.start();osc.stop(t+.3)
 }
}
function jumpSound(){
 if(!soundOn||audio?.state!=='running'||s.jump.ticks>=flashTicks)return
 const t=audio.currentTime,peak=t+(flashTicks-s.jump.ticks)/60
 for(const f of [48,72,97]){
  const tone=audio.createOscillator(),amp=audio.createGain()
  tone.frequency.setValueAtTime(f,t)
  tone.frequency.exponentialRampToValueAtTime(f*6,peak)
  tone.frequency.exponentialRampToValueAtTime(f*.6,peak+.65)
  amp.gain.setValueAtTime(.0001,t)
  amp.gain.linearRampToValueAtTime(.037,peak)
  amp.gain.exponentialRampToValueAtTime(.0001,peak+1.5)
  tone.connect(amp).connect(audio.destination)
  tone.start(t);tone.stop(peak+1.5)
 }
}
function audioStatus(){
 const button=$('sound'),waiting=soundOn&&audio?.state!=='running'
 button.classList.toggle('on',soundOn)
 button.setAttribute('aria-pressed',String(soundOn))
 button.title=waiting?'Sound enabled · interact to start playback':soundOn?'Mute sound':'Enable sound'
 button.dataset.state=waiting?'waiting':soundOn?'playing':'muted'
}
function unlock(){
 if(soundOn&&audio?.state==='suspended')audio.resume().catch(audioStatus)
}
try{
 audio=new AudioContext();gain=audio.createGain();gain.gain.value=.013;gain.connect(audio.destination)
 updateEngines=engineMix(audio,craft)
 battleSounds=combatAudio(audio)
 score=battleScore(audio)
 voices=createVoices(audio);transmit=radio(audio,voices)
 for(let f of [42,43.2,84,124]){
 engine=audio.createOscillator();engine.frequency.value=f;engine.connect(gain);engine.start()
 }
 audio.onstatechange=audioStatus
 for(const event of ['pointerdown','keydown','touchend'])window.addEventListener(event,unlock)
 $('sound').onclick=()=>{
  soundOn=!soundOn
  if(soundOn)unlock()
  else {battleSounds.stop();score.silence();voices.stop();globalThis.speechSynthesis?.cancel();audio.suspend().catch(audioStatus)}
  audioStatus()
 }
 audioStatus()
 try{musicOn=localStorage.getItem('concordia-music')!=='0'}catch{}
 const music=$('music'),tune=()=>{music.classList.toggle('on',musicOn);music.setAttribute('aria-pressed',String(musicOn));music.title=musicOn?'Turn the battle score off':'Turn the battle score on'}
 music.onclick=()=>{
  musicOn=!musicOn
  if(!musicOn)score.silence()
  try{localStorage.setItem('concordia-music',musicOn?'1':'0')}catch{}
  tune()
 }
 tune()
}catch{
 soundOn=false;$('sound').disabled=true;$('sound').title='Audio unavailable'
}
function orderJump(value,mode){
 if(value==null&&mode!=='cancel')return
 if(!command(world,s.id,mode==='cancel'?{type:'cancelJump'}:{type:'jump',value,mode}))return
 save()
 if(s.jump?.phase==='charge')announce('Jump queued / Charging drive')
 else if(s.jump?.phase==='jump'||s.jump&&mode==='now'){setView(0);if(paused)announce('Jump ordered  /  Resume with Space')}
 else if(s.jump)announce('Costa  /  Jump to '+systems[s.jump.to].name+' once the wing is aboard')
 else announce('Jump cancelled  /  Recovery continues')
 refresh()
}
sectorChart(s,craft,orderJump)
function chooseView(i){
 if(i>=2)return toggleConsole(i===2?6:1)
 if(i===0)setMode(0)
 setView(i)
}
for(let i=0;i<2;i++)$('v'+i).onclick=()=>chooseView(i)
let showRoster=!!s.watch||!!s.routes?.length
const cameraIds=['v0','deck','follow','glide','hangar','bow','director','pilot',null,'traffic','lounge',null,'kilrathi','battle']
// Angel's terminal carries the roster now; the aside only hosts its selects.
function updateRosterVisibility(){
 $('roster').hidden=true
}
function updateCameras(){
 updateRosterVisibility()
 const cruiser=view===0&&mode===11
 const station=onStationDeck(),hangar=view===0&&(mode===4||cruiser||station)
 $('repairToggle').style.display=cruiser||station?'none':''
 $('visitGettysburg').style.display=cruiser?'':'none'

 const active=view!==0?null:hangar?'hangar':mode===8?screenGroup(s).find(a=>a.code===escortCode)?.kind:mode===9&&trafficIndex===0?'stationExterior':cameraIds[mode]
 const angle=view===1?(consoleView===6?'board':runwayView?'runway':consoleView<0?'chair':null):cruiser?'gettysburg':station?'station':hangar?(storageView?'rackView':'bayView'):null
 $('bridgeAngles').hidden=view!==1
 $('hangarAngles').hidden=!hangar
 for(const button of document.querySelectorAll('#cameras button,.angles button,#director,#v0,#hangar,#pilot')){
  const selected=button.id===active||button.id===angle
  button.classList.toggle('on',selected)
  button.setAttribute('aria-pressed',String(selected))
 }
 const more=active&&$(active).closest('#cameras')&&!hangar
 $('cameraToggle').classList.toggle('on',!!more)
 $('cameraName').textContent=more?$(active).firstChild.textContent.trim():''
}
// Bridge terminals, in watch order; 6 is the wall tactical board. Each
// officer works one screen: a click flies the camera into that glass and the
// captain presses the keys drawn on it (terminals.js). Esc returns to the chair.
const posts=['Conn / Helm','Nav / Jump','Comm / Fleet net','Flight Ops','Engineering','Command']
const shortcut=['','4','','R','','U / O','3']
const glass=['cyan','cyan','green','cyan','amber','cyan','cyan']
let consoleView=-1,consoleReturn=null,flyFrom=null
function consoleName(i){
 if(i===6)return 'Tactical board  ·  3'
 const o=s.ops.officers[i]
 return o.rank+' '+o.name+'  ·  '+posts[i]+(shortcut[i]?'  ·  '+shortcut[i]:'')
}
// Blend the camera from where it is now, in the ship's frame, so moving
// into or out of a console is one short glide rather than a cut.
function glide(){
 if(view!==1)return flyFrom=null
 ship.g.updateMatrixWorld()
 const turn=ship.g.getWorldQuaternion(new T.Quaternion()).invert()
 flyFrom={position:ship.g.worldToLocal(camera.position.clone()),quaternion:turn.multiply(camera.quaternion.clone()),fov:camera.fov,near:camera.near,at:performance.now()}
}
function openConsole(i){
 if(consoleView===i)return
 if(consoleView<0)consoleReturn=view===1?null:{view,mode}
 glide()
 if(view!==1)setView(1)
 runwayView=false
 consoleView=i;cockpit.focused=i
 ui.hover=null;ui.version++
 glowConsole(-1)
 const tabs=$('consoleTabs')
 tabs.replaceChildren(Object.assign(document.createElement('b'),{textContent:consoleName(i)}))
 const back=Object.assign(document.createElement('button'),{textContent:'Captain’s chair'})
 back.append(Object.assign(document.createElement('em'),{textContent:'Esc'}))
 back.onclick=leaveConsole;tabs.append(back)
 tabs.hidden=false
 document.body.dataset.console=glass[i]
 $('ui').classList.add('terminal')
 updateCameras()
}
function dropConsole(){
 consoleView=-1;cockpit.focused=-1
 ui.hover=null;ui.version++
 $('consoleTabs').hidden=true
 $('ui').classList.remove('terminal')
 delete document.body.dataset.console
 if(typeof canvas!=='undefined')canvas.style.cursor=''
}
// Back to the chair, or to the view a shortcut came from.
function leaveConsole(){
 if(consoleView<0)return false
 const back=consoleReturn;consoleReturn=null
 if(interiors.dialog.open)interiors.dialog.close()
 if(!back)glide()
 dropConsole()
 if(back){flyFrom=null;setView(back.view);if(back.view===0)setMode(back.mode)}
 updateCameras()
 return true
}
function toggleConsole(i){
 if(consoleView===i)return leaveConsole()
 openConsole(i)
}
function glowConsole(i,e){
 cockpit?.glow(i)
 canvas.style.cursor=i>=0?'pointer':''
 const tag=$('consoleTag')
 tag.hidden=i<0
 if(i<0)return
 tag.textContent=consoleName(i)
 tag.style.left=Math.min(e.clientX+18,innerWidth-tag.offsetWidth-12)+'px';tag.style.top=e.clientY+16+'px'
}
// What the terminals read and the keys they press. Each action reuses the
// command the old window issued, so the simulation sees the same orders.
const pickable=wingOrders.filter(name=>!['','Break and attack','Attack my target'].includes(name))
let wingPick=0
const ui={hits:[],hover:null,star:null,version:0,el:$,
 get flights(){
  const ready=navTeams(s,craft,true)
  return flights.map((f,n)=>({name:names[n],state:f.state.textContent,up:flying(n),order:f.order,nav:f.nav,canVisit:ready.includes(n)}))
 },
 wingOrder:()=>pickable[wingPick]??'',
 mission:()=>({mode:$('missionMode').textContent,text:$('mission').textContent}),
 fleet(){
  const active=fleetActive(s),r=s.routes?.[0]
  const ready=craft.every(a=>!a.away&&a.mode==='bay')&&!craft.some(a=>a.mission==='patrol')&&!r&&!s.watch&&!s.ops.incident
  return {active,off:!!s.jump||!active&&!ready,label:active?'TAKE COMMAND':s.fleet?'RESUME CAMPAIGN':'START CAMPAIGN'}
 },
 refusal:()=>orders.refusal(),
 call:()=>orders.call(),
 chart(){plot(true);return $('chart')},
 surveys:()=>surveys(world,s),
 contacts:()=>[...detectedTraffic(s).map(a=>({name:a.name,x:a.x,z:a.z,kind:a.kind==='contact'?'contact':'traffic'})),
  ...detectedRaiders(s).filter(a=>a.capital||a.local).map(a=>({name:a.name,x:a.x,z:a.z,kind:'hostile'})),
  ...screenGroup(s).map(a=>({name:a.name,x:a.x,z:a.z,kind:'escort'}))].sort((a,b)=>Math.hypot(a.x-s.x,a.z-s.z)-Math.hypot(b.x-s.x,b.z-s.z)),
 do:{
  roundTrip,
  heading:h=>{if(issue('heading',Math.round(wrap(h))%360))announce('Park  /  Coming to '+deg(h))},
  speed:v=>{if(issue('speed',Math.round(v*10)/10))announce('Park  /  Speed '+kps(v)+' KPS')},
  navigate:j=>{if(issue('navigate',j))announce('Helm  /  Approaching Nav '+(j+1))},
  priority:v=>issue('priority',v),
  power:(i,d)=>issue('power',d,i),
  captain:value=>{
   const ok=orders.order(value)
   if(!ok)announce(orders.refusal())
  },
  jump:(target,mode)=>orderJump(target,mode),
  loadout(){
   const lo=$('loadout'),plans=[...lo.options].filter(o=>!o.disabled)
   lo.value=plans[(plans.findIndex(o=>o.value===s.ops.loadout)+1)%plans.length].value
   lo.onchange()
  },
  cycleOrder:(d=1)=>{wingPick=(wingPick+d+pickable.length)%pickable.length},
  sendOrder:()=>{$('wingOrder').value=pickable[wingPick];$('wingOrder').onchange()},
  briefing:()=>interiors.show(0),
  crew:()=>interiors.show(3),
  fleet:()=>toggleFleet(!fleetActive(s)),
  fleetBoard:()=>interiors.show(4),
  chart:(fx,fy)=>chartOrder(fx,fy)
 }
}
// Topmost key under a point on terminal i: drawn keys before click zones.
function keyAt(i,x,y){
 const hits=ui.hits[i]??[],inside=h=>x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h
 return hits.findLast(h=>!h.zone&&inside(h))??hits.findLast(h=>h.zone&&inside(h))
}
function pressKey(hit){
 const key=keyAt(hit.i,hit.x,hit.y)
 if(!key)return
 key.act(hit.x,hit.y)
 ui.version++
 refresh()
}
// For scripted checks: press a key on a terminal by its label.
window.bridgeTerminal={
 open:openConsole,leave:leaveConsole,
 keys:i=>(ui.hits[i]??[]).filter(h=>!h.zone).map(h=>h.label),
 press(i,label){
  const key=(ui.hits[i]??[]).find(h=>!h.zone&&(label instanceof RegExp?label.test(h.label):h.label===label))
  if(!key)return false
  key.act(key.x+key.w/2,key.y+key.h/2);ui.version++;refresh();return true
 },
 zone(i,x,y){const key=keyAt(i,x,y);if(!key)return false;key.act(x,y);ui.version++;refresh();return true},
 star(name){const i=systems.findIndex(x=>x.name===name);if(i<0||i===s.system||s.jump)return false;ui.star=i;ui.version++;return true}
}
function setView(i){
 if(i>=2)return openConsole(i===2?6:1)
 const wasConsole=consoleView>=0
 if(wasConsole)dropConsole()
 $('seats').hidePopover();$('cameras').hidePopover()
 if(i===1&&view===1&&!wasConsole)runwayView=!runwayView
 view=i
 if(i===1)bridge().update(s,craft,time(),wing)
 for(let j=0;j<2;j++)$('v'+j).classList.toggle('on',i===j)
 updateCameras()
}
function setMode(i,seat){
 if((i===7||i===2)&&!craft.some(a=>a.frame&&!a.away))return announce('No local fighters  /  Systems [4] for recovery')
 if(i===7){
  const first=mode===7?(followIndex+1)%wing.length:mode===2?followIndex:0
  const local=wing.map((_,j)=>(first+j)%wing.length).filter(j=>craft[j].frame&&!craft[j].away)
  followIndex=seat??(mode===7?local[0]:local.find(j=>airborne(craft[j])||craft[j].deck.prep)??local[0])
  pilot.reset()
  announce(wing[followIndex].name+'  /  '+names[followIndex>>1]+' '+(followIndex%2+1)+(seated(craft[followIndex])?'':'  /  No pilot aboard'))
 }
 if(i===2){
  const first=mode===2?(followIndex+1)%wing.length:0
  followIndex=wing.map((_,j)=>(first+j)%wing.length).find(j=>airborne(craft[j]))??craft.findIndex(a=>a.frame&&!a.away)
  if(airborne(craft[followIndex]))announce(wing[followIndex].name+'  /  0'+(followIndex+1))
 }
 mode=i
 updateCameras()
 if(i===2&&!deployed(craft)&&!craft.some(airborne))announce('Wing cam standing by  /  Launch with F')
}
// WC2's outside views for any ship in a fight. Again for the next ship, S for
// the next kind of view.
const battle=battleCamera(),sight=stickView()
$('battle').onclick=()=>{
 const again=view===0&&mode===13
 const c=again||!battle.subject?battle.next(s,craft):{name:battle.title}
 if(!c)return announce('No fighters in space  /  Launch with F')
 setView(0);setMode(13)
 announce(c.name+'  /  '+battle.title+'  ·  A next ship, S next view')
}
const controls=stickControls($('world'),{s,craft,centre:sight.centre,say:t=>sight.note(t),emit:(type,id,relay)=>onEvent({tick:world.tick,type,id,relay}),act(what){
 const a=craft[s.stick.i]
 if(what==='pause')$('pause').click()
 else if(what==='help')sight.toggleHelp()
 else if(what==='look')pilot.cycle()
 else if(what==='view'){
  if(mode===7)chaseOwn();else enterCockpit(a.i)
 }else if(what==='release'||what==='home'){
  releaseStick(s,a)
  if(what==='home')issue('recallPair',a.i>>1)
  battle.setStyle(0);battle.watch('f'+a.i);setView(0);setMode(a.mode==='patrol'?13:6)
  announce(a.pilot.callsign+(what==='home'?' / Returning to base':' / I have the stick'))
 }
}})
function chaseOwn(){
 battle.setStyle(0);battle.recentre();battle.watch('f'+s.stick.i);setView(0);setMode(13)
}
// Take over the fighter on screen, or the one closest to the fight. With
// nobody in space Alpha is launched and the stick is yours past the bow.
$('stick').onclick=()=>{
 const shown=view===0&&(mode===7||mode===2)?followIndex:view===0&&mode===13&&battle.subject?.startsWith('f')?+battle.subject.slice(1):-1
 const out=craft.filter(a=>a.mission==='patrol').sort((a,b)=>(b.mode==='patrol')-(a.mode==='patrol')||!!b.intercept-!!a.intercept||a.i-b.i)
 let i=[shown,...out.map(a=>a.i)].find(i=>i>=0&&takeStick(s,craft,i))
 if(i==null){
  const n=[0,1,2].find(n=>issue('launchPair',n))
  if(n==null||!takeStick(s,craft,i=n*2))return announce('No fighter to take over  /  Launch with F or P')
 }
 warp=1;$('warp').textContent='1×'
 controls.start();sight.start()
 enterCockpit(i)
 announce(craft[i].pilot.callsign+'  /  You have the stick')
}
;['deck','follow'].forEach((id,i)=>{$(id).onclick=()=>{setView(0);setMode(i+1)}})
setView(0);setMode(6)
function enterCockpit(seat){
 setView(0);setMode(7,seat)
}
const seats=craft.map((a,i)=>{
 const b=document.createElement('button')
 b.innerHTML='<b></b><span></span><span></span>'
 b.onclick=()=>{if(craft[i].frame&&!craft[i].away)enterCockpit(i)}
 $('seatList').append(b)
 return b
})
function updateSeats(){
 const flying=view===0&&mode===7
 $('seats').querySelector('.row').hidden=!flying
 seats.forEach((b,i)=>{
  const a=craft[i],selected=flying&&followIndex===i
  b.disabled=!a.frame||!!a.away
  b.classList.toggle('on',selected)
  b.setAttribute('aria-pressed',String(selected))
  b.children[0].textContent=types[a.type]
  // Say plainly when the cockpit is empty: the pilot is in the ready room or still walking out.
  const empty=!!a.frame&&!a.away&&!seated(a)
  b.children[1].textContent=empty?'No pilot':a.pilot.callsign
  b.children[1].classList.toggle('empty',empty)
  b.title=empty?a.pilot.callsign+' is not in the cockpit':''
  b.children[2].textContent=a.away?systemOf(a.away).name:!a.frame?'Transfer':selected?'Current':deckTask(a)
 })
}
$('seats').onbeforetoggle=e=>{if(e.newState==='open')updateSeats()}
$('look').onclick=()=>{pilot.cycle();$('seats').hidePopover()}
$('scaleView').onclick=()=>{pilot.toggle();$('seats').hidePopover()}
// Without the local WC2 cockpit pictures there is no classic view to switch to.
if(!Object.keys(WC2_COCKPITS).length)$('scaleView').hidden=true
$('director').onclick=()=>{setView(0);setMode(6)}
function selectEscort(kind){
 const group=screenGroup(s).filter(a=>!kind||a.kind===kind)
 if(!group.length)return
 const current=view===0&&mode===8?group.findIndex(a=>a.code===escortCode):-1
 const ship=group[(current+1)%group.length]
 escortCode=ship.code
 setView(0);setMode(8)
 announce(ship.name+'  /  '+ship.kind)
}
$('cruiser').onclick=()=>selectEscort('cruiser')
$('destroyer').onclick=()=>selectEscort('destroyer')
$('stationExterior').onclick=()=>{
 stationView=-1
 trafficIndex=0
 setView(0);setMode(9)
 announce(traffic(s)[0].name)
}
$('glide').onclick=()=>{setView(0);setMode(3)}
$('traffic').onclick=e=>{
 const ships=traffic(s)
 if(e.shiftKey){
  if(ships[0].gone)return announce('No station in '+systemOf(s).name)
  stationView=onStationDeck()?(stationView+1)%deckViews.length:0
  stationPan=stationTilt=trafficIndex=0;stationFov=deckViews[stationView][6]
  setView(0);setMode(9)
  return announce(ships[0].name+' / '+deckViews[stationView][0])
 }
 if(ships.every(a=>a.gone))return announce('No friendly traffic in '+systemOf(s).name)
 if(onStationDeck())trafficIndex=-1
 stationView=-1
 trafficIndex=view===0&&mode===9?(trafficIndex+1)%ships.length:0
 while(ships[trafficIndex].gone)trafficIndex=(trafficIndex+1)%ships.length
 setView(0);setMode(9)
 announce(ships[trafficIndex].name+' / '+ships[trafficIndex].kind)
}
$('kilrathi').onclick=()=>{
 const ships=raiders(s)
 if(!ships.length)return announce('No Kilrathi ships in '+systemOf(s).name)
 raiderIndex=view===0&&mode===12?(raiderIndex+1)%ships.length:0
 setView(0);setMode(12)
 announce(ships[raiderIndex].name+' / '+ships[raiderIndex].kind)
}
function selectHangar(storage){
 storageView=storage
 setView(0);setMode(4)
}
$('hangar').onclick=$('bayView').onclick=()=>selectHangar(false)
$('rackView').onclick=()=>selectHangar(true)
$('gettysburg').onclick=()=>{
 if(!screenGroup(s).some(a=>a.code==='GB'))return announce('TCS Gettysburg  /  Out of system')
 gettysburg.reset(view===0&&mode===11)
 setView(0);setMode(11)
 announce('TCS Gettysburg  /  Flight deck')
}
function selectBridge(raised){
 setView(1)
 runwayView=raised
 updateCameras()
}
$('runway').onclick=()=>selectBridge(true)
$('chair').onclick=()=>selectBridge(false)
$('bow').onclick=()=>{setView(0);setMode(5)}
// Selecting the deck again steps between the back of the lounge and the window.
$('lounge').onclick=()=>{
 if(view===0&&mode===10)loungeSpot=1-loungeSpot
 setView(0);setMode(10)
 announce(loungeSpot?'Observation deck  /  At the window':'Observation deck  /  Lounge')
}
$('station').onclick=()=>$('traffic').onclick({shiftKey:true})
$('orders').onclick=()=>openConsole(2)
$('board').onclick=()=>toggleConsole(6)
$('cameras').onclick=e=>{if(e.target.closest('button'))$('cameras').hidePopover()}
$('plot').onclick=()=>setView(2)
$('pause').onclick=()=>{paused=!paused;if(paused){battleSounds?.stop();score?.silence()}$('pause').textContent=paused?'▶':'Ⅱ'}
$('warp').onclick=()=>{warp=warp===1?3:warp===3?8:1;$('warp').textContent=warp+'×'}
$('guide').onclick=()=>{$('help').style.display=$('help').style.display==='block'?'none':'block'}
$('close').onclick=$('guide').onclick
$('reset').onclick=()=>{if(confirm('Erase current patrol and restart?')){saveEnabled=true;world=fresh();save();location.reload()}}
// The bottom status panel is optional now that the bridge terminals carry
// every command; it stays off unless the captain turns it on.
function showStatus(on){
 $('ui').classList.toggle('nopanel',!on)
 $('statusPane').classList.toggle('on',on)
 $('statusPane').setAttribute('aria-pressed',String(on))
 try{localStorage.setItem('concordia-status-pane',on?'1':'0')}catch{}
}
showStatus((()=>{try{return localStorage.getItem('concordia-status-pane')==='1'}catch{return false}})())
$('statusPane').onclick=()=>showStatus($('ui').classList.contains('nopanel'))
$('film').onclick=()=>{$('seats').hidePopover();$('cameras').hidePopover();$('ui').classList.toggle('hidden',hidden=!hidden)}
// Wing orders cover every flight; each flight row launches or recalls its own pair.
$('launch').onclick=()=>{if(issue('patrol'))announce('Angel  /  Scramble fighters!');refresh()}
$('recallAll').onclick=()=>{if(issue('recover'))announce('Angel  /  All flights, return to base.');refresh()}
const flying=n=>pair(craft,n).some(a=>a.mission==='patrol')||outbound(s)?.team===n
function roundTrip(destination,team){
 if(!issue(destination,team))return announce('Flight ops / Check destination and flight readiness')
 const r=s.routes.find(r=>r.station&&!r.reason)
 followIndex=r.team*2
 setView(0);setMode(6)
 announce(names[r.team]+' / Land at '+r.title+' and return to Concordia')
 refresh()
}
$('visitGettysburg').onclick=()=>roundTrip('gettysburg')
function navOrder(team){
 const r=outbound(s)
 if(r&&(team==null||team===r.team)){if(issue('recallPair',r.team))announce('Angel  /  '+names[r.team]+', return to base.')}
 else if(issue('navPatrol',team)){
  showRoster=true
  followIndex=outbound(s).team*2
  if(view===0&&mode===0)setMode(6)
  announce('Angel / '+outbound(s).pilots.join(' and ')+', patrol Nav 1 → 2 → 3, then return')
 }
 refresh()
}
function flightOrder(n){
 if(flying(n)){if(issue('recallPair',n))announce('Angel  /  '+names[n]+', return to base.')}
 else if(issue('launchPair',n)){
  followIndex=n*2
  if(view===0&&mode===0)setMode(6)
  announce('Angel  /  '+names[n]+' flight, cleared to launch.')
 }
 refresh()
}
const icon='<svg viewBox="0 0 32 30"><path fill="currentColor" d="M16 0L21 15 31 24 20 22 18 29H14L12 22 1 24 11 15Z"/></svg>'
const flights=names.map((name,n)=>{
 const row=document.createElement('div');row.className='flight'
 row.innerHTML='<i>'+icon+icon+'</i><b>'+name+'</b><span></span><button></button><button title="Visit all three nav points, then return (N)">Patrol</button>'
 $('flights').append(row)
 const [order,nav]=row.querySelectorAll('button')
 order.onclick=()=>flightOrder(n)
 nav.onclick=()=>navOrder(n)
 return {row,marks:row.querySelectorAll('svg'),state:row.querySelector('span'),order,nav}
})
const shade=a=>a.away?'#ff846b':a.turnaround?'#cf9162':a.mode==='bay'&&a.mission!=='patrol'?'#59768a':a.mode==='patrol'?'#72eeff':'#ffb367'
function flightState(n){
 const team=pair(craft,n),w=s.watch,r=routeFor(s,team[0])
 if(r)return routeLabel(r).slice(names[n].length+3)
 if(w?.active===n)return 'On station'
 if(w?.relief===n)return 'Relief outbound'
 const away=team.find(a=>a.away)
 if(away)return 'Away · '+systemOf(away.away).name
 const fault=team.find(a=>a.fault)
 if(fault)return deckTask(fault)
 if(team.some(a=>a.mission==='patrol')){
  if(team.every(a=>a.mode==='patrol'))return 'On patrol'
  return team.some(a=>a.mode==='launch'||a.mode==='patrol')?'Launching':'Preflight'
 }
 if(team.some(a=>a.mode==='land'))return 'Landing'
 if(team.some(a=>a.mode!=='bay'))return 'Inbound'
 const service=Math.max(...team.map(a=>a.turnaround))
 if(service)return 'Service '+Math.ceil(service/60)+'s'
 if(team.some(a=>a.deck.prep))return 'Stand down'
 if(team.some(a=>!a.pilot.available))return 'Off duty'
 return 'Ready'
}
$('ships').onclick=()=>toggleConsole(3)
$('ships').onkeydown=e=>{if(e.key==='Enter')$('ships').click()}
$('watch').onclick=()=>{
 if(s.watch)$('recallAll').click()
 else if(issue('watch')){
  showRoster=true
  if(view===0&&mode===0)setMode(6)
  announce('Angel  /  Scramble fighters!')
 }
 refresh()
}
if(craft.every(f=>f.type===f.i%3)){
 const legacyOption=new Option('Legacy assignment','legacy');legacyOption.disabled=true
 $('loadout').add(legacyOption)
}
$('loadout').value=$('loadout').options.length>3?'legacy':s.ops.loadout
$('loadout').onchange=()=>{
 if(issue('loadout',$('loadout').value)){
  assignDeck()
  $('loadout').querySelector('[value="legacy"]')?.remove()
  refresh()
  save()
 }
 $('loadout').value=$('loadout').options.length>3?'legacy':s.ops.loadout
 $('loadout').blur()
}
for(const name of wingOrders){
 const option=new Option(name,name)
 option.disabled=['Break and attack','Attack my target'].includes(name)
 $('wingOrder').add(option)
}
$('wingOrder').onchange=()=>{
 const order=$('wingOrder').value
 const report=craft.map(a=>a.pilot.callsign+' '+(a.frame?a.frame.condition+'%':'on lift')).join(' · ')
 const ok=issue('wingOrder',order)
 announce(ok?order==='Damage report'?report:'Angel / '+order:'No patrol pair available')
 if(ok&&order==='Return to base'&&soundOn&&audio?.state==='running')transmit?.('recover')
 $('wingOrder').selectedIndex=0;$('wingOrder').blur()
}
const roster=names.map((name,n)=>{
 const row=document.createElement('article')
 row.innerHTML='<div class="row"><b>'+name+'</b><button aria-label="Recall '+name+'">Recall</button></div>'+
  '<div class="pilot"><span></span><span></span><span></span></div>'.repeat(2)
 $('roster').append(row)
 const recall=row.querySelector('button')
 recall.onclick=()=>{if(issue('recallPair',n))announce('Angel  /  '+name+', return to base.');refresh()}
 return {recall,heading:row.querySelector('b'),pilots:row.querySelectorAll('.pilot')}
})
function flightStatus(){
 const w=s.watch
 $('loadout').disabled=!!s.jump||!saveEnabled||!!s.watch||!!s.ops.incident||craft.some(a=>a.mode!=='bay'||a.mission!=='recover'||a.deck.prep||a.turnaround||!a.pilot.available)||s.ops.storage.some(f=>f?.travel)
 const route=outbound(s),current=route??s.routes?.[0]
 const nav=navTeams(s,craft),grounded=n=>!flying(n)&&pair(craft,n).every(a=>!a.away&&!routeFor(s,a))
 const visits=navTeams(s,craft,true)
 $('visitGettysburg').disabled=!visits.length||!localCruiser(s)
 flights.forEach(({row,marks,state,order,nav:navButton},n)=>{
  const team=pair(craft,n),up=flying(n)
  team.forEach((a,i)=>marks[i].style.color=shade(a))
  state.textContent=flightState(n)
  row.title=team.map(a=>a.pilot.callsign+' · '+types[a.type]+' '+(a.frame?tail(a.frame):'—')).join('   ')
  row.classList.toggle('up',up)
  order.textContent=up?'Recall':'Launch'
  order.classList.toggle('recall',up)
  order.disabled=up?!!s.jump||!!w&&w.active!==n&&w.relief!==n:!!s.jump||!!w||!!s.ops.incident||!grounded(n)
  navButton.style.visibility=up||!nav.includes(n)?'hidden':''
 })
 $('launch').disabled=!!s.jump||!!w||!!s.ops.incident||![0,1,2].some(grounded)
 $('recallAll').disabled=!!s.jump||!deployed(craft)&&!route
 $('watch').disabled=!!current||![0,1,2].some(n=>pair(craft,n).every(a=>!a.away))||!!s.jump||!w&&deployed(craft)
 $('watch').textContent=w?'End defense':'Carrier Defense'
 $('watch').classList.toggle('on',!!w)
 updateRosterVisibility()
 const queue=craft.filter(a=>a.mission==='patrol'&&a.mode==='bay')
 const countdown=w?.active!=null?'Relief '+Math.max(0,Math.ceil((w.due-world.tick)/60))+'s':'Off duty'
 $('watchClock').textContent=w?.relief!=null?'Launching':w&&w.active===null?'Standby':countdown
 if(current){
  $('watchClock').textContent=current.title??'Nav patrol'
  $('ops').textContent=routeLabel(current)
 }
 if(w)$('ops').textContent=(w.active===null?'Forming patrol':names[w.active]+' on station')+
  (queue.length?' · '+queue.length+' queued':w.relief!==null?' · '+names[w.relief]+' out':' · '+countdown)
 else if(craft.every(a=>a.mode==='bay')&&craft.some(a=>a.turnaround))$('ops').textContent='Turnaround · '+Math.ceil(Math.max(...craft.map(a=>a.turnaround))/60)+'s'
 if(s.ops.move)$('ops').textContent=(s.ops.move.inbound?'Dispatch from ':'Transfer to ')+'bay '+(s.ops.move.rack+1)+' / '+tail(s.ops.move.frame)
 else if(s.ops.incident)$('ops').textContent=names[s.ops.incident.slot>>1]+'  /  '+s.ops.incident.stage
 $('count').textContent=$('ops').textContent
 if($('roster').hidden)return
 roster.forEach(({heading,recall,pilots},n)=>{
  const active=w?.active===n,incoming=w?.relief===n
  heading.className=active?'station':incoming?'pending':''
  heading.textContent=names[n]+(active?' · On station':incoming?' · Outbound':'')
  const sortie=s.routes?.find(r=>r.team===n)
  if(sortie)heading.textContent=routeLabel(sortie)
  recall.hidden=!flying(n)||!!w&&!active&&!incoming
  pair(craft,n).forEach((a,i)=>{
   const [id,status,count]=pilots[i].children
   id.textContent=a.pilot.callsign+' '+types[a.type]+' '+(a.frame?tail(a.frame):'—')
   status.textContent=a.away?systemOf(a.away).name:a.fault?deckTask(a):a.deck.wave?'Parked orbit':a.turnaround?deckTask(a)+' '+Math.ceil(a.turnaround/60)+'s':a.mode!=='bay'?
    ({patrol:'Flying',launch:'Launch',return:'Inbound',land:'Landing'})[a.mode]:
    !a.pilot.available?'Off duty':queue.includes(a)?(queue.indexOf(a)+1)+' · '+deckTask(a):deckTask(a)
   count.textContent=a.frame?a.frame.condition+'%':'Lift'
   id.title=a.pilot.name+' / '+(a.frame?a.pilot.sorties+' pilot sorties / '+a.frame.sorties+' airframe sorties / '+a.frame.location:'Transfer in progress')
  })
 })
}
for(const id of ['speed','heading']){
 $(id).oninput=()=>issue(id,+$(id).value)
}
for(const [i,name] of ['Drive','Deck','Sensors'].entries()){
 let row=document.createElement('div');row.className='row'
 row.innerHTML='<b>'+name+'</b><button aria-label="Reduce '+name+'">−</button><div class="meter" id="m'+i+'">'+ '<i></i>'.repeat(craft.length)+'</div><button aria-label="Increase '+name+'">+</button>'
 $('power').append(row)
 row.querySelectorAll('button').forEach((btn,j)=>btn.onclick=()=>{
 issue('power',j?1:-1,i)
 })
}
const reserve=document.createElement('div')
reserve.className='row'
reserve.innerHTML='<select aria-label="Reactor priority">'+priorities.map((v,i)=>'<option title="'+priorityHints[i]+'">'+v+'</option>').join('')+'</select><output title="Shield / Weapon / Jump charge (%)"></output>'
$('power').append(reserve)
reserve.firstChild.onchange=()=>issue('priority',reserve.firstChild.value)
$('ships').innerHTML=icon.repeat(6)
window.onkeydown=e=>{
 if(!$('startup').hidden)return
 if(!interiors.dialog.open&&controls.key(e))return
 if(!paused&&s.jump?.phase==='jump'||e.repeat||interiors.dialog.open||e.target===reserve.firstChild||e.target===$('wingOrder')||e.target===$('loadout'))return
 // Ctrl+C and the like belong to the browser.
 if(e.ctrlKey||e.altKey||e.metaKey)return
 const k=e.key.toLowerCase()
 if(k==='escape'&&document.querySelector(':popover-open'))return
 if(k==='escape'&&$('help').style.display==='block'){$('close').click();return}
 if(k===' '&&e.target.closest('[popover]'))return
 if(k==='w')$('lounge').click()
 if(k==='i')interiors.show(0)
 if(k==='o'||k==='u')toggleConsole(5)
 if(k==='y')$('traffic').onclick(e)
 if(k==='k'&&e.shiftKey){
  if(command(world,s.id,{type:'spawnKilrathi'})){
   $('director').click()
   const group=s.skirmish??s.raid
   const counts={}
   for(const a of group.ships)counts[a.type]=(counts[a.type]??0)+1
   const ships=Object.entries(counts).map(([type,n])=>n+' × '+kilrathi[type].name).join(' + ')
   announce(ships+' inbound'+(paused?' / Resume to engage':''))
  }else announce(s.jump?'Jump in progress':'Kilrathi encounter already active')
  return
 }
 if(k==='k')$('kilrathi').click()
 if(k==='a')$('battle').click()
 if(k==='s'&&view===0&&mode===13)announce(battle.cycleStyle())
 if(k==='z')$('stick').click()
 if(k==='x'&&e.shiftKey){ui.do.captain('cannon');return}
 if(k==='c')enterCockpit()
 if(k==='g'){
  if(view===0&&mode===8&&escortCode==='GB')$('gettysburg').click()
  else if(view===0&&mode===9&&trafficIndex===0&&!onStationDeck())$('station').click()
  else selectHangar(inHangar()&&!storageView)
 }
 if(k==='l')$('board').click()
 if(k==='b'&&mode===7&&view===0)pilot.toggle()
 if(k==='v'&&mode===7&&view===0)pilot.cycle()
 if(k==='e'){
  announce(issue('emergency')?'Flight ops  /  Distress signal':'Requires a patrol pair on station and no active emergency')
 }
 if(k==='escape'&&mode===7)setMode(0)
 if(k==='escape'){$('help').style.display='none';if(!leaveConsole()&&hidden)$('film').click()}
 if('1234'.includes(k))chooseView(+k-1)
 if(k==='f')$(deployed(craft)||outbound(s)?'recallAll':'launch').click()
 if(k==='n')navOrder()
 if(k==='m'&&e.shiftKey)$('visitGettysburg').click()
 else if(k==='m')roundTrip('station')
 if(k==='j')selectEscort()
 const id=({x:'statusPane',' ':'pause',p:'watch',d:'director',r:'ships',t:'warp',h:'film','?':'guide'})[k]
 if(id){e.preventDefault();$(id).click()}
}
const canvas=$('world')
const inHangar=()=>view===0&&mode===4
const inCruiser=()=>view===0&&mode===11
canvas.ondblclick=()=>{if(inCruiser())gettysburg.reset();else if(inHangar())ship.room.resetCamera(storageView)}
canvas.oncontextmenu=e=>{if(inHangar()||inCruiser())e.preventDefault()}
function orbitFromBow(){
 if(mode!==5)return
 az=Math.atan2(245,-345);el=Math.atan2(125,Math.hypot(245,345));dist=441
}
let pressAt=null
// From the chair a console glows under the pointer; inside one, the pointer
// works the keys on its glass.
function pickConsole(e){
 if(view!==1||flyFrom)return null
 const r=canvas.getBoundingClientRect()
 return cockpit.pick(camera,(e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2)
}
function hoverKey(hit){
 const at=hit?.i===consoleView?hit:null,before=ui.hover&&keyAt(ui.hover.i,ui.hover.x,ui.hover.y)
 const key=at&&keyAt(at.i,at.x,at.y)
 ui.hover=at
 canvas.style.cursor=key?'pointer':''
 if(key!==before)ui.version++
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pressAt=[e.clientX,e.clientY]}
canvas.addEventListener('pointermove',e=>{
 if(e.buttons)return
 const hit=pickConsole(e)
 if(consoleView>=0)hoverKey(hit)
 else glowConsole(hit?hit.i:-1,e)
})
canvas.addEventListener('pointerleave',()=>{if(consoleView>=0)hoverKey(null);else glowConsole(-1)})
canvas.addEventListener('pointerup',e=>{
 const tap=pressAt&&Math.hypot(e.clientX-pressAt[0],e.clientY-pressAt[1])<5
 pressAt=null
 if(!tap)return
 const hit=pickConsole(e)
 if(consoleView>=0){if(hit?.i===consoleView)pressKey(hit)}
 else if(hit)openConsole(hit.i)
})
canvas.onpointermove=e=>{
 if(s.stick||!canvas.hasPointerCapture(e.pointerId)||view===0&&mode===7||consoleView>=0)return
 if(inCruiser())gettysburg.adjust(e.movementX,e.movementY,e.shiftKey||e.buttons===2)
 else if(inHangar())ship.room.adjustCamera(storageView,e.movementX,e.movementY,e.shiftKey||e.buttons===2)
 else if(onStationDeck()){stationPan-=e.movementX*.004;stationTilt=T.MathUtils.clamp(stationTilt-e.movementY*.004,-1.45,1.45)}
 else if(view===1&&consoleView<0){pan=T.MathUtils.clamp(pan-e.movementX*.004,-bridgeTurn(),bridgeTurn());tilt=T.MathUtils.clamp(tilt-e.movementY*.004,-.53,.39)}
 else if(mode===10){loungePan-=e.movementX*.003;loungeTilt=T.MathUtils.clamp(loungeTilt-e.movementY*.003,loungeSpot?-.7:-.42,.3)}
 else if(mode===13)battle.adjust(e.movementX,e.movementY)
 else if(mode===2){wingAz-=e.movementX*.006;wingEl=T.MathUtils.clamp(wingEl+e.movementY*.005,-1.34,1.34)}
 else if(mode===8||mode===9||mode===12){escortAz-=e.movementX*.006;escortEl=T.MathUtils.clamp(escortEl+e.movementY*.005,-1.34,1.34)}
 else{orbitFromBow();setMode(0);az-=e.movementX*.006;el=T.MathUtils.clamp(el+e.movementY*.005,-1.34,1.34)}
}
canvas.onwheel=e=>{
 if(s.stick||view===0&&mode===7||consoleView>=0)return
 if(inCruiser()){
  e.preventDefault()
  gettysburg.adjust(0,0,false,e.deltaY)
 }else if(inHangar()){
  e.preventDefault()
  ship.room.adjustCamera(storageView,0,0,false,e.deltaY)
 }else if(onStationDeck())stationFov=T.MathUtils.clamp(stationFov+e.deltaY*.05,24,90)
 else if(view===1)zoom=T.MathUtils.clamp(zoom+e.deltaY*.06,36,82)
 else if(mode===10)loungeFov=T.MathUtils.clamp(loungeFov+e.deltaY*.04,30,66)
 else if(mode===13)battle.zoom(e.deltaY)
 else if(mode===2)wingZoom=T.MathUtils.clamp(wingZoom*Math.exp(e.deltaY*.001),.46,3)
 else if(mode===8||mode===9||mode===12)escortZoom=T.MathUtils.clamp(escortZoom*Math.exp(e.deltaY*.001),.48,3)
 else{orbitFromBow();setMode(0);dist=T.MathUtils.clamp(dist*Math.exp(e.deltaY*.001),265,1600)}
}
function bounds(){return Math.max(3600,...[...systemOf(s).nav,...[...detectedTraffic(s),...detectedRaiders(s)].map(a=>[a.x,a.z])].map(([x,z])=>Math.max(Math.abs(x-s.x),Math.abs(z-s.z))*1.13))}
$('chart').onclick=e=>{
 const b=e.target.getBoundingClientRect()
 chartOrder((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
}
// A click on the north-up tactical chart, as fractions of its width and height.
function chartOrder(fx,fy){
 let r=bounds(),dx=(fx-.5)*2*r,dz=(fy-.5)*2*r
 let i=systemOf(s).nav.findIndex(([x,z])=>Math.hypot(s.x+dx-x,s.z+dz-z)<r*.09)
 if(i<0){if(issue('heading',wrap(Math.atan2(dx,-dz)/rad)))announce('Helm  /  Heading acknowledged')}
 else if(issue('navigate',i))announce('Helm  /  Approaching Nav '+(i+1))
}
function plot(big){
 let c=$(big?'chart':'radar').getContext('2d'),r=big?bounds():900
 if(!big)return localRadar(c,s,craft)
 c.save();let w=c.canvas.width;c.clearRect(0,0,w,w);c.translate(w/2,w/2);c.scale(w/2/r,w/2/r)
 let px=r*2/w
 function circle(x,y,size,color,fill=false){
 c.beginPath();c.arc(x,y,size,0,Math.PI*2);c.fillStyle=c.strokeStyle=color;fill?c.fill():c.stroke()
 }
 c.lineWidth=2*px
 if(!big){circle(0,0,r*.98,'#35526b');c.clip()}
 c.strokeStyle='#1b364c'
 let grid=big?1000*Math.ceil(r/12000):300
 c.beginPath()
 for(let t=-r-r%grid;t<r+grid;t+=grid){
 let a=Math.round(t/grid)*grid-s.x%grid,b=Math.round(t/grid)*grid-s.z%grid
 c.moveTo(a,-r);c.lineTo(a,r);c.moveTo(-r,b);c.lineTo(r,b)
 }
 c.stroke()
 c.setLineDash([6*px,6*px]);circle(0,0,detection(s),'#76e2bc');c.setLineDash([])
 circle(0,0,range(s),'#65ecff12',true);circle(0,0,range(s),'#55bacb')
 if(big)for(const route of s.routes??[]){
  const lead=craft[route.team*2],nav=waypoints(s,route)
  c.save();c.strokeStyle='#72f8d5';c.lineWidth=3*px;c.setLineDash([12*px,8*px])
  c.beginPath();c.moveTo(lead.x-s.x,lead.z-s.z)
  if(!route.reason)for(const [x,z] of nav.slice(route.leg))c.lineTo(x-s.x,z-s.z)
  c.lineTo(0,0);c.stroke()
  if(!route.reason){
   const [x,z]=nav[route.leg]
   circle(x-s.x,z-s.z,scanRadius,'#72f8d5')
  }
  c.restore()
  c.fillStyle='#72f8d5';c.font='bold '+22*px+'px Consolas'
  c.fillText(names[route.team],lead.x-s.x+15*px,lead.z-s.z+26*px)
 }
 c.rotate(s.order*rad);c.strokeStyle='#80deff';c.setLineDash([9*px,11*px]);c.beginPath();c.moveTo(0,0);c.lineTo(0,-r*1.5);c.stroke();c.setLineDash([]);c.rotate(-s.order*rad)
 const escort=outbound(s)
 const jumpNav=escort?.task==='supply'?(escort.jumpNav??2):null
 systemOf(s).nav.forEach(([x,z],i)=>{
 x-=s.x;z-=s.z
 if(!big&&Math.hypot(x,z)>r*.87){let f=r*.87/Math.hypot(x,z);x*=f;z*=f}
 c.save();c.translate(x,z);c.fillStyle=surveys(world,s)[i]===1?'#6affe1':'#ffb367';c.font='bold '+28*px+'px Consolas'
 if(big){
  const title='Nav '+(i+1)+' · '+Math.floor(100*surveys(world,s)[i])+'%'
  const offset=z<0?56:-34
  c.textAlign='center'
  const center=Math.max(-r-x+90*px,Math.min(r-x-90*px,0))
  c.fillText(title,center,offset*px)
  if(i===jumpNav||i===escort?.nav&&['strike','rescue'].includes(escort.task))c.fillText(i===jumpNav?'Jump point':'Target',center,(offset+(offset>0?32:-32))*px)
 }
 if(s.target===i)circle(0,0,27*px,'#ffb367')
 c.rotate(.785);c.fillRect(-10*px,-10*px,20*px,20*px);c.restore()
 })
 const labels=systemOf(s).nav.flatMap(([x,z],i)=>{
  const u=Math.max(90-r/px,Math.min(r/px-90,(x-s.x)/px)),v=(z-s.z)/px
  return (i===jumpNav||i===escort?.nav?[0,45,77]:[0,45]).map(d=>[u,v+(v<0?d:-d),180])
 })
 function label(name,x,z,color){
  c.font='bold 27px Consolas';c.textAlign='center'
  const width=c.measureText(name).width,limit=r/px-width/2-5
  const u=Math.max(-limit,Math.min(limit,x/px))
  const y=Array.from({length:36},(_,i)=>z/px+(i%2?32:-27)+(i%2?33:-33)*(i>>1)).find(v=>
   Math.abs(v)<r/px-18&&labels.every(([a,b,w])=>Math.abs(v-b)>30||Math.abs(u-a)>(width+w)/2+6))??z/px-27
  labels.push([u,y,width])
  c.save();c.scale(px,px)
  c.beginPath();c.moveTo(x/px,z/px);c.lineTo(u,y);c.strokeStyle=color+'88';c.lineWidth=1.5;c.stroke()
  c.fillStyle='#061320dc';c.fillRect(u-width/2-4,y-15,width+8,31)
  c.fillStyle=color;c.fillText(name,u,y+9);c.restore();c.textAlign='left'
 }
 if(big)for(const a of detectedTraffic(s)){
  const x=a.x-s.x,z=a.z-s.z,color=a.kind==='contact'?'#ffcd72':'#76e2bc'
  circle(x,z,9*px,color)
  label(a.armor!=null?a.name+' · '+a.shield+' / '+a.armor:a.name,x,z,color)
 }
 for(const a of detectedRaiders(s)){
  const x=a.x-s.x,z=a.z-s.z
  circle(x,z,(a.capital?8:4)*px,a.capital?'#ff8b23':'#ff6556',true)
  if(big)label(a.name.slice(9)+' · '+Math.ceil(a.shield)+' / '+a.armor,x,z,a.capital?'#ff8b23':'#ff6556')
 }
 // WC2 shows a distress beacon in yellow.
 const pod=castaway(s)
 if(pod&&time()%1.2<.8){
  const x=pod.x-s.x,z=pod.z-s.z
  circle(x,z,6*px,'#ffe14a',true)
  if(big)label('Distress beacon',x,z,'#ffe14a')
 }
 for(const escort of screenGroup(s)){
  const x=escort.x-s.x,z=escort.z-s.z
  circle(x,z,7*px,'#afb7c1',true)
  if(big)label(escort.name,x,z,'#bdcad6')
 }
 for(const a of craft)if(airborne(a)){
  circle(a.x-s.x,a.z-s.z,6*px,'#479aff',true)
  if(a.fault)circle(a.x-s.x,a.z-s.z,10*px,'#ffec22')
 }
 c.rotate(s.h*rad);c.scale(px,px);c.fillStyle='#fff';c.beginPath();c.moveTo(0,-24);c.lineTo(14,18);c.lineTo(0,11);c.lineTo(-14,18);c.fill();c.restore()
}
const deg=n=>String(Math.round(n)%360).padStart(3,'0')+'°'
function refresh(){
 if($('seats').matches(':popover-open'))updateSeats()
 for(const id of ['heading','speed','wingOrder'])$(id).disabled=!!s.jump
 plot(false)
 document.querySelector('time').textContent=new Date(time()*1000).toISOString().slice(11,19)
 $('heading').value=s.order;$('speed').value=s.speed
 $('hdg').textContent=deg(s.h);$('course').textContent='› '+deg(s.order)
 $('vel').textContent=kps(Math.hypot(s.vx,s.vz));$('spd').textContent='SET '+kps(s.speed)
 $('turn').textContent=s.target!=null?'AUTO / Nav '+(s.target+1):s.speed>driveLimit(s)?'DRIVE LIMIT':Math.abs(s.rate).toFixed(1)+'°/S'
 const r=s.reactor
 reserve.firstChild.value=r.priority
 reserve.lastChild.textContent='S '+Math.floor(r.shields)+' W '+Math.floor(r.weapons)+' J '+Math.floor(r.jump)
 $('temp').style.color=overheated(s)||r.debris?'var(--amber)':''
 $('temp').textContent=(r.debris?'DEBRIS ×'+r.debris+' ':s.command.autoPower?'AUTO ':'')+Math.round(s.heat)+'°C'+(overheated(s)?' LIMIT':'')
 $('range').textContent=range(s)+'m'
 s.power.forEach((v,i)=>[...$('m'+i).children].forEach((el,j)=>el.classList.toggle('lit',j<v)))
 const out=craft.filter(airborne).length,away=craft.filter(a=>a.away).length
 $('count').textContent=away?out+' LOCAL · '+away+' AWAY':out+' / '+craft.length+' OUT'
 const contacts=detectedRaiders(s)
 $('ops').textContent=deployed(craft)?craft.every(a=>a.mission!=='patrol'||a.mode==='patrol')?'Patrol active':'Launch in progress':out?'Recovering':away?'Systems [4] · '+away+' awaiting recovery':'All craft ready'
 craft.forEach((a,i)=>$('ships').children[i].style.color=shade(a))
 flightStatus()
 if(contacts.length&&!outbound(s)?.fighting)$('count').textContent='RED ALERT · '+contacts.length+' hostile · '+((s.raid?.kills??0)+(s.skirmish?.kills??0))+' kills'
 let n=surveys(world,s).filter(a=>a===1).length,i=systemOf(s).nav.map(([x,z],i)=>({i,d:surveys(world,s)[i]===1?Infinity:Math.hypot(s.x-x,s.z-z)})).sort((a,b)=>a.d-b.d)[0]
 $('mission').textContent=s.jump?'Jump to '+systems[s.jump.to].name+(s.jump.phase==='recall'?' · Recovering '+out+' · Systems [4] to cancel':s.jump.phase==='charge'?' · Charging '+Math.floor(s.reactor.jump)+'% · Systems [4] to cancel':' · Resume to jump'):n===3?'All nav points visited  /  Patrol complete':n+' / 3 visited    ·    Nav '+(i.i+1)+'   '+(i.d/1000).toFixed(2)+' km    ·    '+(i.d<=range(s)?'Scanning '+Math.floor(100*surveys(world,s)[i.i])+'%':'Approach from the tactical board [3]')
 const route=outbound(s)??s.routes?.[0]
 if(!s.jump&&route)$('mission').textContent=routeLabel(route)+'  /  '+route.pilots.join(' + ')+(route.station?' · '+route.title:'  ·  '+route.leg+' / 3 surveyed')
 $('missionMode').textContent=fleetActive(s)?'14th Fleet':'Patrol route'
 if(!s.jump&&(fleetActive(s)||route?.assignment))$('mission').textContent=route?.assignment?routeLabel(route)+'  /  '+route.title+' · '+route.pilots.join(' + '):directive(s)
 const visit=s.routes?.find(r=>r.station)
 if(!s.jump&&visit&&(visit!==route||fleetActive(s)))$('mission').textContent+='  /  '+visit.title+' · '+routeLabel(visit)
 const goal=hidden&&!s.jump?objective(s,craft):''
 $('objective').hidden=!goal;$('objective').textContent=goal
 if(performance.now()>logEnd)$('log').textContent=saveEnabled?'':'Patrol unavailable  /  Reset to enable saving'
}
let runwayLens=null,pilotSeat=null
function positionModels(){
 const p=ship.g.position.set(s.x,0,s.z)
 ship.g.rotation.y=-s.h*rad
 light.target.position.copy(p);light.position.copy(p).add(new V(-495,292,-236))
 if(wing.some((m,i)=>m.userData.type!==craft[i].type))assignDeck()
 wing.forEach((m,i)=>{
  const a=craft[i]
  m.visible=!!a.frame&&!a.away
  const lit=a.mode==='patrol'||a.mode==='return'||(a.mode==='launch'&&a.u>railAlignment)
  for(const c of m.children)if(c.isSprite)c.visible=lit
  m.position.set(a.x,a.y,a.z)
  m.rotation.set(a.pitch*rad,-a.h*rad,(a.bank??0)*rad,'YXZ')
 })
 return p
}
// The runway eye stands forward of the outer desks (Iqbal and Shaw sit
// behind it), so it may turn further than the captain's chair.
const bridgeTurn=(raised=runwayView)=>raised?1.8:1
function bridgeCamera(lens,at,raised){
 pan=T.MathUtils.clamp(pan,-bridgeTurn(raised),bridgeTurn(raised))
 lens.position.copy(raised?at(0,26.24,28.52):at(...bay.eye))
 lens.rotation.set(tilt-(raised?.205:.085),pan-s.h*rad,0,'YXZ')
}
// Draw through the normal render target so the GPU sees the same lighting,
// shadow and material variants before the player switches cameras.
async function prepareViews(){
 const paint=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 const lens=camera.clone(),at=(x,y,z)=>new V().copy(local(s,x,y,z))
 $('detail').textContent='Preparing flight deck…'
 await paint()
 positionModels()
 ship.crew?.(craft,time(),s.ops)
 ship.room?.update(craft,time(),s.ops.incident,s.ops.storage,s.ops.move,s)
 syncEscorts(screenGroup(s,true),new V(),true,time())
 const visiting=s.routes?.find(r=>r.visit&&!r.cruiser)
 syncTraffic(traffic(s),time(),visiting?.visit,visiting&&pair(craft,visiting.team))
 // Let queued input and the final core loading frame finish before locking choices.
 const options=$('preloads')
 options.readyAt=Math.max(options.readyAt||0,performance.now()+650)
 await paint()
 do{await paint()}while(performance.now()<options.readyAt||options.matches(':has(:active)'))
 options.disabled=true
 const selected=name=>options.elements.namedItem(name).checked
 const room=selected('bridge'),fleet=selected('kilrathi')
 if(room||fleet){
  $('detail').textContent=room&&fleet?'Preparing bridge and Kilrathi…':room?'Preparing bridge…':'Preparing Kilrathi…'
  await paint()
  await paint()
  if(fleet){
   kilrathiFleet=warbandModels(scene,ship)
   kilrathiFleet.warm(true)
  }
  if(room){
   bridge().g.visible=true
   cockpit.update(s,craft,time(),wing)
  }
  lens.near=.045;lens.fov=zoom
  for(const raised of room?[true,false]:[true]){
   bridgeCamera(lens,at,raised)
   lens.updateProjectionMatrix()
   draw(scene,lens,null,true)
   if(raised)kilrathiFleet?.warm(false)
   await paint()
  }
  if(room)cockpit.g.visible=false
 }
 if(selected('cockpits')){
  $('detail').textContent='Preparing cockpits…'
  await paint()
  const seen=new Set()
  for(const [i,a] of craft.entries()){
   if(!a.frame||a.away||seen.has(a.type))continue
   seen.add(a.type)
   pilot.frame(lens,s,craft,wing,i,time())
   draw(scene,lens,pilot.interior,true)
   wing[i].visible=true
   pilot.hide()
   await paint()
  }
  pilot.reset()
 }
 $('detail').textContent='Starting simulation…'
 last=await paint()
 frame(last)
}
// Blasts shake the lens, and a fight close to Concordia puts the bridge on red.
let alert=0,struck=99,conduits=null
const mood=battleMood()
function shaken(onBridge,pilot){
 const t=time(),power=kilrathiFleet?.shake(camera.position,pilot)??0
 const wave=(a,b)=>Math.sin(t*a)*.6+Math.sin(t*b+1.7)*.4
 if(power>.004){
  camera.rotateX(power*.021*wave(61,97))
  camera.rotateY(power*.016*wave(53,83))
  camera.rotateZ(power*.014*wave(47,71))
 }
 const danger=detectedRaiders(s).some(a=>Math.hypot(a.x-s.x,a.z-s.z)<1900)
 alert+=((danger?1:0)-alert)*.03
 const hit=kilrathiFleet?.struck??99
 if(onBridge){
  // Conduits let go among the breakers above the crew.
  conduits??=spray(cockpit.g,110,.3)
  if(hit<.3&&struck>=.3)for(const [x,wait] of s.reactor.shields<40?[[1.5,0],[-1.2,.25]]:[[1.5,0]])
   conduits.burst(t+wait,new V(x,1.33,-3.6),[-Math.sign(x)*2,-3,2],[9,9,7],55,[7,8,10],.5)
  conduits.update(t)
 }
 struck=hit
 scene.userData.alert=onBridge&&alert>.01?alert*(.62+.38*Math.sin(t*3.1)):0
 scene.userData.falter=onBridge&&hit<1.6?.62*Math.exp(-hit*2.2)*(Math.sin(t*71)+Math.sin(t*43)>.1?1:.25):0
}
let last=performance.now(),next=0,locationName='',captionUntil=0
// One bad picture must not freeze the game: report it and carry on.
const faults=new Set()
function frame(now){
 try{picture(now)}catch(error){
  if(!$('startup').hidden)throw error
  if(!faults.has(error.message)){faults.add(error.message);console.error(error)}
 }
 requestAnimationFrame(frame)
}
function picture(now){
 let dt=Math.min(.2,(now-last)/1000);last=now
 const jumping=s.jump?.phase==='jump'
 controls.update();if(s.stick&&warp!==1){warp=1;$('warp').textContent='1×'}
 advance(world,Math.max(0,dt),paused?0:jumping?1:warp,onEvent,
  (carrier,e)=>{
   if(carrier!==s)return
   kilrathiFleet?.effect(s,e,craft)
   if(soundOn&&audio?.state==='running')battleSounds?.effect(e)
  })
 orders.update();listen();updateBeat(now)
 const transit=!paused&&s.jump?.phase==='jump'
 if(transit&&!document.body.classList.contains('transit')){
  jumpSound()
  interiors.dialog.close()
  $('help').style.display='none'
  setView(0);setMode(0)
  document.body.classList.add('transit')
 }else if(jumping&&!s.jump){
  document.body.classList.remove('transit')
  announce('Jump complete  /  '+systemOf(s).name+' system')
  if(fleetActive(s))setMode(6)
  save()
 }
 ship.g.visible=true
 const p=positionModels()
 ship.engines.forEach((g,i)=>g.scale.z=.25+Math.hypot(s.vx,s.vz)/25+.05*Math.sin(time()*21+i))
 ship.drive?.(s,time())
 ship.blink.forEach(g=>g.visible=time()%1.6<.19)

 if(engine)engine.frequency.value=105+Math.hypot(s.vx,s.vz)
 const at=(x,y,z)=>new V().copy(local(s,x,y,z))
 camera.fov=view===1?zoom:44
 const directing=view===0&&mode===6
 ship.crew?.(craft,time(),s.ops)
 ship.exhaust?.(s,time())
 const cut=directing?direct(s,craft,wing,time,camera,at):null
 $('signal').classList.toggle('bridgeCut',!!cut?.bridge)
 const onBridge=view===1||!!cut?.bridge
 camera.near=onBridge?.045:.28
 if(onBridge)bridge().update(s,craft,time(),wing)
 if(cockpit)cockpit.g.visible=onBridge
 if(cut?.follow!=null)followIndex=cut.follow
 const inside=view===0&&mode===4
 ship.room?.update(craft,time(),s.ops.incident,s.ops.storage,s.ops.move,s)
 if(camera.view?.enabled)camera.clearViewOffset()
 const flyingView=view===0&&mode===7,piloting=!!s.stick&&view===0&&(mode===7||mode===13)
 $('ui').classList.toggle('flying',flyingView||piloting);$('ui').classList.toggle('piloting',piloting)
 const formation=screenGroup(s,true),contacts=formation.filter(a=>!a.gone)
 const present=contacts.some(a=>a.code==='GB')
 $('cruiser').hidden=$('gettysburg').hidden=!present
 $('destroyer').hidden=!contacts.some(a=>a.kind==='destroyer')
 if(inCruiser()&&!present){selectHangar(false);announce('Gettysburg departed  /  Returning to Concordia')}
 syncEscorts(formation,ship.g.position.clone().sub(at(0,0,0)),ship.g.visible,time())
 const transfer=s.routes?.find(r=>r.cruiser&&r.visit)
 gettysburg.update(inCruiser()?camera:null,time(),transfer?.visit,transfer&&pair(craft,transfer.team))
 escortIndex=Math.max(0,contacts.findIndex(a=>a.code===escortCode))
 if(escortCode!==contacts[escortIndex]?.code){
  escortCode=contacts[escortIndex]?.code
  if(view===0&&mode===8){
   if(contacts.length)updateCameras()
   else setMode(0)
  }
 }
 const visitors=traffic(s)
 if(visitors[trafficIndex].gone){
  // Behind enemy lines there may be nobody to look at.
  const next=visitors.findIndex(a=>!a.gone)
  trafficIndex=Math.max(0,next)
  if(view===0&&mode===9){if(next<0)setMode(0);else updateCameras()}
 }
 const visiting=s.routes?.find(r=>r.visit&&!r.cruiser)
 syncTraffic(visitors,time(),visiting?.visit,visiting&&pair(craft,visiting.team))
 const enemies=warband(s),visibleEnemies=enemies.filter(a=>!a.gone)
 if(view===0&&mode===12&&!visibleEnemies[raiderIndex]){
  setMode(0);announce('Kilrathi contact lost')
 }
 const raider=view===0&&mode===12?visibleEnemies[raiderIndex]:null
 const filming=view===0&&mode===13?battle.frame(camera,s,craft,time()):null
 if(view===0&&mode===13&&!filming){setMode(6);announce('The fight is over')}
 const subject=filming??cut?.escort??raider?.name??(inCruiser()?'Flight Deck, TCS Gettysburg':view===0&&mode===8?contacts[escortIndex].name:view===0&&mode===9?visitors[trafficIndex].name:null)
 const lounging=view===0&&mode===10
 const place=subject??(lounging?'Forward Observation Deck':directing?cut?.bridge?'Bridge':s.ops.move?'Repair Deck':cut?.deck||craft.some(f=>f.mode==='launch'||f.mode==='land'||f.deck.prep)?'Flight Deck':systemOf(s).name:'')
 if(place!==locationName){
  locationName=place;captionUntil=now+2600
  $('location').textContent=place+(subject?'':', TCS Concordia')+'   ·   Stardate '+stardate(s)
 }
 $('location').hidden=!place||now>captionUntil||!hidden
 const seated=directing&&cut.pilot!=null
 if(!flyingView&&!seated)pilot.hide()
 if(seated){
  // A director cut into a cockpit starts looking ahead.
  if(pilotSeat!==cut.pilot)pilot.reset()
  pilot.frame(camera,s,craft,wing,cut.pilot,time())
 }else if(flyingView){
  if(!craft[followIndex].frame||craft[followIndex].away)followIndex=craft.findIndex(airborne)
  if(followIndex<0)followIndex=craft.findIndex(a=>a.frame&&!a.away)
  pilot.frame(camera,s,craft,wing,followIndex,time())
 }else if(inCruiser()||directing&&cut.follow==null){
  // The cruiser camera or director has already composed this shot.
 }else if(filming||view===0&&mode===6&&!cut){
  // The battle camera has already composed this shot.
 }else if(inside){
  ship.room.frame(time(),camera,at,craft,storageView)
 }else if(consoleView>=0){
  // Square to the console's glass, which fills the view below the header.
  ship.g.updateMatrixWorld()
  const pose=cockpit.frame(camera,consoleView,64/innerHeight,consoleView===6?56/innerHeight:0)
  camera.position.copy(pose.position);camera.quaternion.copy(pose.quaternion)
  camera.fov=pose.fov;camera.near=pose.near
 }else if(view===1){
 bridgeCamera(camera,at,runwayView)
 }else if(lounging){
  lounge??=observationDeck([0,12,6])
  lounge.look(camera,ship.g,loungePan,Math.max(loungeTilt,loungeSpot?-.7:-.42),loungeSpot)
  camera.fov=loungeFov
  camera.near=.04
 }else if(onStationDeck()){
  const [,x,y,z,azimuth,elevation]=deckViews[stationView],a=visitors[0],yaw=stationYaw(time())-a.h*rad
  camera.position.set(x,stationDeck.floor+y,z).applyAxisAngle(camera.up,yaw).add(a)
  camera.rotation.set(elevation+stationTilt,yaw+azimuth+stationPan,0,'YXZ')
  camera.fov=stationFov
  camera.near=1
 }else if(mode===8||mode===9){
  const a=mode===9?visitors[trafficIndex]:contacts[escortIndex],angle=escortAz-a.h*rad
  const d=(mode===9?cameraDistances[trafficIndex]:a.kind==='cruiser'?290:205)*escortZoom*Math.max(1,1.56/camera.aspect)
  camera.position.set(a.x+d*Math.sin(angle)*Math.cos(escortEl),a.y+d*Math.sin(escortEl),a.z+d*Math.cos(angle)*Math.cos(escortEl))
  camera.lookAt(a.x,a.y-(hidden?0:d*.04),a.z)
 }else if(raider){
  const angle=escortAz-raider.h*rad
  const d=raiderSpan(raider)*1.7*escortZoom*Math.max(1,1.56/camera.aspect)
  camera.position.set(raider.x+d*Math.sin(angle)*Math.cos(escortEl),raider.y+d*Math.sin(escortEl),raider.z+d*Math.cos(angle)*Math.cos(escortEl))
  camera.lookAt(raider.x,raider.y-(hidden?0:d*.04),raider.z)
 }else if(mode===5){
  const d=bay.scale*Math.max(1,1.56/camera.aspect)
  camera.position.copy(at(245*d,125*d,-345*d))
  camera.lookAt(at(0,hidden?6:-14,-46))
 }else if(mode===3){
 const a=now*.000076,d=(420+105*Math.sin(a*1.7))*Math.max(1,1.56/camera.aspect)*bay.scale
 camera.position.copy(at(d*Math.sin(a),d*(.14+.27*Math.cos(a*1.4)),d*Math.cos(a)))
 camera.lookAt(at(0,hidden?0:-d*.045,-15+40*Math.sin(a*2)))
 }else if(mode===1){
 runwayLens=deckLens(craft,runwayLens)
 camera.position.copy(at(...runwayLens.eye));camera.lookAt(at(...runwayLens.target))
 camera.fov=Math.min(80,runwayLens.fov*Math.max(1,1.52/camera.aspect))
 }else if((mode===2||directing)&&craft.some(airborne)){
 if(!airborne(craft[followIndex]))followIndex=craft.findIndex(airborne)
 let m=wing[followIndex]
 const length=bay.craftScale*(m.userData.length||17)
 const distance=length*(directing?2.32:wingZoom*1.88)*Math.max(1,1.45/camera.aspect)
 const offset=new V().setFromSphericalCoords(distance,Math.PI/2-(directing?.31:wingEl),directing?.77:wingAz).applyQuaternion(m.quaternion)
 const a=craft[followIndex]
 // Ease into a trailing shot before the aperture. Keep the lens inside
 // the corridor until both camera and fighter have cleared the hull.
 if(a.mode==='launch'||a.mode==='land'){
  const relative=m.position.clone().sub(p).applyAxisAngle(camera.up,s.h*rad)
  const side=railSide(a.stand)
  const {x,y,z}=relative
  const weight=T.MathUtils.smoothstep(z,-98,-4)
  const slide=T.MathUtils.smoothstep(z,49,63)
  camera.fov+=slide*10
  const eye=at(x-side*(1+slide*7),Math.min(y+2.6,12.7),Math.min(80.7,z+10))
  offset.lerp(eye.sub(m.position),weight)
 }
 camera.position.copy(m.position).add(offset)
 camera.lookAt(m.position.clone().addScaledVector(camera.up,hidden?0:-distance*.052))
 }else{
 let d=dist*Math.max(1,1.56/camera.aspect)*bay.scale
 camera.position.copy(at(d*Math.sin(az)*Math.cos(el),d*Math.sin(el),d*Math.cos(az)))
 camera.lookAt(at(0,hidden?0:-d*.044,-14))
 }
 if(flyFrom&&view===1){
  const f=Math.min(1,(now-flyFrom.at)/700),e=f*f*(3-2*f)
  const turn=ship.g.getWorldQuaternion(new T.Quaternion())
  camera.position.lerpVectors(ship.g.localToWorld(flyFrom.position.clone()),camera.position,e)
  camera.quaternion.slerpQuaternions(turn.multiply(flyFrom.quaternion),camera.quaternion.clone(),e)
  camera.fov=flyFrom.fov+(camera.fov-flyFrom.fov)*e
  camera.near=flyFrom.near+(camera.near-flyFrom.near)*e
  if(f>=1)flyFrom=null
 }else if(view!==1)flyFrom=null
 if(onBridge)cockpit.frameCrew(camera)
 pilotSeat=seated?cut.pilot:null
 jumpShot(camera,at,s,ship.g,wing,craft,transit,contacts)
 shaken(onBridge,flyingView?followIndex:seated?cut.pilot:null)
 const focused=flyingView?followIndex:filming&&battle.subject?.startsWith('f')?+battle.subject.slice(1):cut?.focus??cut?.follow??(view===0&&mode===2&&airborne(craft[followIndex])?followIndex:-1)
 const where=onBridge||lounging?'bridge':flyingView||seated?'cockpit':inside||inCruiser()||onStationDeck()||cut?.deck?'hangar':'open'
 scene.userData.indoors=where==='bridge'||where==='hangar'
 if(audio?.state==='running'){
  updateEngines?.(s,camera,focused,paused,onBridge)
  camera.updateMatrixWorld()
  // The score follows the fight, sinks below the radio and waits out a pause.
  score?.update(musicOn&&!paused&&warp<=3?mood(s,time()):null,paused?0:(voices?.busy()?.2:.42)*(where==='open'?1:where==='cockpit'?.85:.6))
  battleSounds?.listen(camera,where,paused?[]:visibleEnemies,s.ptc?.phase==='charge')
 }
 if(enemies.length||s.raid?.effects?.length||s.skirmish?.effects?.length||s.range)kilrathiFleet??=warbandModels(scene,ship)
 kilrathiFleet?.sync(enemies,(world.tick+world.fraction)/60,camera,s,craft,wing)
 if(castaway(s)||syncRescue)(syncRescue??=rescueView(scene))(s,wing,camera,time())
 camera.updateProjectionMatrix();stars.position.copy(camera.position)
 rocks.updateDetail(camera)
 if(now>next){
  interiors.draw()
  refresh();next=now+100
 }
 if(piloting)sight.draw(camera,s,craft,controls.pointer,mode===7);else sight.hide()
 // The hangar's crowd casts shadows only when somebody could see them.
 const shut=where==='bridge'||where!=='hangar'&&camera.position.distanceTo(ship.g.position)>340
 for(const room of rooms)hush(room,shut)
 for(const {root,models} of deckSets.values())root.visible=models===wing&&!shut
 wing.forEach((m,i)=>hush(m,shut&&craft[i].mode==='bay'))
 if(pace&&$('startup').hidden){
  const t=performance.now(),{size,clouds}=pace.tick(t-lastPicture,t)
  lastPicture=t;scene.userData.clouds=clouds
  if(size!==sharpness){sharpness=size;resize()}
 }
 draw(scene,camera,lounging?{scene:lounge.scene,lens:camera}:pilot.interior)
 if(!$('startup').hidden&&!context.isContextLost()){
  $('startup').hidden=true
  $('simulation').inert=false
 }
}
refresh();prepareViews().catch(e=>{console.error(e);window.startupError(e.message)})
}
initialize().catch(e=>{console.error(e);window.startupError(e.message)})
