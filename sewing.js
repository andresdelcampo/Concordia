import * as T from 'three'
import {textile} from './crew-materials.js'

// Everything sewn to a uniform is laid on the finished cloth. Each point of a
// patch or seam is dropped onto the garment from outside, so it follows the
// folds and stands off by the thickness of the fabric and no more. Metres.
export function garment(root,meshes){
 const ray=new T.Raycaster(),from=new T.Vector3(),to=new T.Vector3()
 root.updateMatrixWorld(true)
 const inverse=root.matrixWorld.clone().invert()
 // Where a point moving from a towards b first meets the cloth, in root space.
 const touch=(a,b)=>{
  from.copy(a).applyMatrix4(root.matrixWorld);to.copy(b).applyMatrix4(root.matrixWorld)
  ray.set(from,to.sub(from).normalize());ray.far=3
  const hit=ray.intersectObjects(meshes,false)[0]
  return hit?hit.point.applyMatrix4(inverse):null
 }
 // at(u,v) gives the two ends of the line that a point of the patch falls along.
 function patch(parent,material,at,{nu=14,nv=10,lift=.0022}={}){
  const pos=[],uv=[],index=[]
  for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
   const u=i/nu,v=j/nv,[a,b]=at(u,v),p=touch(a,b)??b.clone()
   // Turn the edge down so the patch looks stitched, not laid on.
   const rim=Math.min(u,1-u)*nu<.5||Math.min(v,1-v)*nv<.5
   p.addScaledVector(a.clone().sub(b).normalize(),rim?.0004:lift)
   pos.push(p.x,p.y,p.z);uv.push(u,v)
   if(i&&j){const k=pos.length/3-1,q=k-nv-1;index.push(q-1,q,k,k,k-1,q-1)}
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index);geo.computeVertexNormals()
  // Face away from the body on either side of it.
  const [a,b]=at(.5,.5),n=new T.Vector3().fromBufferAttribute(geo.attributes.normal,((nu>>1)*(nv+1))+(nv>>1))
  if(n.dot(a.clone().sub(b))<0){
   for(let i=0;i<index.length;i+=3)[index[i],index[i+1]]=[index[i+1],index[i]]
   geo.setIndex(index);geo.computeVertexNormals()
  }
  const m=new T.Mesh(geo,material)
  parent.add(m);return m
 }
 // A line of stitching or braid through points given as [x,y,z] near the cloth.
 function seam(parent,material,radius,points){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  const laid=path.getPoints(26).map(p=>{
   const axis=new T.Vector3(0,p.y,0),away=p.clone().sub(axis).normalize()
   const hit=touch(p.clone().addScaledVector(away,.3),axis)
   return (hit??p).addScaledVector(away,radius*.35)
  })
  const m=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(laid),52,radius,6),material)
  parent.add(m);return m
 }
 return {touch,patch,seam}
}

const cache=new Map()
function drawn(key,w,h,draw,cloth=0xffffff){
 if(cache.has(key))return cache.get(key)
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 draw(canvas.getContext('2d'),w,h)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 const mat=textile(cloth,map)
 cache.set(key,mat);return mat
}
// Shoulder board: u runs from the collar to the point of the shoulder.
export function board(tone,braid,count){
 return drawn(['board',tone,braid,count].join(),256,128,(c,w,h)=>{
  c.fillStyle=tone;c.fillRect(0,0,w,h)
  c.strokeStyle=braid;c.globalAlpha=.8;c.lineWidth=5;c.strokeRect(5,5,w-10,h-10);c.globalAlpha=1
  c.fillStyle=braid
  for(let i=0;i<count;i++)c.fillRect(w-36-i*24,8,11,h-16)
  c.fillStyle='#0006';c.beginPath();c.arc(31,h/2+3,14,0,7);c.fill()
  const g=c.createRadialGradient(27,h/2-5,1,30,h/2,13)
  g.addColorStop(0,'#fff3cf');g.addColorStop(.4,braid);g.addColorStop(1,'#6d4d1c')
  c.fillStyle=g;c.beginPath();c.arc(30,h/2,12,0,7);c.fill()
 })
}
// Ship's emblem for the sleeve: a small embroidered shield.
export function emblem(){
 const mat=drawn('emblem',256,300,(c,w,h)=>{
  const shield=k=>{
   c.beginPath();c.moveTo(k,k+14);c.quadraticCurveTo(w/2,k-8,w-k,k+14)
   c.lineTo(w-k,h*.52);c.quadraticCurveTo(w-k-6,h*.82,w/2,h-k);c.quadraticCurveTo(k+6,h*.82,k,h*.52);c.closePath()
  }
  shield(8);c.fillStyle='#c39a4e';c.fill()
  shield(20);c.fillStyle='#14233f';c.fill()
  c.save();c.clip()
  c.fillStyle='#8c2f2c';c.fillRect(0,h*.27,w,9);c.fillRect(0,h*.34,w,4)
  c.restore()
  c.fillStyle='#e6dcc0';c.textAlign='center';c.font='bold 27px Arial';c.fillText('CVS 65',w/2,65)
  c.fillStyle='#d8b465'
  // Star over swept wings.
  c.beginPath()
  for(let i=0;i<10;i++){
   const a=-Math.PI/2+i*Math.PI/5,r=i%2?14:34
   c.lineTo(w/2+r*Math.cos(a),h*.52+r*Math.sin(a))
  }
  c.fill()
  for(const d of [-1,1])for(let k=0;k<3;k++){
   c.beginPath();c.moveTo(w/2+d*14,h*.66+k*15);c.lineTo(w/2+d*(84-k*20),h*.6+k*17);c.lineTo(w/2+d*(74-k*20),h*.645+k*17);c.lineTo(w/2+d*12,h*.695+k*15);c.fill()
  }
  // Thread relief.
  c.globalCompositeOperation='source-atop';c.strokeStyle='#0002';c.lineWidth=1
  for(let i=-h;i<w;i+=4){c.beginPath();c.moveTo(i,0);c.lineTo(i+h,h);c.stroke()}
 })
 mat.alphaTest=.5
 return mat
}
// Chest pocket with a pointed flap, drawn as shading and stitches on the cloth.
export function pocket(color){
 return drawn('pocket'+color,256,300,(c,w,h)=>{
  c.fillStyle='#fff';c.fillRect(0,0,w,h)
  const line=(points,width,tint)=>{c.beginPath();for(const p of points)c.lineTo(...p);c.lineWidth=width;c.strokeStyle=tint;c.stroke()}
  line([[4,4],[4,h-4],[w-4,h-4],[w-4,4],[4,4]],8,'#7c8290')
  c.setLineDash([7,5]);line([[16,20],[16,h-16],[w-16,h-16],[w-16,20]],2,'#8b93a4');c.setLineDash([])
  // Box pleat.
  line([[w/2-24,96],[w/2-24,h-16]],5,'#a4aab6');line([[w/2+24,96],[w/2+24,h-16]],5,'#a4aab6')
  const flap=[[3,3],[3,72],[w/2,100],[w-3,72],[w-3,3]]
  c.save();c.translate(0,7);line(flap,12,'#5a6070');c.restore()
  c.beginPath();for(const p of flap)c.lineTo(...p);c.closePath();c.fillStyle='#f4f6fb';c.fill();line(flap,3,'#858c9b')
  c.setLineDash([7,5]);line([[13,8],[13,65],[w/2,89],[w-13,65],[w-13,8]],2,'#8b93a4');c.setLineDash([])
 },color)
}
