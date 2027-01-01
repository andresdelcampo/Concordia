import {BufferAttribute,BufferGeometry,AdditiveBlending,LineBasicMaterial,LineSegments,Vector3} from 'three'

// Electrical sparks inside a cabin. They belong to the room, so they move with
// the ship. `unit` is about 30 cm in the room's own scale.
export function spray(room,count,unit){
 const all=Array.from({length:count},()=>({at:new Vector3(),v:new Vector3(),from:0,end:0,life:1}))
 const line=new BufferGeometry()
 for(const name of ['position','color'])line.setAttribute(name,new BufferAttribute(new Float32Array(count*6),3))
 const mesh=new LineSegments(line,new LineBasicMaterial({vertexColors:true,transparent:true,blending:AdditiveBlending,depthWrite:false}))
 mesh.frustumCulled=false;mesh.visible=false;room.add(mesh)
 const wide=()=>Math.random()-.5
 let clock=0,slot=0
 return {
  // `way` is the mean speed in units a second, `spread` how far it scatters.
  burst(now,at,way,spread,n,color=[9,5,1.6],within=0){
   for(let i=0;i<n;i++){
    const p=all[slot=(slot+1)%count]
    p.at.copy(at);p.ink=color;p.life=.25+Math.random()*.8;p.from=now+Math.random()*within;p.end=p.from+p.life
    p.v.set(way[0]+wide()*spread[0],way[1]+wide()*spread[1],way[2]+wide()*spread[2]).multiplyScalar(unit)
   }
  },
  update(now){
   const dt=Math.min(.05,Math.max(0,now-clock));clock=now
   if(!(mesh.visible=all.some(p=>p.end>now&&p.end-now<9)))return
   const at=line.attributes.position,ink=line.attributes.color
   all.forEach((p,i)=>{
    const live=now>=p.from&&p.end>now,left=live?(p.end-now)/p.life:0,k=.016+.012*left
    if(live){p.v.y-=26*unit*dt;p.at.addScaledVector(p.v,dt)}
    at.setXYZ(2*i,p.at.x,p.at.y,p.at.z);at.setXYZ(2*i+1,p.at.x-p.v.x*k,p.at.y-p.v.y*k,p.at.z-p.v.z*k)
    const [r,g,b]=p.ink??[0,0,0]
    ink.setXYZ(2*i,r*left,g*left*left,b*left*left);ink.setXYZ(2*i+1,0,0,0)
   })
   at.needsUpdate=ink.needsUpdate=true
  }
 }
}
