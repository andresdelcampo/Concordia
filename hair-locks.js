import * as T from 'three'
import {lockMaterial} from './crew-materials.js'

const {sin,cos,PI}=Math
const mix=T.MathUtils.lerp
const smooth=T.MathUtils.smoothstep

// The photo sheets expose both ears for face fitting. Shape the hair
// that falls outside that crop from the radio and uniform references.
// A guide is a series of [x,y,z,half width,depth] sections in mm.
export function styleLocks(hair,name,base,random,fibres){
 const positions=[],colors=[],uv=[],index=[]
 const {v,colors:tones,idx}=fibres
 const vec=(...a)=>new T.Vector3(...a)
 function lock(guide,outward,brightness=1,fromCrown=false){
  const path=new T.CatmullRomCurve3(guide.map(([x,y,z])=>vec(x,y,z)),false,'catmullrom')
  const profile=new T.CatmullRomCurve3(guide.map(p=>vec(p[3],p[4],0)),false,'catmullrom')
  const length=path.getLength(),steps=Math.ceil(length/7)+5,sides=14
  const shade=base.clone().multiplyScalar(brightness)
  const offset=random()*500,span=Math.max(...guide.map(p=>p[3]))
  const sections=[]
  const axis=vec(...outward).normalize()
  let along=0
  for(let i=0;i<=steps;i++){
   const t=i/steps,p=path.getPoint(t),tangent=path.getTangent(t)
   const {x:w,y:d}=profile.getPoint(t)
   const direction=axis.clone()
   if(fromCrown)direction.y+=2.2*(1-smooth(t,0,.39))
   const across=vec().crossVectors(tangent,direction).normalize()
   const normal=vec().crossVectors(across,tangent)
   if(i)along+=p.distanceTo(sections[i-1].p)
   function point(a,extra=0){
    const ripple=.87*sin(5*a+offset+3*t)+.56*cos(9*a-2*t+offset)
    const depth=d+ripple*smooth(d,0,6)+extra
    return p.clone().addScaledVector(across,w*sin(a)).addScaledVector(normal,depth*cos(a))
   }
   sections.push({p,point,across})
   for(let j=0;j<=sides;j++){
    const a=PI*(2*j/sides-1)
    const q=point(a),k=positions.length/3,h=k-sides-1
    positions.push(q.x*.001,q.y*.001,q.z*.001)
    uv.push(offset+span*a,along)
    const light=(.49+.51*smooth(cos(a),-.25,.96))*(.59+.41*smooth(t,0,.42))*(1-.38*smooth(t,.72,1))
    colors.push(shade.r*light,shade.g*light,shade.b*light)
    if(i&&j)index.push(h-1,h,k,k,k-1,h-1)
   }
  }
  // Wisps on the lit face of each lock continue the same curved flow
  // as the opaque body. Reuse the scalp's transparent strand draw call.
  for(let f=0;f<Math.ceil(span*1.7);f++){
   const a0=(random()-.5)*2.36,shift=random()-.5,lift=.5+random()**3*5
   const c=shade.clone().multiplyScalar(.32+random()**2*3.3)
   const width=.064+.19*random()
   for(let i=0;i<=steps;i++){
    const t=i/steps,{point,across}=sections[i],n=v.length/3
    const a=a0+shift*t+.127*sin(t*9+f)
    const p=point(a,lift*sin(PI*t)+.52)
    if(fromCrown||sparks)p.y-=(1+7*sin(f+offset))*smooth(t,.72,1)
    for(const sign of [-1,1]){
     const q=p.clone().addScaledVector(across,sign*width*(1-t*t))
     v.push(q.x*.001,q.y*.001,q.z*.001)
     tones.push(c.r,c.g,c.b,smooth(t,0,.24))
    }
    if(i)idx.push(n-2,n-1,n,n,n-1,n+1)
   }
  }
 }
 const sparks=name==='Sparks',edmond=name==='Edmond',shadow=name==='Shadow'
 if(sparks||edmond||shadow||name==='Costa'){
  // Overlap graduated layers all the way around the nape. Sparks's
  // ends kick out below the cap. Edmond's tuck under the jaw and
  // narrow at the headset. The pilots' helmet hides the whole groom.
  const count=sparks?12:15
  for(const sign of [-1,1])for(let i=0;i<count;i++){
   const u=(i+.5)/count
   const start=sparks?1.64:edmond?.93:shadow?.88+sign*.14:1.04-sign*.12
   const a=mix(start,PI,u)
   const side=sin(a),back=smooth(a,1.52,2.7)
   const phase=2.4*i+sign*1.16
   const lift=sin(phase)*2.1
   const end=sparks?5:edmond?-14:shadow?9+sign*9*(1-back):-6-sign*8*(1-back)
   const y=end+back*(sparks?8:16)+lift+random()*7
   function row(h,rx,rz,w,d,bend=0){
    const b=a+bend+.032*sin(phase+h*.045)
    let x=rx*sin(b),z=-rz*cos(b)
    if(edmond){
     const pad=(1-smooth(Math.abs(z),13,53))*(1-smooth(Math.abs(h-76),28,73))
     x-=pad*19
    }
    return [sign*x,h,z,w,d]
   }
   const flare=sparks?44:edmond?14:shadow?4:1
   const bend=sparks?.07+sign*.046:shadow?sign*.16:edmond?-.07:.055
   const w=sparks?18:16
   const part=(shadow?1:-1)*19*(1-back)
   const top=sparks?[row(167,52,75,7,3),row(141,77,98,15,12,-.06)]:
    [[part,199,-47*cos(a),5,2],row(201+lift*.55,35,60,11,8),row(173,66,93,w,13,-.04)]
   lock([
    ...top,
    row(124,(sparks?86:81)+lift,107+lift,w,14),
    row(88,84+flare*(sparks?.76:.43)+lift,110+lift+(sparks?11:0),w+1,15,bend*.38),
    row(y+35,85+flare+lift,101+flare*.65,w,16,bend),
    row(y+11,76+flare,92+flare*.66,w-2,10,bend*1.1),
    row(y,67+flare*.76,84+flare*.5,w*.52,3,bend*.83),
    row(y-2,60+flare*.67,73+flare*.45,.45,.24,bend*.65)
   ],[sign*side,0,-cos(a)],.64+random()*.47,!sparks)
  }
 }
 // The cap and headsets leave different amounts of room above the ear.
 // Front sweeps sit on top of the layers so the part stays visible.
 if(sparks){
  for(const s of [-1,1]){
   lock([[s*43,163,-55,8,2],[s*68,133,-42,17,9],[s*78,116,-20,17,11],
    [s*86,109,14,14,9],[s*90,80,40,4,2]],[s,0,-.3],1.25)
   lock([[s*77,105,14,10,5],[s*88,69,32,20,13],[s*89,43,9,23,17],
    [s*85,23,-7,19,14],[s*70,11,-4,12,8],[s*58,14,13,1,1]],[s,0,-.6],1.44)
   lock([[s*67,139,-40,4,2],[s*88,123,-12,12,8],[s*109,92,9,17,13],
    [s*119,52,5,19,12],[s*106,22,-9,17,9],[s*72,11,-8,2,1]],[s,0,-.55],1.15)
   lock([[s*84,109,17,4,2],[s*99,80,7,14,12],[s*103,52,-7,16,13],
    [s*92,24,-17,13,9],[s*71,9,-12,2,1]],[s,0,-.9],.92)
  }
  lock([[-55,150,-58,4,3],[-25,143,-81,7,5],[11,138,-85,6,6],[43,143,-77,3,2],[60,136,-57,1,1]],[0,0,-1],1.39)
 }
 if(edmond||shadow||name==='Costa'){
  const s=shadow?-1:1
  lock([[-s*21,192,-43,4,3],[-s*12,186,-66,12,10],[s*6,178,-76,18,12],[s*47,159,-74,20,11],
   [s*68,125,-61,15,12],[s*76,85,-51,12,10],[s*74,45,-49,7,5],
   [s*66,shadow?13:3,-44,1,.5]],[s*.52,0,-1],1.08)
  lock([[-s*22,194,-43,6,3],[-s*35,180,-63,13,8],[-s*50,161,-67,17,9],[-s*70,138,-51,14,10],
   [-s*77,114,-29,12,9],[-s*74,99,-16,1,.5]],[-s,0,-.84],1.04)
  // Smaller sweeps carry the part into the top layers.
  for(const d of [-1,1]){
   for(let j=0;j<3;j++){
    const h=j*6
    lock([[-s*21,191,-39,3,1],[d*21,190+h*.6,-60+h,11,7],
     [d*54,172+h*.75,-61+h,14,8],[d*73,151+h*.35,-41+h,15,7],
     [d*84,123,-30+h,9,5],[d*79,89,-28+h,1,.5]],[d*.63,.43,-.83],.88+j*.1)
   }
  }
 }
 if(name==='Angel'){
  for(let i=0;i<6;i++){
   const h=i*6
   lock([[27,176,-49,2,1],[24,163+h,-78+h*.64,10,8],[-5,151+h*1.35,-86+h*.65,12,7],
    [-38,150+h*1.42,-77+h*.74,13,7],[-62,155+h*.92,-55+h*.76,13,6],
    [-73,159+h*.42,-24+h,7,4],[-68,148,17+h,.5,.5]],[0,.15+i*.13,-1],1.26-.054*i)
  }
  lock([[31,164,-66,3,2],[19,155,-85,8,6],[6,140,-90,5,4],
   [-12,133,-92,2,2],[-27,141,-85,.4,.2]],[0,.1,-1],1.17)
  for(const s of [-1,1]){
   for(let j=0;j<4;j++){
    const h=j*9
    lock([[s*29,170,-54,5,3],[s*49,153+h,-65+h*.42,12,9],[s*(72-j*2),136+h,-44,14,9],
     [s*(80-j),117+h,-11,11,8],[s*73,119+h,45,11,7],[s*45,101,77,2,1]],[s,.15,-.57],1.08+j*.08)
   }
  }
 }
 if(name==='Tolwyn'){
  for(const s of [-1,1])for(let i=0;i<8;i++){
   const h=8*i,taper=i*i*.42
   lock([[s*(59-taper),107+h,-40,4,2],[s*(71-taper),109+h,-28,11,8],
    [s*(79-taper*.48),111+h,-8,12,8],[s*(79-taper*.45),115+h,23,12,7],
    [s*(68-taper),118+h,59,9,5],[s*42,107+h,83,1,.5]],[s,.03*i,0],1.46-i*.084)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setIndex(index);geo.computeVertexNormals()
 const locks=new T.Mesh(geo,lockMaterial())
 locks.name='locks'
 hair.add(locks)
}
