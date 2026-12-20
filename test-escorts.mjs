import assert from 'node:assert/strict'
import {fresh,advance,command,restore,complement,radarScale,range} from './sim.js'
import {screenGroup,localTraffic} from './campaign.js'
import * as T from 'three'
import {jumpAt} from './traffic.js'
import {flashTicks} from './systems.js'
import {jumpEffect} from './jump-view.js'

const world=fresh(),s=world.ships[0],craft=complement(world,s.id)
const contacts=()=>localTraffic(s,craft)
assert.deepEqual(contacts().map(a=>a.code),['GB','WT','AG'])
for(const a of contacts())assert.ok(Math.hypot(a.x,a.z)<radarScale(s))
assert.ok(range(s)<radarScale(s))
assert.equal(localTraffic(s,[{mode:'away'},{mode:'patrol'}]).length,4)
assert.ok(command(world,s.id,{type:'heading',value:133}))
advance(world,12)
const ideal=()=>screenGroup({...s,escorts:undefined})
const errors=()=>ideal().map((t,i)=>Math.hypot(t.x-s.escorts[i].x,t.z-s.escorts[i].z))
assert.ok(errors().some(n=>n>1))
const replay=restore(JSON.stringify(world))
advance(world,150);advance(replay,150)
assert.deepEqual(s.escorts,replay.ships[0].escorts)
assert.ok(errors().every(n=>n<2))
assert.ok(command(world,s.id,{type:'jump',mode:'now',value:1}))
advance(world,2)
assert.equal(s.system,1)
assert.ok(errors().every(n=>n<2))
assert.ok(command(world,s.id,{type:'power',system:2,value:1}))
assert.equal(range(s),960)
advance(world,3)
assert.equal(command(world,s.id,{type:'model',value:0}),false)
assert.equal(contacts().length,3)
advance(world,1)
s.escorts[0].x=null
assert.throws(()=>restore(JSON.stringify(world)),/Invalid escorts/)
console.log('Escort formation, local contacts, save replay and jump passed')

// Every capital ship has its own effect, driven by the carrier's jump phase.
{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),ship=new T.Group()
 const show=jumpEffect(scene),contacts=screenGroup({...s,model:1,escorts:undefined})
 const at=(x,y,z)=>new T.Vector3(x,y,z)
 const carrier={h:0,jump:{ticks:60}}
 show(camera,at,carrier,ship,[],[],true,contacts)
 const gates=scene.children.filter(a=>a.isGroup)
 assert.equal(gates.filter(a=>a.visible).length,4)
 assert.deepEqual(gates.slice(1).map(a=>a.scale.x),[.48,.34,.34])
 for(const [i,gate] of gates.slice(1).entries())assert.equal(gate.position.x,contacts[i].x)
 show(camera,at,carrier,ship,[],[],false,contacts)
 assert(gates.every(a=>!a.visible))
 console.log('Synchronized fleet jump effects and cleanup passed')
}

// Compare each visible half of an independent jump with Concordia's actual
// animation. Its local gate must stay put during the other half as well.
{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),show=jumpEffect(scene)
 const carrier=new T.Group(),at=(x,y,z)=>new T.Vector3(x,y,z)
 const gate=scene.children.find(a=>a.isGroup)
 for(let ticks=0;ticks<=2*flashTicks;ticks++){
  carrier.position.set(0,0,0)
  show(camera,at,{h:0,jump:{ticks}},carrier,[],[],true)
  for(const length of [150,240,270,435])for(const arriving of [false,true]){
   const ship={x:0,y:0,z:0,h:0},scale=length/435
   jumpAt(ship,ticks/flashTicks-1,length,arriving)
   assert.equal(ship.jump.gate.z,(arriving?585:-585)*scale)
   if(arriving!==(ticks>=flashTicks)){assert.ok(ship.gone);continue}
   assert.equal(ship.jump.gate.z,gate.position.z*scale)
   assert.equal(!ship.gone,carrier.visible)
   if(!ship.gone)assert.equal(ship.z,carrier.position.z*scale)
  }
 }
 console.log('Independent jump gates, visibility and surge match carrier timing')
}
