import {waypoints,traffic} from './traffic.js'

// Height of the flight above the ship it is meeting: low enough to share the
// frame, high enough to clear masts and docking arms.
const above=[0,45,45,40]
function cruise(s,r){
 if(!r.task||r.phase==='launch')return 230+r.team*32
 const index=r.task==='identify'?3:1
 const ship=traffic(s)[index]
 return ship.y+above[index]
}

// fly() integrates velocities relative to Concordia. Cancel the ship's
// translation for fixed nav points, leaving the helm free to manoeuvre.
export function navVelocity(s,a,mate,r){
 // Cruise well above the nav point (the old beacon mast topped out at 198 m).
 const altitude=cruise(s,r)
 if(r.phase==='launch')return [100*Math.sin(s.h*Math.PI/180),altitude-a.y,-100*Math.cos(s.h*Math.PI/180)]
 if(r.task==='supply'&&r.leg>0){
  // Close escort: lead on the freighter's outboard flank, wingman on the
  // tender's, both a little ahead and above, matching the convoy's velocity.
  const [, freighter,tender]=traffic(s),ship=a.i%2?tender:freighter
  const speed=Math.hypot(ship.vx,ship.vz),h=ship.h*Math.PI/180
  const fx=Math.sin(h),fz=-Math.cos(h),side=a.i%2?1:-1
  const ahead=Math.min(55,30+speed)
  const x=ship.x+fx*ahead-fz*side*85,z=ship.z+fz*ahead+fx*side*85
  const gain=speed>8?.55:.35
  return [ship.vx-s.vx+(x-a.x)*gain,ship.y+above[1]+(a.i%2?10:0)-a.y,ship.vz-s.vz+(z-a.z)*gain]
 }
 if(a.i%2){
  // Follow the leader's ground track, staggered to starboard and above.
  const speed=Math.max(1,Math.hypot(mate.vx,mate.vz)),x=mate.vx/speed,z=mate.vz/speed
  return [mate.vx-s.vx+(mate.x-a.x-43*x-38*z)*.95,
   altitude+18-a.y,mate.vz-s.vz+(mate.z-a.z-43*z+38*x)*.95]
 }
 const [x,z]=waypoints(s,r)[r.leg],dx=x-a.x,dz=z-a.z
 const d=Math.hypot(dx,dz),k=Math.min(a.patrolSpeed,Math.max(58,d*.32))/Math.max(1,d)
 return [dx*k-s.vx,altitude-a.y,dz*k-s.vz]
}
