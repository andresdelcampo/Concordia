import {screenGroup} from './campaign.js'
import {traffic,stationReach} from './traffic.js'
import {starbase} from './war.js'
import shapes from './hull-shapes.js'

// Half width, height and length of each big hull, measured on the meshes at
// their size in the game. A superellipsoid through them stands in for the
// hull: close to its box, but smooth, so ships slide around the corners.
const extents={
 carrier:[77,40,218],cruiser:[79,34,120],destroyer:[82,26,76],
 freighter:[48,24,61],tender:[43,22,55],courier:[25,13,32],contact:[25,13,32],
 auxiliary:[41,21,52],'relief cruiser':[113,57,120],
 // The docking arms turn, so the station keeps their whole sweep clear.
 station:[stationReach,176,stationReach],
 dorkathi:[19,12,25],kamekh:[37,16,35],ralatha:[68,40,101],fralthra:[89,86,156],ktithrak:[331,233,320]
}
const rad=Math.PI/180
const reach=o=>Math.hypot(...o.size)

// Every big hull in this system, for one tick. Hostile capital ships are
// live references, because they move between the calls that use this list.
export function hulls(s){
 const list=[s,...screenGroup(s),...traffic(s)].filter(a=>!a.gone&&!a.jump)
 for(const g of [s.skirmish,s.raid])if(g?.system===s.system)
  for(const a of g.ships)if(a.capital&&!a.gone&&!a.destroyed)list.push(a)
 const fort=starbase(s)
 if(fort&&!list.some(a=>a.base))list.push(fort)
 return list.filter(a=>extents[a.type]||extents[a.kind]).map(a=>({ship:a,size:extents[a.type]??extents[a.kind]}))
}

// Point p in the frame of the hull after t seconds, as a fraction of its
// grown half sizes. The length of the result is 1 on the surface.
function inside(o,p,t,margin){
 const a=o.ship,h=a.h*rad,c=Math.cos(h),b=Math.sin(h)
 const x=p[0]-a.x-(a.vx??0)*t,y=p[1]-(a.y??0)-(a.vy??0)*t,z=p[2]-a.z-(a.vz??0)*t
 const q=[(x*c+z*b)/(o.size[0]+margin[0]),y/(o.size[1]+margin[1]),(z*c-x*b)/(o.size[2]+margin[2])]
 return {q,depth:(q[0]**4+q[1]**4+q[2]**4)**.25,c,b}
}
// Outward direction of the surface under that point, in the world.
function outward(o,{q,c,b},margin){
 const g=q.map((v,i)=>v**3/(o.size[i]+margin[i])),n=Math.hypot(...g)
 return n<1e-9?[0,1,0]:[(g[0]*c-g[2]*b)/n,g[1]/n,(g[0]*b+g[2]*c)/n]
}
const cube=m=>[m,m,m]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]


// Bend a wanted velocity around any hull that the present course would hit in
// the next seconds. Fighters pull over or under a flat hull rather than turn
// in front of it, and never dive into a hull that they already skim.
export function clearCourse(a,want,field,margin=16,horizon=2.6){
 const speed=Math.hypot(...want)
 if(speed<1)return want
 const p=[a.x,a.y,a.z],v=[a.vx??0,a.vy??0,a.vz??0],grown=cube(margin)
 let course=want.map(k=>k/speed)
 for(const o of field){
  const ship=o.ship
  if(ship===a)continue
  const u=[v[0]-(ship.vx??0),v[1]-(ship.vy??0),v[2]-(ship.vz??0)],pace=Math.hypot(...u)
  if(Math.hypot(p[0]-ship.x,p[1]-(ship.y??0),p[2]-ship.z)>reach(o)+2*margin+pace*horizon)continue
  // First contact along the present course, and the deepest point after it.
  let first=null,worst=null
  for(let t=0;t<=horizon;t+=horizon/13){
   const at=inside(o,[p[0]+v[0]*t,p[1]+v[1]*t,p[2]+v[2]*t],t,grown)
   if(at.depth<1)first??=t
   if(first!=null&&(!worst||at.depth<worst.depth))worst=at
  }
  const now=inside(o,p,0,grown),skin=outward(o,now,grown)
  if(first!=null&&pace>1){
   const along=u.map(k=>k/pace),side=outward(o,worst,grown),k=dot(side,along)
   const escape=side.map((n,i)=>n-k*along[i])
   // Dead ahead there is no better side: go over, or under from below.
   escape[1]+=(p[1]>=(ship.y??0)?1:-1)*(.3+.7*Math.abs(k))
   const n=Math.max(1e-6,Math.hypot(...escape)),press=Math.min(1,1.25-first/horizon)
   course=course.map((c,i)=>c*(1-.85*press)+1.5*press*escape[i]/n)
  }
  const into=dot(course,skin)
  if(now.depth<1.3&&into<0){
   const hold=Math.min(1,(1.3-now.depth)/.3)
   course=course.map((c,i)=>c-into*hold*skin[i])
  }
 }
 const n=Math.max(1e-6,Math.hypot(...course))
 return course.map(c=>c/n*speed)
}

// The last word: nothing ends a tick inside a hull. Slide out along the
// surface, a little per tick, so even a bad start looks like a hard pull-up.
export function keepOut(a,field,margin=5,most=3.2){
 for(const o of field){
  if(o.ship===a)continue
  if(Math.hypot(a.x-o.ship.x,a.y-(o.ship.y??0),a.z-o.ship.z)>reach(o)+2*(margin[2]??margin))continue
  const grown=margin.length?margin:cube(margin)
  const at=inside(o,[a.x,a.y,a.z],0,grown)
  if(at.depth>=1)continue
  // Distance to the surface along the outward direction, to first order.
  const n=outward(o,at,grown)
  const slope=Math.hypot(...at.q.map((v,i)=>(v/Math.max(at.depth,.05))**3/(o.size[i]+grown[i])))
  const push=Math.min(most,(1-at.depth)/Math.max(slope,1e-4))
  a.x+=n[0]*push;a.y+=n[1]*push;a.z+=n[2]*push
 }
}
// Capital ships need room for their own hull too.
export const berthOf=a=>{
 const [x,y,z]=extents[a.type],r=Math.hypot(x,z)
 return [r+30,y+20,r+30]
}

// Sidestep other fighters: both pilots break away from the closest approach.
export function sidestep(a,others,room=24){
 const push=[0,0,0]
 for(const b of others){
  if(b===a)continue
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z
  if(x*x+y*y+z*z>260*260)continue
  const u=a.vx-b.vx,v=(a.vy??0)-(b.vy??0),w=a.vz-b.vz
  const t=Math.max(0,Math.min(1.1,-(x*u+y*v+z*w)/(1+u*u+v*v+w*w)))
  const dx=x+t*u,dy=y+t*v,dz=z+t*w,r=Math.hypot(dx,dy,dz)
  if(r>=room)continue
  const force=(room-r)*4/(1+t),k=force/Math.max(4,r)
  // Agree on who goes over when they meet head on at the same height.
  const over=a.hostile===b.hostile?(a.i??a.slot??0)<(b.i??b.slot??0):!!a.hostile
  push[0]+=dx*k;push[2]+=dz*k
  push[1]+=Math.abs(dy)<5?(over?force:-force):dy*k
 }
 return push
}

// Where a shot from p meets the outside of a big hull, instead of its middle.
export function skinPoint(ship,p){
 const size=extents[ship.type]??extents[ship.kind]
 const c=[ship.x,ship.y??0,ship.z]
 if(!size)return c
 const {depth}=inside({ship,size},p,0,[0,0,0])
 return depth<=1?p.slice():c.map((v,i)=>v+(p[i]-v)/depth)
}

// The real shape of the hull, for whatever comes down on it. Cells of a few
// units, sampled on the model by tools/hull-scan.cjs.
const cells={}
function filled(shape,name,p){
 const c=p.map((v,i)=>Math.round(v/shape.step)-shape.low[i]),[n,m,l]=shape.size
 if(c[0]<0||c[1]<0||c[2]<0||c[0]>=n||c[1]>=m||c[2]>=l)return false
 const bits=cells[name]??=Uint8Array.from(atob(shape.bits),c=>c.charCodeAt(0))
 const i=c[0]+n*(c[1]+m*c[2])
 return !!(bits[i>>3]&1<<(i&7))
}
// Where a round from p, aimed at the ship, meets the plating. Aft shifts the
// aim along the hull, in fractions of its length. Hulls without a sampled
// shape use their outline.
export function platingPoint(ship,p,aft=0){
 const name=ship.type&&shapes[ship.type]?ship.type:ship.kind,shape=shapes[name]
 if(!shape)return skinPoint(ship,p)
 const h=ship.h*rad,c=Math.cos(h),b=Math.sin(h),x=p[0]-ship.x,z=p[2]-ship.z
 const from=[x*c+z*b,p[1]-(ship.y??0),z*c-x*b],length=shape.size[2]*shape.step
 const far=.6*Math.hypot(...shape.size)*shape.step
 for(const k of [aft,aft/2,0,.1,-.1,.22,-.22]){
  const v=[-from[0],-from[1],k*length-from[2]],d=Math.max(1e-6,Math.hypot(...v)),pace=shape.step*.45
  for(let u=Math.max(0,d-far);u<d+far*.3;u+=pace){
   const q=from.map((a,i)=>a+v[i]/d*u)
   if(filled(shape,name,q))return [ship.x+c*q[0]-b*q[2],(ship.y??0)+q[1],ship.z+b*q[0]+c*q[2]]
  }
 }
 return skinPoint(ship,p)
}
export const bigHull=a=>!!(extents[a.type]??extents[a.kind])
// Below 1, the middle of ship a is inside hull o.
export const depthIn=(o,a)=>inside(o,[a.x,a.y,a.z],0,[0,0,0]).depth
// Is point p inside the real hull? Used for free-flying rounds.
export function within(ship,p){
 const size=extents[ship.type]??extents[ship.kind]
 if(!size||inside({ship,size},p,0,[6,6,6]).depth>1.25)return false
 const name=ship.type&&shapes[ship.type]?ship.type:ship.kind,shape=shapes[name]
 if(!shape)return inside({ship,size},p,0,[0,0,0]).depth<1
 const h=ship.h*rad,c=Math.cos(h),b=Math.sin(h),x=p[0]-ship.x,z=p[2]-ship.z
 return filled(shape,name,[x*c+z*b,p[1]-(ship.y??0),z*c-x*b])
}
