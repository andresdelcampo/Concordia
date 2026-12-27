import * as T from 'three'

// Split keyboard for the bridge desks, in metres on the desk. Each half is
// centred in front of one shoulder and turned in line with the forearm.
export const deck={top:.678,face:.6915,pitch:.0205,x:.158,z:.142,yaw:.15,cols:11,rows:5}
const letters=['1234567890=','QWERTYUIOP-','ASDFGHJKL;/','ZXCVBNM,.+*']
let sheet
// Printed legends: letters on the main block, function tabs along the top row.
function legends(){
 if(sheet)return sheet
 const canvas=document.createElement('canvas');canvas.width=704;canvas.height=320
 const c=canvas.getContext('2d')
 c.fillStyle='#000';c.fillRect(0,0,704,320)
 c.textAlign='center';c.textBaseline='middle'
 for(let k=0;k<5;k++)for(let j=0;j<11;j++){
  const x=j*64+32,y=k*64+32
  if(k===4){
   c.fillStyle=j%4===1?'#ffb052':'#7fe0ee'
   c.fillRect(x-15,y-4,30,8)
  }else{
   c.fillStyle='#b9ecf4';c.font='600 31px Arial'
   c.fillText(letters[k][j],x-1,y+1)
  }
 }
 sheet=new T.CanvasTexture(canvas);sheet.colorSpace=T.SRGBColorSpace;sheet.anisotropy=8
 return sheet
}
// The centre of a key on the desk. Row 2 is the home row, row 4 the farthest.
export function keyAt(d,col,row){
 const x=(col-(deck.cols-1)/2)*deck.pitch,z=(2-row)*deck.pitch
 return new T.Vector3(d*deck.x+x*Math.cos(deck.yaw*d)-z*Math.sin(deck.yaw*d),deck.face,
  deck.z+x*Math.sin(deck.yaw*d)+z*Math.cos(deck.yaw*d))
}
export function keyboard(parent){
 const pos=[],uv=[],ids=[],tone=[],index=[],colour=new T.Color()
 for(const d of [-1,1])for(let row=0;row<5;row++)for(let col=0;col<deck.cols;col++){
  const at=keyAt(d,col,row),id=(d>0?100:0)+row*deck.cols+col
  colour.set(row===4?0x2a3540:(col+row)%11===5?0x323c47:0x1c242d)
  const start=pos.length/3
  // Tapered cap with a chamfered edge around a slightly smaller face.
  const rings=[[.0093,-.0085],[.0089,-.0018],[.0078,0]]
  const place=(x,h,z,u,v,k)=>{
   pos.push(at.x+x*Math.cos(deck.yaw*d)-z*Math.sin(deck.yaw*d),at.y+h,at.z+x*Math.sin(deck.yaw*d)+z*Math.cos(deck.yaw*d))
   const printed=row===4?4:row<4?3-row:row
   uv.push((col+.5+u*.5)/11,1-(printed+.5+v*.5)/5);ids.push(id);tone.push(colour.r*k,colour.g*k,colour.b*k)
  }
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
  for(let r=0;r<2;r++)for(let s=0;s<4;s++){
   const k=pos.length/3
   for(const [ring,c] of [[r,s],[r,(s+1)%4],[r+1,(s+1)%4],[r+1,s]]){
    const [w,h]=rings[ring];place(corners[c][0]*w,h,corners[c][1]*w,-.98,-.98,r?1.5:.6)
   }
   index.push(k,k+2,k+1,k,k+3,k+2)
  }
  const k=pos.length/3
  for(const [a,b] of corners)place(a*.0078,0,b*.0078,a*.9,b*.9,1)
  index.push(k,k+2,k+1,k,k+3,k+2)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setAttribute('color',new T.Float32BufferAttribute(tone,3))
 geo.setAttribute('keyId',new T.Float32BufferAttribute(ids,1))
 geo.setIndex(index)
 const flat=geo.toNonIndexed();flat.computeVertexNormals()
 const pressed={value:new T.Vector4(-1,0,-1,0)}
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:.08,
  emissive:0xffffff,emissiveMap:legends(),emissiveIntensity:.72})
 mat.customProgramCacheKey=()=>'keys'
 mat.onBeforeCompile=shader=>{
  shader.uniforms.pressed=pressed
  shader.vertexShader='attribute float keyId;uniform vec4 pressed;\n'+shader.vertexShader
   .replace('#include <begin_vertex>',`#include <begin_vertex>
   transformed.y-=.0034*(step(abs(keyId-pressed.x),.5)*pressed.y+step(abs(keyId-pressed.z),.5)*pressed.w);`)
 }
 const mesh=new T.Mesh(flat,mat)
 mesh.receiveShadow=true;parent.add(mesh)
 return (d,id,depth)=>{
  if(d<0){pressed.value.x=id;pressed.value.y=depth}
  else{pressed.value.z=id;pressed.value.w=depth}
 }
}
