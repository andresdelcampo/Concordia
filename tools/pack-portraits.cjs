// Fit front-facing photo atlases to the common hm08 mesh. The paired
// landmarks constrain a thin-plate spline, in mm on the reference head
// and pixels in the original image. Fit all poses to the same landmarks.
const fs=require('node:fs')
const {execFileSync}=require('node:child_process')
const {zipSync,unzipSync}=require('three/addons/libs/fflate.module.js')
const source=unzipSync(fs.readFileSync('Heads.bin'))
const packed={}
const dimensions={}

function kernel(x,y){
 const r=x*x+y*y
 return r>0?r*Math.log(r):0
}
function fit(pins){
 const n=pins.length
 const a=pins.map(([x,y,u,v])=>[...pins.map(([i,j])=>kernel(x-i,y-j)),1,x,y,u,v])
 for(let i=0;i<3;i++)a.push([...a.slice(0,n).map(row=>row[n+i]),0,0,0,0,0])
 // Two right-hand sides, one each for U and V.
 for(let j=0;j<a.length;j++){
  let k=j
  for(let i=j+1;i<a.length;i++)if(Math.abs(a[i][j])>Math.abs(a[k][j]))k=i
  if(Math.abs(a[k][j])<1e-10)throw Error('Duplicate or degenerate landmarks')
  const pivot=a[k];a[k]=a[j];a[j]=pivot
  const scale=pivot[j]
  for(let l=j;l<pivot.length;l++)pivot[l]/=scale
  for(let i=0;i<a.length;i++)if(i!==j){
   const w=a[i][j]
   for(let l=j;l<pivot.length;l++)a[i][l]-=w*pivot[l]
  }
 }
 return (x,y)=>{
  let u=0,v=0
  for(let i=0;i<a.length;i++){
   const w=i<n?kernel(x-pins[i][0],y-pins[i][1]):i===n?1:i===n+1?x:y
   u+=w*a[i][n+3];v+=w*a[i][n+4]
  }
  return [u,v]
 }
}

// Each row gives the hm08 blend, then the photographed half-width in
// pixels at 0, 40, 65, 84 and 95 percent of the eye-to-chin distance.
// The last values set bridge projection and chin depth in mm. A single
// frontal picture constrains width and height but leaves depth ambiguous.
const shapes={
 Edmond:   [[1],[208,195,180,130,73],-4,2],
 Angel:    [[.61,.14,.25],[195,178,165,116,68],-4,3],
 Sparks:   [[.57,.43],[196,180,165,114,64],-3,1],
 Tolwyn:   [[0,0,0,0,0,0,1],[228,220,207,177,114],-3,6],
 Spirit:   [[.06,.94],[211,197,173,116,68],-1,2],
 Stingray: [[0,0,0,.69,.15,0,.16],[210,202,198,144,82],-2,4],
 Jazz:     [[0,0,0,.73,.27],[192,188,171,122,75],-3,2],
 Shadow:   [[.89,.11],[198,185,173,131,72],-5,1],
 Doomsday: [[0,0,0,.11,.41,.48],[225,222,215,172,111],-1,5],
 Downtown: [[0,0,0,.13,.09,.78],[205,186,165,119,67],-3,2],
 Maverick: [[0,0,0,.95,.05],[215,210,198,147,86],-2,5],
 Park:     [[0,0,0,.1,.9],[193,184,167,119,68],-1,2],
 Costa:    [[.5,.4,.1],[178,166,153,110,66],-2,1],
 Iqbal:    [[0,0,0,.32,.28,.4],[198,191,182,134,76],-2,3],
 Shaw:     [[0,0,0,.35,.1,0,.55],[201,187,172,128,80],-1,4]
}

const clamp=x=>Math.min(1,Math.max(0,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const bell=(x,w)=>Math.exp(-((x/w)**2))
function blend(piece,mix){
 const out=new Float64Array(source[piece+'/0'].length/2)
 mix.forEach((weight,k)=>{
  if(!weight)return
  const p=new Int16Array(source[piece+'/'+k].buffer)
  for(let i=0;i<out.length;i++)out[i]+=p[i]*weight/100
 })
 return out
}

function register(name,person,key,w,h){
 const [mix,widths,bridge,chin]=shapes[name]
 const {left:L,right:R,nose:N,mouth:M,chin:C}=person
 const eye=(L[3]+R[3]+L[5]+R[5])/4,cx=(L[2]+R[2])/2
 const drop=C[1]-eye
 // Balance adult eye spacing and face length within the helmet envelope.
 const mm=.55*62/(R[2]-L[2])+.45*110/drop
 const rest=blend('face',mix)
 const eyeY=(rest[2*3+1]+rest[1186*3+1])/2
 const chinY=rest[1135*3+1]
 const level=Math.min(104,Math.max(92,drop*mm-13))
 const yPhoto=p=>level-(p-eye)*mm
 const pins=[]
 const pin=(x,y,X,Y)=>{
  pins.push([x,y,X-x,Y-y])
  if(x>0)pins.push([-x,y,x-X,Y-y])
 }
 const at=(i,X,Y)=>pin(rest[3*i],rest[3*i+1],X,Y)
 const spacing=(R[2]-L[2])*mm/2
 const lid=(L[5]+R[5]-L[3]-R[3])*mm/4
 at(2,spacing,level+lid)
 at(1186,spacing,level-lid)
 at(78,(R[4]-L[4])*mm/2,level-lid*.68)
 at(1201,(R[0]-L[0])*mm/2,yPhoto((L[1]+R[1])/2))
 at(147,0,level+8)
 at(226,spacing+3,level+19)
 at(410,N[2]*mm,yPhoto(N[1]))
 at(326,0,yPhoto(N[1]+12))
 at(354,0,yPhoto(N[1]-23))
 at(398,0,yPhoto(M[2]))
 at(701,0,yPhoto(M[1]))
 at(731,0,yPhoto(M[3]))
 at(473,M[4]*mm,yPhoto(M[1]+M[5]))
 at(1135,0,yPhoto(C[1])+3)
 // Measure the actual outer contour on the blended head. Exclude ears
 // and the back of the neck when matching cheek and jaw silhouettes.
 const rows=[0,.4,.65,.84,.95]
 rows.forEach((f,j)=>{
  const y=eyeY+(chinY-eyeY)*f
  let half=0
  for(let i=0;i<rest.length;i+=3){
   if(rest[i+2]>-17-24*f*f)continue
   half=Math.max(half,Math.abs(rest[i])-.9*Math.abs(y-rest[i+1]))
  }
  pin(half,y,widths[j]*mm,level-drop*mm*f)
 })
 pin(0,142,0,level+48)
 pin(63,142,widths[0]*mm*.94,level+48)
 pin(0,198,0,198)
 pin(85,70,85,70)
 const warp=fit(pins)
 const spread=({Tolwyn:10,Shaw:4,Doomsday:6,Costa:-6,Spirit:-3})[name]||0
 const skin=new Uint16Array(rest.length)
 for(const piece of ['face','blink','low-poly','eyelashes01','lashBlink']){
  const p=piece==='face'?rest:blend(piece,mix)
  const out=new Int16Array(p.length)
  for(let i=0;i<p.length;i+=3){
   const x=p[i],y=p[i+1],z=p[i+2]
   const [dx,dy]=warp(x,y)
   const face=smooth((-z+12)/35)*(1-smooth((y-142)/52))
   // The cut edge of the source mesh rises at the nape. Extend it
   // inside the uniform so side and rear views clear the collar.
   const nape=smooth((z-6)/30)*smooth((35-y)/38)
   const neck=Math.max(smooth((-y-2)/28)*smooth((z+54)/32),nape)
   const amount=face*(1-neck)
   // Fit the ears separately, behind the temple contour. In particular
   // the wider commander's jaw otherwise hides most of both ear lobes.
   const ear=smooth((z+17)/20)*smooth((Math.abs(x)-65)/14)*bell(y-75,44)
   const X=(x+dx*amount)*(1-.09*neck)+ear*spread*Math.sign(x)
   let Y=y+dy*amount-23*neck-12*nape-ear*(name==='Tolwyn'?14:3)
   if(name==='Tolwyn')Y+=ear*.27*(y-75)
   // Keep the underside of the jaw above the collar, including the
   // neck transition on rigs whose lowest chin point is set farther back.
   const floor=level-drop*mm+(name==='Tolwyn'?.006:.009)*X*X
   Y+=Math.max(0,floor-Y)*smooth((-z-32)/19)
   const moustache=name==='Tolwyn'?3.4*bell(Y-yPhoto(M[1])-13+.012*X*X,7)*bell(X,32):0
   const Z=z-(5+.18*z)*neck-amount*(moustache+bridge*bell(x,15)*bell(y-59,20)
    +chin*bell(x,29)*bell(y+4,18)+2*bell(Math.abs(x)-43,19)*bell(y-60,24))
   if(!(Math.max(Math.abs(X),Math.abs(Y),Math.abs(Z))<327.67))throw Error(name+' has invalid '+piece+' coordinates')
   out[i]=Math.round(X*100);out[i+1]=Math.round(Y*100);out[i+2]=Math.round(Z*100)
   if(piece!=='face')continue
   // Project once on the rest pose. The same coordinates then move with
   // the mesh, even during a blink. Follow small centreline asymmetries.
   const mid=cx+(N[0]-cx)*smooth((level-Y)/39)+(M[0]-N[0])*smooth((yPhoto(N[1])-Y)/23)
   const u=mid-X/mm,v=eye+(level-Y)/mm
   const side=Math.abs(X)
   const fraction=clamp((level-Y)/(drop*mm))
   let j=0
   while(j<rows.length-2&&fraction>rows[j+1])j++
   const t=clamp((fraction-rows[j])/(rows[j+1]-rows[j]))
   const border=(widths[j]*(1-t)+widths[j+1]*t)*mm
   const weight=smooth((-z-17)/35)*smooth((border-side-3)/12)*
    smooth((Y-yPhoto(C[1])+1)/11)*smooth((level+eye%627*mm-Y)/10)
   skin[i]=Math.round(65535*clamp(u/w))
   skin[i+1]=Math.round(65535*clamp(1-v/h))
   skin[i+2]=Math.round(65535*weight)
  }
  packed['mesh/'+name+'/'+piece]=new Uint8Array(out.buffer)
 }
 packed[key+'/'+name]=new Uint8Array(skin.buffer)
 dimensions[name]={key,cx,eye,mm,eyeHeight:level,lipHeight:yPhoto(M[1]),mouthWidth:M[4]*mm,
  lift:-M[5]*mm,skin:mix.indexOf(Math.max(...mix))}
}

function atlas(key,people){
 const file='portraits/'+key+'.png'
 const [w,h]=execFileSync('magick',['identify','-format','%w %h',file],{encoding:'utf8'}).split(' ').map(Number)
 if(w!==1254||h!==1254)throw Error(file+' needs a 2 by 2 sheet of 627px portraits')
 packed[key+'.webp']=execFileSync('magick',[file,'-strip','-quality','96','webp:-'],{maxBuffer:8000000})
 for(const [name,person] of Object.entries(people))register(name,person,key,w,h)
}

// nose = centre, nostril line, half-spacing. mouth = centre, seam,
// upper and lower boundaries, half-width and corner drop.
atlas('command',{
 Edmond:{left:[177,266,226,251,272,283],right:[463,265,414,250,367,282],
  nose:[322,398,27],mouth:[323,472,451,506,79,-4],chin:[322,601]},
 Angel:{left:[796,266,845,253,890,280],right:[1075,265,1028,253,985,280],
  nose:[939,395,27],mouth:[941,472,450,506,70,-1],chin:[937,595]},
 Sparks:{left:[190,899,235,885,281,911],right:[466,899,422,885,376,912],
  nose:[331,1022,26],mouth:[330,1099,1077,1133,74,1],chin:[328,1219]},
 Tolwyn:{left:[811,886,862,869,909,891],right:[1101,887,1054,868,1007,891],
  nose:[964,1001,38],mouth:[958,1101,1078,1132,87,3],chin:[951,1251]}
})
atlas('flight',{
 Spirit:{left:[182,262,229,245,273,277],right:[463,261,418,245,377,276],
  nose:[325,403,28],mouth:[326,488,461,518,73,-2],chin:[325,612]},
 Stingray:{left:[810,250,858,236,903,262],right:[1094,250,1050,236,1005,262],
  nose:[955,382,32],mouth:[957,469,451,497,84,5],chin:[954,616]},
 Jazz:{left:[177,861,218,849,266,875],right:[462,861,415,849,370,875],
  nose:[320,1017,34],mouth:[320,1098,1081,1131,81,-7],chin:[320,1227]},
 Shadow:{left:[803,873,851,856,896,888],right:[1092,875,1044,858,996,891],
  nose:[950,1007,30],mouth:[951,1095,1072,1126,78,-1],chin:[950,1223]}
})
atlas('wing',{
 Doomsday:{left:[196,224,240,209,287,233],right:[470,223,422,206,380,231],
  nose:[335,333,37],mouth:[334,421,394,449,95,11],chin:[331,587]},
 Downtown:{left:[803,222,849,202,895,230],right:[1094,222,1051,204,1003,231],
  nose:[951,342,36],mouth:[951,434,404,468,81,3],chin:[948,581]},
 Maverick:{left:[182,858,231,842,280,866],right:[479,858,432,839,386,864],
  nose:[334,991,32],mouth:[335,1080,1057,1109,80,2],chin:[328,1237]}
})
atlas('watch',{
 Park:{left:[186,253,230,242,268,266],right:[443,251,402,241,363,264],
  nose:[318,383,28],mouth:[319,465,440,498,71,-2],chin:[318,587]},
 Costa:{left:[811,270,853,253,899,283],right:[1080,271,1034,252,991,283],
  nose:[950,405,28],mouth:[950,473,453,506,75,-10],chin:[947,587]},
 Iqbal:{left:[180,865,227,852,271,873],right:[458,869,415,854,369,876],
  nose:[321,995,42],mouth:[321,1087,1057,1126,82,-1],chin:[321,1233]},
 Shaw:{left:[813,876,856,863,902,887],right:[1082,877,1038,863,994,887],
  nose:[950,1008,36],mouth:[951,1092,1077,1117,83,-2],chin:[952,1223]}
})
packed['dimensions.json']=Buffer.from(JSON.stringify(dimensions))
fs.writeFileSync('Portraits.bin',zipSync(packed,{mtime:new Date(2020,0,1)}))
