import * as T from 'three'

// Cross sections in metres, measured from the base of the jaw.
// Front and back depths are independent so the chin projects past the neck.
const skull=[
 [-.034,.002,.071,-.069],[-.029,.026,.084,-.044],[-.015,.046,.094,.001],
 [.008,.061,.092,.046],[.033,.067,.095,.073],[.057,.072,.097,.088],
 [.08,.074,.095,.097],[.104,.075,.097,.101],[.13,.076,.094,.099],
 [.155,.071,.085,.091],[.18,.058,.068,.075],[.199,.035,.041,.046],[.207,.001,.001,.001]
]
const bell=(x,w)=>Math.exp(-(x*x)/(w*w))
export function faceGeometry(id,detail=true){
 const pos=[],uv=[],indices=[],n=detail?112:56,rows=detail?90:44
 const jaw=[1,.91,1.08,.94,1.02,1.06][id]
 const nose=[1,.88,1.03,.96,1.1,1.14][id]
 for(let j=0;j<=rows;j++){
  const y=-.034+.241*j/rows
  let k=1
  while(k<skull.length-1&&skull[k][0]<y)k++
  const a=skull[k-1],b=skull[k],t=(y-a[0])/(b[0]-a[0])
  const width=T.MathUtils.lerp(a[1],b[1],t)*(1+(jaw-1)*bell(y,.052))
  const front=T.MathUtils.lerp(a[2],b[2],t),back=T.MathUtils.lerp(a[3],b[3],t)
  for(let i=0;i<n;i++){
   // Concentrate vertices around the eyes, nostrils and mouth.
   const u=(i/n-.5)*Math.PI*2,theta=u-.59*Math.sin(u)
   const x=width*Math.sin(theta),r=Math.abs(x),f=Math.cos(theta)
   let z=(back-front)*.5-(back+front)*.5*f
   if(f>0){
    const orbit=bell(r-.031,.017)
    const cheeks=.011*bell(r-.043,.024)*bell(y-.059,.024)
    const brow=orbit*(.009*bell(y-.102,.011)-.008*bell(y-.081,.012))
    const bridge=.016*bell(x,.009)*bell(y-.076,.038)
    const tip=.019*bell(x,.011)*bell(y-.054,.01)+.009*bell(r-.012,.006)*bell(y-.048,.007)
    const lips=.006*bell(x,.021)*(bell(y-.025,.004)+bell(y-.016,.005))
    z-=f*(cheeks+brow+nose*(bridge+tip)+lips+.004*bell(x,.024)*bell(y+.012,.01))
   }
   pos.push(x,y,z)
   uv.push(f>0?.5+x/.16:0,(y+.04)/.25)
   if(j){
    const p=j*n+i,q=j*n+(i+1)%n
    indices.push(p-n,p,q,q,q-n,p-n)
   }
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(indices);geo.computeVertexNormals()
 return geo
}

// Facial colour follows the same anatomical landmarks as the mesh.
export function complexion(skin,id,closed=false){
 const canvas=document.createElement('canvas')
 canvas.width=384;canvas.height=600
 const c=canvas.getContext('2d')
 c.scale(2.4,2.4);c.translate(80,210);c.scale(1,-1)
 const base='#'+skin.toString(16).padStart(6,'0')
 c.fillStyle=base;c.fillRect(-81,-41,162,252)
 const wash=(x,y,w,h,color)=>{
  c.save();c.translate(x,y);c.scale(w,h)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 for(const d of [-1,1]){
  c.save();c.scale(d,1)
  wash(39,53,29,19,'#b13f313d')
  wash(32,82,24,17,'#35151188')
  wash(33,68,17,5,'#5c322135')
  wash(10,45,5,2.6,'#240d09e0')
  wash(16,49,4,8,'#5e271f66')
  c.fillStyle=id===5?'#52423b':'#301d19'
  c.beginPath();c.moveTo(14,99);c.quadraticCurveTo(31,108,52,98)
  c.quadraticCurveTo(34,103,15,96);c.fill()
  c.save();c.beginPath();c.moveTo(17,80)
  c.quadraticCurveTo(28,closed?74:88,46,82)
  c.quadraticCurveTo(31,75,17,80);c.closePath()
  c.strokeStyle='#42241d';c.lineWidth=1.6;c.stroke();c.clip()
  if(!closed){
   c.fillStyle='#b0a698';c.fillRect(15,70,34,24)
   for(const [x,y,r,color] of [[31,81,5.6,id%2?'#394946':'#50352b'],[31,81,3,'#151414'],[31+d*2,83,1,'#eee4d4']]){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
   }
  }
  c.restore();c.restore()
 }
 wash(0,41,20,5,'#45171370');wash(0,8,19,5,'#58211c66')
 wash(0,21,24,8,'#992b32aa')
 c.beginPath();c.moveTo(-23,20);c.bezierCurveTo(-11,18,-7,23,0,20)
 c.bezierCurveTo(7,23,11,18,23,20);c.strokeStyle='#5e2926';c.lineWidth=1.25;c.stroke()
 let seed=381+id
 for(let k=0;k<11000;k++){
  seed=seed*16807%2147483647
  c.fillStyle=k%2?'#39181014':'#ffedde15'
  c.fillRect(seed%152-76,(seed>>9)%166-33,.46,.46)
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshStandardMaterial({map,roughness:.71})
}


// A single garment from hips to collar. Webbing follows the same curved
// surface and flexes with the folds instead of bridging across the body.
export function flightSuit(){
 const rows=[
  [.214,.017,.014],[.224,.041,.032],[.236,.05,.036],[.25,.0525,.037],[.263,.052,.0365],
  [.274,.0485,.035],[.281,.0495,.0355],[.291,.0475,.0335],[.298,.047,.0335],
  [.314,.0465,.033],[.33,.0475,.0345],[.346,.05,.036],[.361,.053,.0375],
  [.375,.0545,.0365],[.384,.055,.034],[.391,.051,.0315],[.398,.0435,.029],
  [.406,.034,.0265],[.415,.0255,.0235],[.421,.022,.021]
 ]
 const pos=[],uv=[],indices=[],n=64
 for(let j=0;j<rows.length;j++){
  const [y,w,h]=rows[j]
  for(let i=0;i<=n;i++){
   const u=i/n,a=(u-.5)*Math.PI*2
   const crease=Math.sin(6*a+23*y)*Math.sin(105*y+a*2)
   const pleat=.0019*crease+.0014*Math.sin(10*a+9*y)
   const z=.002*bell(y-.251,.024)-.003*bell(y-.365,.027)+.003*bell(y-.396,.019)
   // Rounded seat: extra depth at the back only, spread over the height of the hips.
   const seat=.0008*bell(y-.238,.022)*Math.max(0,-Math.cos(a))**1.6*(1-.35*Math.cos(2*a)**2)
   pos.push((w+pleat)*Math.sin(a),y-.338+.0016*crease,z+seat-(h+pleat)*Math.cos(a))
   uv.push(u,Math.max(0,(y-.239)/.185))
   if(i&&j){
    const p=j*(n+1)+i
    indices.push(p-n-2,p-1,p,p,p-n-1,p-n-2)
   }
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(indices);geo.computeVertexNormals()
 return geo
}
export function webbing(color,pilot,launch=false){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512
 const c=canvas.getContext('2d')
 c.fillStyle='#'+color.toString(16).padStart(6,'0');c.fillRect(0,0,1024,512)
 function seam(points,width,tint){
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  c.lineWidth=width;c.strokeStyle=tint;c.stroke()
 }
 for(let i=0;i<512;i+=3)seam([[0,i],[1024,i]],1,'#00071718')
 for(const x of [0,512,1024]){
  for(const d of [-1,1]){
   c.save();c.translate(x,0);c.scale(d,1)
   seam([[0,79],[135,108],[225,93]],7,'#102030aa')
   seam([[0,83],[135,112],[225,97]],2,'#efe6c5aa')
   if(x===512){
    c.fillStyle='#142030aa';c.fillRect(26,146,101,114)
    c.fillStyle='#ecdec43d';c.fillRect(30,151,94,29)
    c.fillStyle='#d3c7b5';c.fillRect(67,165,11,8)
    seam([[3,0],[3,446]],6,'#162026')
   }else{
    seam([[0,126],[111,127]],17,'#ece8c9')
    seam([[0,168],[95,168]],34,'#1c2a36')
    seam([[0,167],[73,167]],5,'#bfc9be')
   }
   const strap=x===512?[[134,0],[117,143],[121,257],[170,415]]:[[122,0],[101,137],[36,264],[137,410]]
   seam(strap,47,'#0c1826aa');seam(strap,35,pilot?'#353f32':'#22303a')
   seam(strap,22,'#425052');seam(strap,14,'#273540')
   if(x!==512)seam([[111,76],[100,137],[73,191]],10,'#deddbb')
   const bx=x===512?119:95
   c.strokeStyle='#9da9a7';c.lineWidth=6;c.strokeRect(bx-21,135,42,29)
   c.restore()
  }
 }
 for(let i=0;i<42;i++){
  const x=(i*167)%1024,y=290+(i*59)%108
  const grad=c.createLinearGradient(0,y-9,0,y+9)
  grad.addColorStop(0,'#00000000');grad.addColorStop(.4,'#10203852')
  grad.addColorStop(.59,'#ffefe82c');grad.addColorStop(1,'#ffffff00')
  c.save();c.translate(x,y);c.rotate(.24*Math.sin(i));c.translate(-x,-y)
  c.fillStyle=grad;c.fillRect(x-53,y-9,106,18);c.restore()
 }
 if(launch){
  c.font='900 48px Arial';c.textAlign='center'
  for(const x of [0,1024]){
   c.fillStyle='#ffbe30';c.fillRect(x-132,106,264,83)
   c.save();c.translate(x,165);c.scale(-1,1)
   c.fillStyle='#1b2127';c.fillText('SHOOTER',0,0);c.restore()
  }
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshStandardMaterial({map,roughness:.92})
}
