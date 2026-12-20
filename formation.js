// Predict closest approach from one shared snapshot so neither wingman
// steers against a position already advanced during this tick.
export function separation(craft){
 const correction=craft.map(()=>[0,0,0])
 for(const a of craft){
  if(!['patrol','return'].includes(a.mode))continue
  for(const b of craft){
   if(b===a||b.mode==='bay'||b.mode==='away')continue
   const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z
   if(x*x+y*y+z*z>180*180)continue
   const u=a.vx-b.vx,v=a.vy-b.vy,w=a.vz-b.vz
   const t=Math.max(0,Math.min(.95,-(x*u+y*v+z*w)/(1+u*u+v*v+w*w)))
   const dx=x+t*u,dy=y+t*v,dz=z+t*w,r=Math.hypot(dx,dy,dz)
   if(r>=26)continue
   const force=(26-r)*1.8/(1+t),k=force/Math.max(4,r)
   const c=correction[a.i]
   c[0]+=dx*k;c[1]+=Math.abs(dy)<4?(a.i<b.i?force:-force):dy*k;c[2]+=dz*k
  }
 }
 return correction
}
export function station(a,time){
 const phase=Math.max(0,time-a.formationStart)*.215
 const side=a.i%2?1:-1
 const angle=phase+side*.042, radius=279+side*15
 return [radius*Math.sin(angle),80+Math.floor(a.i/2)*38+side*4+22*Math.sin(angle*2),
  -(radius+95)*Math.cos(angle)]
}
export const response=[4.6,4,4.9,4.3,3.9,4.7]
