import * as T from 'three'
import {tressMaterial} from './crew-materials.js'

// Hair grown strand by strand. Each guide leaves the scalp, is combed away
// from the parting, falls under its own weight and slides over the skull,
// ears and neck it meets. A thin card follows every guide, and its material
// breaks the card into separate hairs with uneven ends. Units are mm in the
// head frame: the face looks along -z and the skull is centred on `middle`.
const {sin,cos,PI,abs,max,min,hypot}=Math
const {smoothstep:smooth,lerp,clamp}=T.MathUtils
const middle=104,V=T.Vector3,down=new V(0,-1,0)

const styles={
 // part: where the parting lies; hem: length at the jaw and at the nape.
 Costa:{kind:'loose',part:-20,hem:[-26,-14],body:13,layers:.24,turn:.35,tuck:-1},
 Edmond:{kind:'loose',part:18,hem:[-10,2],body:13,layers:.2,turn:.5,radio:true},
 Shadow:{kind:'loose',part:14,hem:[14,20],body:10,layers:.4,turn:.1},
 Sparks:{kind:'loose',part:-6,hem:[2,0],body:17,layers:.34,turn:-1.5,cap:true},
 Angel:{kind:'tied',part:25,body:8,radio:true},
 Spirit:{kind:'tied',part:14,body:5},
 Park:{kind:'short',sweep:.75,length:48,body:7},
 Shaw:{kind:'short',sweep:.8,length:42,body:6},
 Stingray:{kind:'short',sweep:.6,length:50,body:7},
 Jazz:{kind:'short',sweep:-.7,length:44,body:6},
 Maverick:{kind:'short',sweep:.5,length:55,body:8},
 Tolwyn:{kind:'short',sweep:.5,length:58,body:8},
 Iqbal:{kind:'crop',length:7},
 Downtown:{kind:'crop',length:7},
 Doomsday:{kind:'crop',length:5}
}
export const grown=name=>styles[name]?.kind

export function tresses(hair,name,base,random,{radius,root}){
 const style=styles[name],{kind,body}=style
 const positions=[],normals=[],uv=[],along=[],tangents=[],colors=[],index=[]
 const outward=p=>{
  // Straight out from the skull, level with the ground below it.
  const y=p.y-middle
  return new V(p.x,y>0?y:y*.25,p.z).normalize()
 }
 const place=(a,phi,extra)=>{
  const d=radius(a,phi)+extra
  return new V(d*sin(phi)*sin(a),middle+d*cos(phi),-d*sin(phi)*cos(a))
 }
 const knot=new V(0,74,94)

 // Keep a strand out of the head, off the face and under the radio or cap.
 // Returns how far the strand floats above the place it wants to lie.
 function settle(p,rest){
  let gap=40
  const h=hypot(p.x,p.z),phi=Math.atan2(h,p.y-middle),a=Math.atan2(p.x,-p.z)
  if(phi<2.45){
   const d=hypot(h,p.y-middle)||1,least=radius(a,phi)+rest
   gap=max(0,d-least)
   if(d<least){
    const k=least/d
    p.set(p.x*k,middle+(p.y-middle)*k,p.z*k)
   }
  }
  const neck=57+rest,ring=hypot(p.x,p.z-8)
  if(p.y<62&&ring<neck){p.x*=neck/ring;p.z=8+(p.z-8)*neck/ring}
  if(style.radio){
   const cup=(1-smooth(abs(p.z),20,44))*(1-smooth(abs(p.y-77),34,58))
   p.x=Math.sign(p.x)*min(abs(p.x),lerp(130,86,cup))
   if(p.y>70){
    const over=hypot(p.x,p.y-middle),limit=lerp(150,lerp(95,107,smooth(p.y,120,195)),1-smooth(abs(p.z),22,40))
    if(over>limit){p.x*=limit/over;p.y=middle+(p.y-middle)*limit/over}
   }
  }
  if(style.cap&&p.y>128){
   const over=hypot(p.x,p.z*.8),limit=88
   if(over>limit){p.x*=limit/over;p.z*=limit/over}
   p.y=min(p.y,183)
  }
  return gap
 }
 // One guide, as evenly spaced points from the root to the tip.
 function grow(a,phi,{first,rest,length,stop,weight,pull,stiff=.72}){
  const step=6,p=place(a,phi,-.6),dir=first.clone().normalize(),points=[p.clone()]
  let gap=0
  for(let s=step;s<length;s+=step){
   const n=outward(p),away=dir.dot(n)
   // Momentum never carries a hair off the head.
   if(away>0&&gap>.5)dir.addScaledVector(n,-.8*away)
   const want=dir.clone().multiplyScalar(stiff).addScaledVector(down,weight(p,s))
   pull?.(want,p,s)
   // Contact: remove whatever drives the strand into the head.
   const into=want.dot(n)
   if(into<0&&gap<1.5)want.addScaledVector(n,-into)
   // Neighbours hold a hair down against the head until it falls free.
   want.addScaledVector(n,-min(.55,gap*.09)*(kind==='loose'?smooth(p.y,58,92):1))
   dir.copy(want.normalize())
   p.addScaledVector(dir,step)
   gap=settle(p,rest*smooth(s,0,34)+.5)
   if(stop(p,s))break
   points.push(p.clone())
  }
  for(let pass=0;pass<3;pass++)for(let i=1;i<points.length-1;i++)
   points[i].lerp(points[i-1].clone().add(points[i+1]).multiplyScalar(.5),.5)
  return points
 }
 // Lay a card along the guide. Its normals fan out so a lock shades round.
 function lay(points,width,tone,{twist=0,facing=outward,blunt=0,taper=8}={}){
  if(points.length<3)return
  // The bends are near the root. Further down every other section will do.
  if(points.length>8){
   const kept=(_,i)=>i<4||i%2===0||i===points.length-1
   if(facing!==outward){const all=facing,ids=points.map((_,i)=>i).filter(i=>kept(0,i));facing=(p,i)=>all(p,ids[i])}
   points=points.filter(kept)
  }
  const offset=random()*900,n=points.length-1
  let run=0
  for(let i=0;i<=n;i++){
   const p=points[i],t=i/n
   const tangent=points[min(n,i+1)].clone().sub(points[max(0,i-1)]).normalize()
   const out=facing(p,i).clone().addScaledVector(tangent,-facing(p,i).dot(tangent)).normalize()
   const across=new V().crossVectors(tangent,out)
   if(twist)across.applyAxisAngle(tangent,twist*(.4+.6*sin(t*3+offset)))
   if(i)run+=p.distanceTo(points[i-1])
   const w=width*(.2+.8*smooth(run,0,taper))*(1-(.55-.35*blunt)*smooth(t,.6,1))
   const shade=tone*(kind==='crop'?lerp(.55,1.1,t):lerp(.5,1,smooth(run,2,38)))
   for(const s of [-1,1]){
    const q=p.clone().addScaledVector(across,s*w)
    positions.push(q.x*.001,q.y*.001,q.z*.001)
    const m=out.clone().addScaledVector(across,s*.42).normalize()
    normals.push(m.x,m.y,m.z);tangents.push(tangent.x,tangent.y,tangent.z)
    uv.push(offset+s*w,run);along.push(s,t,run)
    const grey=name==='Shaw'||name==='Tolwyn'?.07*sin(offset):0
    colors.push(base.r*shade+grey*shade*.5,base.g*shade+grey*shade*.5,base.b*shade+grey*shade*.5)
   }
   const k=positions.length/3-1
   if(i)index.push(k-3,k-2,k,k-3,k,k-1)
  }
 }
 const tone=()=>.72+.62*random()**1.4

 if(kind==='loose'){
  const {part,hem,layers,turn,tuck}=style
  const strand=(a,phi,inner)=>{
   const start=place(a,phi,0),crown=1-phi/root(a)
   const line=part*(1-smooth(start.z,-10,45))
   const side=Math.sign(start.x-line)||1
   const back=smooth(start.z,-22,32)
   // Combed away from the parting, and off the crown at the back.
   const first=new V(side*(1-back)+start.x*.013,.1,.04+.98*back+(random()-.5)*.24)
   const layer=random()<layers?18+random()*46:0
   const rear=smooth(Math.atan2(abs(start.x),-start.z),1.2,2.5)
   const end=lerp(hem[0],hem[1],rear)+layer+random()**2*13+(inner?6:0)
   const rest=inner?1.2+2*random():2.5+body*(.28+.72*crown)*(.72+.4*random())
   // One lock in eight slips from behind the ear and frames the face.
   const phase=random()*6,astray=start.z<-52&&random()<.22
   return grow(a,phi,{first,rest,length:330,
    stop:p=>p.y<end,
    weight:(p,s)=>.05+.42*smooth(s,12,85),
    pull(want,p,s){
     const fall=smooth(p.y,150,90)
     want.x+=.035*sin(p.y*.045+phase);want.z+=.035*cos(p.y*.05+phase)
     // Sweep clear of the eyes, then hang beside the cheek.
     if(p.z<-28&&p.y<168){
      const clear=lerp(70,61,smooth(p.y,100,20))+rest*.4
      if(abs(p.x)<clear)want.x+=side*.75*smooth(clear-abs(p.x),0,22)
      want.z+=.16
     }
     if(tuck===side&&!astray&&p.z<24&&p.y<150&&p.y>78){want.z+=.62;want.y+=.13}
     // The ends curl under, or kick out below a cap.
     const tip=1-smooth(p.y,end,end+44),n=outward(p)
     want.addScaledVector(n,-turn*tip*.55)
     if(fall<0)want.y-=.05
    }})
  }
  const scatter=(count,inner)=>{
   for(let i=0;i<count;i++){
    const a=(random()-.5)*2*PI,phi=root(a)*(inner?.55+.42*random():Math.sqrt(random())*.97)
    lay(strand(a,phi,inner),inner?4.6:2.3+random()*2.4,inner?.34+.16*random():tone(),{twist:inner?0:(random()-.5)*.5,blunt:inner?1:.4})
   }
  }
  scatter(260,true);scatter(1150,false)
  // Fine hairs on either side of the parting.
  for(let i=0;i<420;i++){
   const z=-84+random()*122,x=part*(1-smooth(z,-10,45))+(i%2?1:-1)*(.4+random()**2*9)
   const a=Math.atan2(x,-z),phi=min(root(a)*.985,Math.asin(min(.98,hypot(x,z)/99)))
   lay(strand(a,phi,false),1.6+random()*1.8,tone())
  }
  // A few hairs always stand off the rest.
  for(let i=0;i<46;i++){
   const a=(random()-.5)*2*PI,phi=root(a)*random()*.9,p=strand(a,phi,false)
   for(const [k,q] of p.entries())q.addScaledVector(outward(q),4.5*sin(PI*k/p.length)*random())
   lay(p,.8,1.25)
  }
 }

 if(kind==='tied'){
  const comb=(a,phi,rest)=>{
   const start=place(a,phi,0),side=Math.sign(start.x-style.part)||1
   const front=1-smooth(start.z,-58,-5),phase=random()*6
   const first=new V(side*.9*front+start.x*.002,.32*front,.6)
   return grow(a,phi,{first,rest,length:300,stiff:.8,
    stop:p=>p.distanceTo(knot)<17,
    weight:()=>.02,
    pull(want,p,s){
     const to=knot.clone().sub(p),n=outward(p)
     to.addScaledVector(n,-to.dot(n)).normalize()
     want.addScaledVector(to,.12+.34*smooth(s,10,80))
     want.x+=side*front*.3*Math.exp(-s/30)+.02*sin(s*.06+phase)
    }})
  }
  for(let i=0;i<760;i++){
   const a=(random()-.5)*2*PI,edge=i%3===0
   const phi=root(a)*(edge?.93+.06*random():Math.sqrt(random())*.97),crown=1-phi/root(a)
   const front=1-smooth(abs(a),.6,1.4)
   lay(comb(a,phi,1.4+body*(.25+.6*crown+.35*front)*(.6+.5*random())),2.2+random()*2.6,tone(),{blunt:1})
  }
  // The knot: two thick strands wound round each other, then pinned.
  const wind=(ring,tube,lift,count,spin)=>{
   for(let i=0;i<count;i++){
    const start=random()*2*PI,psi=random()*2*PI,r=tube*(.86+.16*random()),points=[],normal=[]
    for(let k=0;k<=16;k++){
     const u=start+k*.17,v=psi+u*spin
     const n=new V(cos(u)*cos(v),sin(u)*cos(v),sin(v))
     // Two lobes make the turns of the twist legible.
     const lobe=1+.11*cos(2*(v-u*spin)+4*u)
     points.push(new V(ring*cos(u),ring*.88*sin(u),lift).addScaledVector(n,r*lobe).add(new V(0,72,98)))
     normal.push(n)
    }
    lay(points,2+random()*1.6,tone(),{facing:(_,k)=>normal[k],blunt:1})
   }
  }
  wind(18,12.5,6,330,1.35);wind(6,9,13,120,-1.1)
  const core=new T.Mesh(new T.SphereGeometry(1,24,16),new T.MeshStandardMaterial({color:base.clone().multiplyScalar(.3),roughness:.9}))
  core.position.set(0,.072,.102);core.scale.set(.027,.024,.015);hair.add(core)
  // Short hairs at the temples and nape that never reach the knot.
  for(let i=0;i<90;i++){
   const s=i%2?1:-1,nape=i%3>0,a=s*(nape?2.3+random()*.8:1.02+random()*.22),phi=root(a)*.985
   lay(grow(a,phi,{first:new V(s*.1,nape?.4:-.5,nape?.3:.55),rest:1+random()*3.5,length:16+random()*26,
    stop:()=>false,weight:()=>nape?-.05:.22}),.9+random()*.8,tone())
  }
 }

 if(kind==='short'){
  const {sweep,length}=style
  for(let i=0;i<3400;i++){
   const a=(random()-.5)*2*PI,b=abs(a),fringe=i%4===0&&b<1.1
   const phi=root(a)*(fringe?.9+.08*random():Math.sqrt(random())*.985),crown=1-phi/root(a)
   const flank=smooth(b,.75,1.25)*(1-smooth(crown,.16,.42))
   const start=place(a,phi,0),s=Math.sign(a)||1,front=1-smooth(start.z,-70,0)
   const first=new V(lerp(sweep*(.55+.5*front),s*.12,flank)+(random()-.5)*.26,lerp(.5*front+.1,-.42,flank),lerp(.75,.85,flank)+(random()-.5)*.2)
   const grownTo=lerp(length*(.62+.5*random()),13+15*random(),flank*.9)
   const quiff=1+.7*front*(1-flank)
   lay(grow(a,phi,{first,rest:lerp(1+body*(.3+.36*random())*quiff,.8+1.6*random(),flank),length:grownTo+8,
    // Barbered clear of the ears.
    stop:p=>p.y<101&&p.z>-9&&p.z<32,weight:(p,k)=>.02+.13*smooth(k,15,60)}),
    lerp(.95+random()*.95,.75+random()*.6,flank),.88+.26*random(),{twist:(random()-.5)*.2})
  }
 }

 if(kind==='crop'){
  // Clipped short and tightly curled: thousands of small tufts, each bent
  // its own way, thinning out towards the hairline.
  for(let i=0;i<6400;i++){
   const a=(random()-.5)*2*PI,phi=root(a)*Math.sqrt(random())*.995,edge=smooth(1-phi/root(a),0,.14)
   const p=place(a,phi,-.4),n=outward(p),l=style.length*(.35+.65*edge)*(.7+.6*random())
   const along=new V(random()-.5,random()-.5,random()-.5)
   along.addScaledVector(n,-along.dot(n)).normalize()
   const mid=p.clone().addScaledVector(n,l*.5).addScaledVector(along,l*.22)
   const end=mid.clone().addScaledVector(n,l*.16).addScaledVector(along,l*.42)
   lay([p,mid,end],1.1+random()*.9,.85+.5*random(),{twist:random()*3,taper:2,blunt:1})
  }
 }

 const geo=new T.BufferGeometry()
 for(const [key,list,size] of [['position',positions,3],['normal',normals,3],['uv',uv,2],['lane',along,3],['combing',tangents,3],['color',colors,3]])
  geo.setAttribute(key,new T.Float32BufferAttribute(list,size))
 geo.setIndex(index)
 const locks=new T.Mesh(geo,tressMaterial(kind==='crop'?0:1))
 locks.name='locks'
 hair.add(locks)
}
