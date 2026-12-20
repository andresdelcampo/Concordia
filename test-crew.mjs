import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {builds,deckPose,departing,ridingPose,shooterStation,shooterPose} from './crew-motion.js'
import {boardingPose,boardingStart,steps,treadX} from './boarding-motion.js'
import {railStop,railRelease,launchPower,ignition,armDown,pointStart,pointEnd} from './deck.js'

const axis=new Vector3(0,1,0)
for(const side of [-1,1]){
 const station=shooterStation(side,68)
 const pose=t=>shooterPose(station,t,10+t,1)
 const raised=pose(railStop-railRelease),hold=pose(armDown),point=pose(pointEnd)
 assert.equal(pointStart-ignition,.52)
 assert.ok(raised.launch.arm.y>.15)
 assert.ok(hold.launch.arm.y<-.15)
 assert.ok(armDown<ignition&&ignition<pointStart&&pointEnd<0)
 assert.equal(launchPower(railRelease+armDown),0)
 assert.ok(launchPower(railRelease+pointStart)>.6)
 assert.deepEqual(pose(pointStart).launch.arm,hold.launch.arm)
 assert.ok(hold.launch.go===0&&point.launch.go===1)
 assert.ok(hold.hip.y<raised.hip.y-.06)
 assert.ok(-side*point.launch.arm.x>.19&&Math.abs(point.launch.arm.y)<.001)
 for(let i=0;i<(railRelease-railStop)*60;i++)assert.ok(pose(-i/60).launch.arm.length()<=.201)
 for(const d of [-1,1])assert.deepEqual(hold.foot(d).point,point.foot(d).point)
 assert.equal(pose(1.2).launch.weight,0)
}
const path=t=>({x:1.1*(1-t),z:0,yaw:1.57+.96*t*t})
for(const [id,width] of builds.entries()){
 let last
 for(let i=0;i<=420;i++){
  const pose=deckPose(path,i/420,8,i/60,id)
  let contacts=0
  for(const d of [-1,1]){
   const {point,lift}=pose.foot(d)
   const hip=new Vector3(.028*d*width,0,0).applyAxisAngle(axis,pose.yaw).add(pose.hip)
   assert(hip.distanceTo(point.clone().addScaledVector(axis,.029))<=.226*pose.leg)
   if(lift<1e-8){
    contacts++
    assert(Math.abs(point.y)<1e-8)
    if(last?.foot(d).lift<1e-8)assert(point.distanceTo(last.foot(d).point)<1e-8)
   }
  }
  assert(contacts>0)
  last=pose
 }
 for(const d of [-1,1]){
  const handle=new Vector3(-3,.397,-1)
  const a=ridingPose(handle,0,id,1).foot(d).point
  handle.add(new Vector3(3,0,1))
  const b=ridingPose(handle,2,id,0).foot(d).point
  assert(b.sub(a).distanceTo(new Vector3(3,0,1))<1e-8)
 }
}
for(const height of [.414,.7,.86,.895]){
 for(let k=1;k<=steps;k++){
  // The left boot leads so that the right one crosses the rim first.
  const d=k%2?-1:1
  for(let i=0;i<15;i++){
   const pose=boardingPose(boardingStart+(k+i/15)*.245,height,3,7)
   const {point}=pose.foot(d)
   assert(Math.abs(point.y-height*k/steps-.0045)<1e-8)
   assert(Math.abs(point.x-3+.48-treadX(k)+.034)<1e-8)
  }
 }
}
console.log('Crew stance, leg reach, moving platform and ladder contacts passed')

// Crew leaving a station turn beside the fighter, then walk out facing forward.
for(const route of [t=>({x:1.1*(1-t),z:0,yaw:1.57+.96*t*t}),t=>({x:-3.1+t*2.9,z:.4,yaw:-1.48+1.08*t**4}),
 t=>({x:3.1-t*2.8,z:0,yaw:1.47-1.25*t**4})]){
 const out=departing(route)
 assert.equal(out(1).yaw,route(1).yaw)
 for(const p of [0,.3,.6,.79]){
  const a=route(p),b=route(p-.01)
  const forward=new Vector3(0,0,-1).applyAxisAngle(axis,out(p).yaw)
  assert.ok(forward.dot(new Vector3(b.x-a.x,0,b.z-a.z).normalize())>.99)
 }
 for(let i=0;i<100;i++)assert.ok(Math.abs(out((i+1)/100).yaw-out(i/100).yaw)<.25)
}
