import * as T from 'three'
import {group,box,batch,tube} from './models.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// The face opening, brow guard and lettering all follow the same cross
// sections. Coordinates are in the full-size head frame until boarding.
export function flightHelmet(parent,name){
 const shell=group(parent),black=0x141820,trim=0x333943
 shell.name=name+' helmet'
 const rows=[
  [-.044,.081,.11,.08,0],[-.038,.098,.127,.097,0],[-.026,.105,.138,.11,0],
  [-.009,.111,.144,.118,0],[.002,.113,.144,.121,.4],[.014,.115,.143,.124,.63],
  [.032,.117,.141,.125,.84],[.055,.117,.14,.125,.98],[.085,.116,.14,.126,1.04],
  [.107,.116,.147,.125,1.06],[.116,.118,.15,.123,1.03],[.119,.12,.155,.122,.87],
  [.119,.12,.155,.122,0],[.124,.121,.157,.122,0],[.159,.117,.151,.117,0],
  [.182,.108,.133,.107,0],[.203,.091,.099,.085,0],[.218,.066,.067,.059,0],
  [.226,.039,.037,.035,0],[.229,0,0,0,0]]
 const point=([y,w,f,b],a)=>[w*Math.sin(a),y,-Math.cos(a)*(Math.cos(a)>0?f:b)]
 const pos=[],indices=[],n=80
 rows.forEach((row,j)=>{
  for(let i=0;i<=n;i++){
   pos.push(...point(row,row[4]+(Math.PI-row[4])*2*i/n))
   if(i&&j){
    const p=j*(n+1)+i
    indices.push(p-n-2,p-1,p,p,p-n-1,p-n-2)
   }
  }
 })
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setIndex(indices);geo.computeVertexNormals()
 const finish=new T.MeshStandardMaterial({color:0x20242b,side:T.DoubleSide,roughness:.54,metalness:.18})
 const alloy=new T.MeshStandardMaterial({color:0x69717d,roughness:.34,metalness:.47})
 const raised=new T.MeshStandardMaterial({color:0x404550,roughness:.47,metalness:.23})
 shell.add(new T.Mesh(geo,finish))
 // Swept shell seams, visor lip and neck gasket. Reuse the shell profile
 // so the trim stays just proud of the composite in a side view.
 function seam(points,radius,material){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  shell.add(new T.Mesh(new T.TubeGeometry(path,points.length*2,radius,6),material))
 }
 const arc=(row,start,end)=>Array.from({length:49},(_,i)=>point(rows[row],start+(end-start)*i/48))
 seam(arc(12,-Math.PI,Math.PI),.003,raised)
 seam(arc(13,-1,1),.001,alloy)
 seam(arc(1,-Math.PI,Math.PI),.003,raised)
 seam(arc(14,1.14,Math.PI*2-1.14),.0017,raised)
 seam(arc(15,1.14,Math.PI*2-1.14),.0015,raised)
 const linerMaterial=new T.MeshStandardMaterial({color:0x10121a}),sealMaterial=new T.MeshStandardMaterial({color:black})
 // Soft ear and cheek liners fill the space between the temple and shell.
 for(const d of [-1,1]){
  const liner=new T.Mesh(new T.SphereGeometry(1,24,16),linerMaterial)
  liner.position.set(.085*d,.057,-.011);liner.scale.set(.026,.083,.086);shell.add(liner)
  const edge=rows.slice(3,12).map(row=>new T.Vector3(...point(row,d*row[4])))
  const seal=new T.TubeGeometry(new T.CatmullRomCurve3(edge),32,.006,8)
  shell.add(new T.Mesh(seal,sealMaterial))
  seam([13,14,15,16,17,18].map((j,i)=>point(rows[j],d*(1.09-.098*i))),.0017,raised)
  for(const [x,r,c] of [[.109,.046,black],[.116,.037,trim],[.12,.028,alloy],[.124,.024,black],[.129,.012,raised]]){
   const cup=tube(shell,c,d*x,.074,0,r,r,.012,24)
   cup.rotation.set(0,0,Math.PI/2)
  }
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3
   const rivet=tube(shell,alloy,d*.123,.074+.031*Math.sin(a),.031*Math.cos(a),.0025,.0025,.004,8)
   rivet.rotation.set(0,0,Math.PI/2)
  }
  const hinge=new T.Mesh(new RoundedBoxGeometry(.019,.079,.031,2,.005),raised)
  hinge.position.set(.112*d,.115,.008);shell.add(hinge)
  box(shell,black,.122*d,.122,.01,.003,.043,.022)
  for(let i=0;i<4;i++)box(shell,alloy,.124*d,.108+i*.008,.01,.002,.003,.016)
  for(const y of [.04,.104]){
   const bolt=tube(shell,alloy,d*.103,y,-.066,.004,.004,.005,10)
   bolt.rotation.set(0,0,Math.PI/2)
  }
  box(shell,0xcba35a,d*.12,.127,.01,.002,.006,.02)
  const port=group(shell,d*.06,-.01,-.118)
  port.rotation.y=-d*.67
  const vent=new T.Mesh(new RoundedBoxGeometry(.037,.024,.009,2,.004),raised);port.add(vent)
  for(let j=0;j<4;j++)box(port,0x0b1016,0,-.0075+j*.005,-.0048,.029,.0027,.001)
  batch(port)
  for(const y of [-.033,.003])tube(shell,alloy,d*.026,y,-.159,.002,.002,.004,10)
 }
 const valve=new T.Mesh(new RoundedBoxGeometry(.068,.064,.043,3,.016),sealMaterial)
 valve.position.set(0,-.015,-.142);shell.add(valve)
 const grille=new T.Mesh(new RoundedBoxGeometry(.053,.046,.006,2,.003),raised)
 grille.position.set(0,-.015,-.163);shell.add(grille)
 for(let j=0;j<5;j++){
  box(shell,0x080c10,0,j*.008-.031,-.166,.045,.005,.002)
  box(shell,alloy,0,j*.008-.033,-.167,.044,.001,.001)
 }
 for(const x of [-.016,.016])box(shell,trim,x,-.015,-.167,.002,.042,.002)
 batch(shell)
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96
 const c=canvas.getContext('2d')
 c.font='900 62px Arial';c.textAlign='center';c.fillStyle='#ffbc50'
 c.fillText(name.toUpperCase(),256,70,480)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const patch=new T.PlaneGeometry(1,1,24,1),p=patch.attributes.position
 for(let i=0;i<p.count;i++){
  const u=patch.attributes.uv.getX(i),v=patch.attributes.uv.getY(i)
  const [x,y,z]=point(rows[13+v],(.5-u)*1.44)
  p.setXYZ(i,x,y,z-.001)
 }
 const lettering=new T.Mesh(patch,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
 shell.add(lettering)
 return shell
}
