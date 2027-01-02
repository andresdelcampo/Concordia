import * as T from 'three'
import {unzlibSync} from 'three/addons/libs/fflate.module.js'
import {platingTexture} from './surfaces.js'

// Origin's own Wing Commander II models (see tools/pack-transports.py). Their 1991 textures
// were redrawn at 8x with a height map, and the hulls carry smoothing-group
// normals with extra polygons where they curve.
const unpacked=new WeakMap()
export function unpackWC2(bytes){
 if(!unpacked.has(bytes))unpacked.set(bytes,read(bytes))
 return unpacked.get(bytes)
}
function read(bytes){
 const file=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 let i=0
 const block=()=>{const n=file.getUint32(i,true),b=bytes.subarray(i+4,i+4+n);i+=4+n;return b}
 const {models}=JSON.parse(new TextDecoder().decode(block()))
 const raw=unzlibSync(block()),loader=new T.TextureLoader(),maps=[]
 while(i<bytes.length){
  const data=block(),type=data[0]===0xff?'image/jpeg':'image/png'
  const url=URL.createObjectURL(new Blob([data],{type}))
  const release=()=>URL.revokeObjectURL(url)
  const map=loader.load(url,release,undefined,release)
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8
  maps.push(map)
 }
 let at=0
 const take=(Type,n)=>{const a=new Type(raw.buffer.slice(raw.byteOffset+at,raw.byteOffset+at+n*Type.BYTES_PER_ELEMENT));at+=n*Type.BYTES_PER_ELEMENT;return a}
 return Object.fromEntries(models.map(m=>{
  const q=take(Int16Array,m.vertices*3),pos=new Float32Array(q.length)
  for(let k=0;k<q.length;k++)pos[k]=q[k]*m.quantum
  const normal=take(Int8Array,m.vertices*3)
  const uv=take(Float32Array,m.vertices*2),geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.BufferAttribute(normal,3,true))
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  const index=new Uint32Array(m.parts.reduce((n,[,count])=>n+count,0));let first=0
  for(const [mat,count] of m.parts){index.set(take(Uint32Array,count),first);geo.addGroup(first,count,mat);first+=count}
  geo.setIndex(new T.BufferAttribute(index,1))
  const scale=m.size[2]
  // Every hull surface takes Concordia's plating, projected in hull space, and
  // the 1991 panel art is softened into tone changes rather than hard outlines.
  const tile=.45*m.size[2]
  const materials=m.materials.map(({name,color,map,bump,lit,glow})=>{
   if(m.name==='clydesdale'&&name==='TRANSBDG')return transportBridge(tile)
   const tint=new T.Color().setRGB(...color.map(c=>c/255),T.SRGBColorSpace)
   if(maps[map])maps[map].colorSpace=T.SRGBColorSpace
   const plated=!glow&&Math.max(...color,map>=0?255:0)>40
   const material=new T.MeshStandardMaterial({
    color:map>=0?0xffffff:tint,map:maps[map]??null,
    bumpMap:plated?platingTexture():null,bumpScale:1.3,
    emissive:glow?tint:lit>=0?new T.Color(1,.72,.4):0x000000,emissiveMap:maps[lit]??null,emissiveIntensity:lit>=0?.45:1,
    roughness:.6,metalness:.36,side:T.DoubleSide})
   if(!plated)return material
   plate(material,tile,maps[bump],map>=0,m.livery??true,canopies.has(name))
   material.name=name
   return material
  })
  const detail=detailMeshes(take(Float32Array,(m.detail??0)*16),tile,m.name,m.livery)
  return [m.name,{geo,materials,detail,length:scale,size:m.size,quantum:m.quantum,engines:m.engines??[]}]
 }))
}

// Surface parts laid over the flat hull faces by the packer: layered plates,
// recessed machinery, ribs, masts and window rows, built as chamfered boxes like
// Concordia's own detailing (surfaces.js) and baked into two draw calls.
const PLATE=0,RECESS=1,BOX=2,RIB=3,WINDOW=4,MAST=5,DISC=6
function detailMeshes(data,tile,model,livery){
 const n=data.length/16
 if(!n)return []
 const solid={pos:[],col:[]},lit={pos:[],col:[]}
 const c=new T.Vector3(),nr=new T.Vector3(),t=new T.Vector3(),b=new T.Vector3(),v=new T.Vector3()
 const lin=x=>Math.pow(x,2.2)
 for(let i=0;i<n;i++){
  const d=data.subarray(i*16,i*16+16),kind=d[15]
  // Keep the packer's random machinery off the Clydesdale windscreens.
  if(model==='clydesdale'){
   if(Math.abs(d[0]+1.76)<30&&d[1]>94&&d[1]<105&&d[2]>-233&&d[2]<-164)continue
   // Leave the number clear of vents and panels, including their corners.
   const reach=Math.hypot(d[9],d[10])*.5
   const angle=Math.atan2(d[1]-19,Math.abs(d[0]+1.5))
   if(Math.abs(d[2]+232)<20+reach&&Math.abs(angle-.62)*73<13+reach)continue
  }
  c.set(d[0],d[1],d[2]);nr.set(d[3],d[4],d[5]);t.set(d[6],d[7],d[8]);b.crossVectors(nr,t)
  const w=d[9],l=d[10],h=d[11]
  let r=lin(d[12]),g=lin(d[13]),bl=lin(d[14])
  if(kind!==WINDOW&&!livery){
   // The same grade the hull shader gives the 1991 palette.
   const green=Math.min(1,Math.max(0,(g-Math.max(r,bl))*5)),grey=.3*r+.59*g+.11*bl
   const dr=(r*.75+grey*.25)*.82,dg=(g*.75+grey*.25)*.84,db=(bl*.75+grey*.25)*.9
   const gr=(r*.55+grey*.45)*.527,gg=(g*.55+grey*.45)*.85,gb=(bl*.55+grey*.45)*.357
   r=dr+(gr-dr)*green;g=dg+(gg-dg)*green;bl=db+(gb-db)*green
  }
  const out=kind===WINDOW?lit:solid
  // Generous rounded bevels and gentle side shading, like Concordia's plating.
  const round=kind===DISC,sides=round?10:4
  const edge=Math.min(w*.3,l*.3,h*.8),base=kind===RECESS?-h*.6:-h*.25
  const ring=(e,y)=>{
   const out=[]
   for(let k=0;k<sides;k++){
    if(round){const a=(k+.5)/sides*Math.PI*2;out.push([Math.cos(a)*(w/2-e),y,Math.sin(a)*(l/2-e)])}
    else out.push([[-1,-1],[1,-1],[1,1],[-1,1]][k].map((s,i)=>s*((i?l:w)/2-e)))
   }
   return round?out:out.map(([u,q])=>[u,y,q])
  }
  const low=ring(0,base),mid=ring(edge*.45,h-edge*.45),top=ring(edge,h)
  const face=(A,B,C,D,shade)=>{
   for(const p of [A,B,C,A,C,D]){
    v.copy(c).addScaledVector(t,p[0]).addScaledVector(b,p[2]).addScaledVector(nr,p[1])
    out.pos.push(v.x,v.y,v.z);out.col.push(r*shade,g*shade,bl*shade)
   }
  }
  for(let k=1;k<sides-1;k++)face(top[0],top[k],top[k+1],top[k+1],1)
  for(let k=0;k<sides;k++){
   const j=(k+1)%sides
   face(low[k],low[j],mid[j],mid[k],.86)
   face(mid[k],mid[j],top[j],top[k],1.04)
  }
 }
 const plated=material=>(plate(material,tile,null,false,livery??false),material)
 const mesh=({pos,col},material)=>{
  if(!pos.length)return null
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
  geo.computeVertexNormals()
  return {geo,material}
 }
 return [
  mesh(solid,plated(new T.MeshStandardMaterial({vertexColors:true,bumpMap:platingTexture(),bumpScale:1.3,metalness:.36,roughness:.6}))),
  mesh(lit,new T.MeshStandardMaterial({vertexColors:true,emissive:0xffb060,emissiveIntensity:.55,roughness:.5})),
 ].filter(Boolean)
}

// Concordia's plating as bump and wear, projected in hull space along each face's
// main axis, and the 1991 palette graded towards her green and slate.
const GRADE=`
 float grey=dot(c,vec3(.3,.59,.11));
 float green=clamp((c.g-max(c.r,c.b))*5.,0.,1.);
 c=mix(mix(c,vec3(grey),.25)*vec3(.82,.84,.9),mix(c,vec3(grey),.45)*vec3(.62,1.,.42)*.85,green);`
// Kilrathi paint keeps its WC2 colours, burnt down from the flat 1991 palette:
// ochre hull, blood red markings, slate metal. Canopy glass is dark and glossy.
const canopies=new Set(['SARCOK','DRKCOCK','JALTOP','GRKFUS'])
const KILRATHI=`
 float luma=dot(c,vec3(.3,.59,.11));
 c=mix(c,vec3(luma),.16);
 float blood=clamp((c.r-2.6*c.g)*3.,0.,1.);
 float metal=clamp((c.b-.72*c.r)*6.,0.,1.);
 c*=mix(mix(vec3(.98,.84,.74),vec3(.8,.76,.7),metal),vec3(.9,.7,.68),blood);`
function plate(material,tile,seams,mapped,grade=true,canopy=false){
 material.customProgramCacheKey=()=>`wc2 ${tile} ${!!seams} ${mapped} ${grade} ${canopy}`
 material.onBeforeCompile=shader=>{
  shader.uniforms.seams={value:seams??null}
  shader.vertexShader='varying vec3 hullPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhullPoint=position;')
  shader.fragmentShader='varying vec3 hullPoint;\nvec2 plateUv;\n'+(seams?'uniform sampler2D seams;\n':'')+shader.fragmentShader
   .replace('void main() {',`void main() {
    vec3 faceAxis=abs(normalize(cross(dFdx(hullPoint),dFdy(hullPoint))));
    plateUv=(faceAxis.x>faceAxis.y&&faceAxis.x>faceAxis.z?hullPoint.zy:faceAxis.y>faceAxis.z?hullPoint.xz:hullPoint.xy)/${tile.toFixed(2)};`)
   .replaceAll('vBumpMapUv','plateUv')
   .replace('#include <map_fragment>',mapped?`
    vec3 sharp=texture2D(map,vMapUv).rgb,broad=texture2D(map,vMapUv,3.).rgb;
    diffuseColor.rgb*=mix(broad,sharp,${grade==='kilrathi'?'.85':'.4'});
${canopy?'\n    float glass=1.-smoothstep(.02,.05,max(sharp.r,sharp.g));':''}`:'')
   .replace('#include <roughnessmap_fragment>',`
    vec3 armor=texture2D(bumpMap,plateUv).rgb;
    diffuseColor.rgb*=mix(vec3(.81),armor,.68);
    vec3 chips=texture2D(bumpMap,plateUv*4.77).rgb;
    diffuseColor.rgb*=.81+.45*chips;
    float roughnessFactor=roughness+.2*(1.-armor.r);
    ${seams?'roughnessFactor+=.25*(1.-smoothstep(.35,.6,texture2D(seams,vMapUv).r));':''}
    ${canopy?'roughnessFactor=mix(roughnessFactor,.12,glass);':''}
    vec3 c=diffuseColor.rgb;${grade==='kilrathi'?KILRATHI:grade?GRADE:''}
    diffuseColor.rgb=c;`)
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>'+(canopy?'\nnormal=normalize(mix(normal,nonPerturbedNormal,glass));':''))
 }
}

// The old bridge bitmap bakes its windows into the paint. Project new frames
// in model space so the panes continue across the mirrored UV seam.
function transportBridge(tile){
 const material=new T.MeshStandardMaterial({color:0x85805f,side:T.DoubleSide,
  bumpMap:platingTexture(),bumpScale:1.3,roughness:.6,metalness:.36})
 plate(material,tile,null,false)
 const plating=material.onBeforeCompile
 material.customProgramCacheKey=()=>`transport bridge ${tile}`
 material.onBeforeCompile=shader=>{
  plating(shader)
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   // Follow the elliptical nose, then run straight down either side.
   float beam=abs(hullPoint.x+1.76), aft=hullPoint.z+194.63;
   float run=14.*atan(beam*1.35,max(.001,-aft))+max(0.,aft);
   float height=hullPoint.y-100., row=abs(height);
   float edge=max(row-3.45,run-42.);
   float aa=max(.02,.5*fwidth(edge));
   float frame=1.-smoothstep(-aa,aa,edge);
   float lip=1.-smoothstep(.42-aa,.42+aa,edge);
   vec3 shell=outgoingLight;
   outgoingLight=mix(shell,shell*.42,lip);
   outgoingLight=mix(outgoingLight,shell*.12+vec3(.006,.009,.014),frame);
   float dx=abs(mod(run+3.75,7.5)-3.75);
   float pane=max(row-2.45,max(dx-3.05,(dx+row-4.9)*.707));
   float blur=max(.03,.5*(fwidth(run)+fwidth(row)));
   // A narrow metal reveal catches light along the sill under the glass.
   float rim=1.-smoothstep(.32-blur,.32+blur,pane);
   outgoingLight=mix(outgoingLight,shell*(.44-.13*height),rim*frame);
   float glass=1.-smoothstep(-blur,blur,pane);
   float bay=floor((run+3.75)/7.5);
   float u=run-7.5*bay;
   float facing=min(1.,abs(dot(normalize(vViewPosition),normalize(vNormal))));
   float reflection=pow(1.-facing,3.);
   vec3 light=vec3(.025,.051,.073)+vec3(.18,.26,.34)*reflection;
   // Warm interior light behind smoked glass, shaded by the roof overhang.
   float cabin=(.72+.18*cos(2.4*bay))*(1.-smoothstep(-1.6,2.4,height));
   light+=vec3(.37,.21,.085)*cabin;
   // Low instrument coamings and small display lights behind the glazing.
   float consoleX=u+1.3*sin(3.7*bay);
   float consoleY=height+1.25+.32*cos(bay*4.);
   float desk=max(consoleY,abs(consoleX)-1.45+.3*consoleY);
   light=mix(light,vec3(.018,.026,.034),1.-smoothstep(-blur,blur,desk));
   float display=max(abs(consoleY+.33)-.09,abs(consoleX+.42)-.54);
   light+=vec3(.08,.31,.38)*(1.-smoothstep(-blur,blur,display));
   float glint=height-.22*u+1.6*facing-.8;
   light+=vec3(.055,.085,.12)*exp(-5.*glint*glint);
   light*=.52+.48*(1.-smoothstep(-.45,.05,pane));
   outgoingLight=mix(outgoingLight,light,glass*frame);
   #include <opaque_fragment>`)
 }
 return material
}

// Only the forward shell varies between ships. Share the geometry and maps.
function numberedBow(base,number){
 const material=base.clone(),canvas=document.createElement('canvas')
 canvas.width=384;canvas.height=256
 const ink=canvas.getContext('2d')
 // TRANFRNT's 8 is an 8 by 10 pixel glyph with a narrower upper bowl.
 // Trace its outline in that grid and continue the same strokes for 2–5.
 ink.translate(16,28);ink.scale(20,20)
 ink.lineWidth=2;ink.lineJoin=ink.lineCap='round';ink.strokeStyle='white'
 const strokes={
  8:'M2 5V1H6V5H2L1 6V9H7V6L6 5',
  2:'M1 1H7V5H2L1 6V9H7',
  3:'M1 1H6V5L7 6V9H1M6 5H3',
  4:'M1 1V5H7M6 1V9',
  5:'M7 1H1V5H6L7 6V9H1'
 }
 for(const digit of String(number)){
  ink.stroke(new Path2D(strokes[digit]))
  ink.translate(9.6,0)
 }
 const digits=new T.CanvasTexture(canvas)
 digits.anisotropy=8
 material.customProgramCacheKey=()=>base.customProgramCacheKey()+' registry'
 material.onBeforeCompile=shader=>{
  base.onBeforeCompile(shader)
  shader.uniforms.digits={value:digits}
  shader.fragmentShader='uniform sampler2D digits;\n'+shader.fragmentShader.replace(
   '#include <metalnessmap_fragment>',`
   // Extend the adjacent unmarked panel over the old baked digits.
   // Keep the hull-space plating and lighting continuous across the repair.
   vec2 texel=fract(vMapUv)*vec2(1248.,1016.);
   float offsetX=abs(texel.x-628.)-188.;
   float oldInk=max(abs(offsetX)-40.,abs(texel.y-744.)-112.);
   vec2 panelUv=vMapUv+vec2(sign(texel.x-628.)*(76.-.7*offsetX)/1248.,0.);
   vec3 panel=mix(texture2D(map,panelUv,3.).rgb,texture2D(map,panelUv).rgb,.4);
   diffuseColor.rgb=mix(panel,diffuseColor.rgb,smoothstep(5.,14.,oldInk));
   float x=hullPoint.x+1.5;
   float angle=atan(hullPoint.y-19.,abs(x));
   vec2 mark=vec2(-sign(x)*(hullPoint.z+232.)/40.,(angle-.62)*73./27.)+.5;
   float ink=texture2D(digits,mark).a;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.017,.022,.038),ink);
   #include <metalnessmap_fragment>`)
 }
 return material
}

// A mesh of one packed model, scaled so its length (bow to stern) is length.
export function wc2Mesh(model,length){
 const mesh=new T.Mesh(model.geo,model.materials)
 mesh.scale.setScalar(length/model.length);mesh.castShadow=mesh.receiveShadow=true
 for(const {geo,material} of model.detail){
  const part=new T.Mesh(geo,material);part.castShadow=part.receiveShadow=true;mesh.add(part)
 }
 return mesh
}

export function transportMesh(model,length,number){
 const mesh=wc2Mesh(model,length)
 mesh.material=model.materials.map(m=>m.name==='TRANFRNT'?numberedBow(m,number):m)
 return mesh
}
