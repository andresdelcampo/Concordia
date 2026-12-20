import * as T from 'three'
import {group,box,batch,tube} from './models.js'

const paint=0xd3d9e2,alloy=0x98a4b0,chrome=0xd9e2e8,rubber=0x161c24,red=0xb3201f
// Oleo legs on flat skids. The Ferret has none, see `settled` in flight.js. Nose
// leg and one main leg by fighter type: hinge [x,y,z] in fighter units, rake forward
// and outward, the angle it folds through, the half length of its skid and the
// length of its sleeve. Then the thickness of the legs and the colours of the
// bands and the bay doors.
const gears={
 0:[[[0,-1.4,-5.4],.16,0,-1.45,.6,.8],[[1.65,-1.72,4.4],-.08,.12,1.45,.62,.55],1.3,0xc9a227,0x66727f],
 1:[[[0,-1.3,-6.4],.14,0,-1.45,.68,.95],[[2.2,-1.75,4.5],-.06,.1,1.45,.72,.66],1.55,0x27408f,0x5d6874],
 4:[[[0,-1.35,-7.2],.1,0,-1.45,.78,.82],[[2.75,-1.85,4.6],-.05,.08,1.45,.9,.5],1.9,red,0x70744c],
 5:[[[0,-1.15,-4.2],.18,0,-1.45,.55,1.05],[[1.2,-1.38,3.3],-.08,.14,1.45,.52,.86],1.1,red,0x7d828b]
}
const stroke=.3

function rod(g,color,from,to,r){
 const a=new T.Vector3(...from),b=new T.Vector3(...to)
 const m=tube(g,color,...a.clone().lerp(b,.5),r,r,a.distanceTo(b),10)
 m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize())
}
function leg(root,[hinge,rake,splay,fold,skid,sleeve],k,band,cover){
 const joint=group(root,...hinge),strut=group(joint)
 strut.rotation.set(rake,0,splay)
 const side=Math.sign(hinge[0])
 // Trunnion, sleeve and the drag brace that locks the leg down.
 tube(strut,alloy,0,0,0,.1*k,.1*k,.34*k,12).rotation.set(0,0,Math.PI/2)
 rod(strut,paint,[0,.1,0],[0,-sleeve,0],.085*k)
 for(const y of [-.12,.04-sleeve])rod(strut,alloy,[0,y+.035,0],[0,y-.035,0],.105*k)
 const back=Math.sign(fold)
 for(const d of [-1,1])rod(strut,alloy,[d*.06*k,.24-sleeve,0],[d*.1*k,.04,back*Math.min(.72,sleeve)],.026*k)
 rod(strut,rubber,[.095*k,.05,.03],[.095*k,.03-sleeve,.03],.014*k)
 batch(strut)
 const oleo=group(strut)
 rod(oleo,chrome,[0,sleeve+.5,0],[0,.14,0],.053*k)
 rod(oleo,alloy,[0,.3,0],[0,.1,0],.078*k)
 batch(oleo)
 // The skid stays level whatever the rake of the leg.
 const foot=group(oleo)
 foot.quaternion.copy(strut.quaternion).invert()
 tube(foot,alloy,0,.12,0,.07*k,.07*k,.2*k,12).rotation.set(0,0,Math.PI/2)
 for(const d of [-1,1]){
  rod(foot,alloy,[0,.12,0],[0,.06,d*skid*.55],.028*k)
  box(foot,paint,0,.075,d*(skid+.06),.25*k,.035,.17).rotation.x=d*-.4
 }
 box(foot,paint,0,.055,0,.27*k,.045,skid*2)
 box(foot,rubber,0,.018,0,.23*k,.036,skid*1.9)
 for(const d of [-1,1])box(foot,band,0,.08,d*skid*.8,.272*k,.008,.09)
 batch(foot)
 // Bay door, hung beside the leg on its outboard edge.
 const drop=Math.min(.44,sleeve*.5),door=group(root,hinge[0]+(side||1)*.2*k,hinge[1]-.1,hinge[2]+back*.36)
 box(door,cover,0,-drop/2,0,.028,drop,.94);box(door,alloy,-(side||1)*.02,-drop/2,0,.014,drop*.8,.84)
 batch(door)
 const tilt=Math.cos(rake)*Math.cos(splay)
 return (amount,floor)=>{
  const down=T.MathUtils.smoothstep(amount,.18,1),open=T.MathUtils.smoothstep(amount,0,.3)
  joint.rotation.x=fold*(1-down)
  oleo.position.y=(floor-hinge[1])/tilt*(.62+.38*down)
  door.rotation.z=(side||1)*(.2*open-1.5*(1-open))
 }
}
export function landingGear(craft,type){
 const [nose,main,thick,band,cover]=gears[type],[[x,y,z],rake,splay,...rest]=main
 const root=group(craft)
 const pose=[nose,[[-x,y,z],rake,-splay,...rest],main].map(l=>leg(root,l,thick,band,cover))
 // `amount` is 1 with the gear locked down. `height` is the distance to the
 // deck under the centre, `clear` the part of it above the parked height.
 return (amount,height,clear)=>{
  root.visible=amount>.01
  if(root.visible)for(const p of pose)p(amount,-height+clear-Math.min(stroke,Math.max(0,clear)))
 }
}
