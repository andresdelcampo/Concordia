import {vistas} from './vistas.js'
import * as T from 'three'
export function heavens(renderer,scene,random){
 const noise=new T.DataTexture(Uint8Array.from({length:512*512},()=>random()*256),512,512,T.RedFormat)
 noise.magFilter=noise.minFilter=T.LinearFilter
 noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.needsUpdate=true
 const world=new T.Scene()
 const uniforms={tex:{value:noise},kind:{value:0},seed:{value:0},rings:{value:false},
  cloudColor:{value:new T.Color()},dust:{value:new T.Color()},ground:{value:new T.Color()},air:{value:new T.Color()},
  primary:{value:new T.Vector3()},moon:{value:new T.Vector3()},axis:{value:new T.Vector3()},source:{value:new T.Vector3()}}
 const dome=new T.Mesh(new T.SphereGeometry(3,48,32),new T.ShaderMaterial({
 side:T.BackSide,uniforms,
 vertexShader:`varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 dir;uniform sampler2D tex;
 uniform int kind;
 uniform bool rings;
 uniform float seed;
 uniform vec3 cloudColor,dust,ground,air,primary,moon,axis,source;
 float n(vec2 p){return texture2D(tex,p/512.).r;}
 float fb(vec2 p){float a=.52,v=0.;for(int i=0;i<8;i++){v+=a*n(p);p=mat2(1.63,1.21,-1.21,1.63)*p+13.;a*=.51;}return v;}
 float terrain(vec3 p){
  return .55*fb(p.xy+p.z*.47+seed)+.45*fb(p.zy-p.x*.69-seed);
 }
 vec3 stellar(vec3 d,vec3 sun,vec3 tint){
  float r=length(d-sun);
  return tint*(.27*exp(-r*6.)+.94*exp(-r*30.)+3.*exp(-r*r*1800.));
 }
 vec3 vista(vec3 d){
  // Sample on the unit sphere to keep the six faces continuous.
  vec3 p=d*3.1+seed;
  float fold=terrain(p);
  float veil=terrain(p*2.7+fold*4.);
  float lane=dot(d,normalize(vec3(.32*sin(seed),1.,.46*cos(seed))))+.13+.64*(fold-.5);
  float band=exp(-abs(lane)*4.5);
  float strands=fb(vec2(lane*13.,veil*6.)+fold*5.);
  float gas=band*pow(max(0.,veil-.18),2.)*(.25+strands*2.8);
  vec3 col=vec3(.001,.002,.006)+gas*mix(cloudColor,dust,smoothstep(.35,.68,fold));
  col*=.18+.82*smoothstep(.28,.55,strands);
  col+=stellar(d,source,mix(dust,vec3(1.),.54));
  if(mod(seed,3.)<.5)col+=stellar(d,normalize(source+vec3(.08,-.053,.03)),air)*.47;
  float t=dot(d,primary),r=length(d*t-primary);
  if(t>0.){
   float glow=exp(-max(0.,r-1.)*47.);
   col+=air*(glow*.52+.06*exp(-max(0.,r-1.)*7.));
   if(r<1.){
    vec3 normal=normalize(d*(t-sqrt(1.-r*r))-primary);
    float lat=dot(normal,axis);
    float light=max(0.,dot(normal,source));
    float flow=terrain(normal*4.);
    float detail=terrain(normal*22.+flow*2.);
    float height=.72*flow+.28*detail;
    vec3 base=ground*(.16+1.55*smoothstep(.27,.69,height));
    vec3 emission=vec3(0.);
    if(kind==1){
     base=mix(base,vec3(.95,.79,.64),.54*smoothstep(.56,.72,detail));
    }else if(kind==2){
     vec3 sea=mix(vec3(.003,.031,.13),air*.55,smoothstep(.38,.51,height));
     base=mix(sea,base,smoothstep(.505,.515,height));
     float clouds=terrain(normal*10.+vec3(flow,lat*2.,detail)*3.);
     base=mix(base,vec3(.96,.98,1.),smoothstep(.48,.65,clouds));
    }else if(kind==3){
     float bands=fb(vec2(flow*2.,lat*66.+flow*5.+detail*2.));
     base=mix(ground*.11,ground*1.35,smoothstep(.25,.68,bands));
     base=mix(base,vec3(.94,.89,.79),smoothstep(.56,.73,bands)*.74);
    }else if(kind==4){
     float cracks=abs(flow+.22*detail-.6);
     emission=vec3(1.,.085,.008)*exp(-cracks*97.)*(.28+2.*smoothstep(.42,.64,detail));
     base*=.32;
    }else{
     float ice=smoothstep(.365,.575,height);
     base=mix(air*.09,ground,ice)*(.55+detail);
     base+=vec3(.42)*smoothstep(.53,.71,detail);
    }
    col=vec3(.002,.003,.008)+base*(.028+light*1.35)+emission+air*pow(r,15.)*(.31+light);
   }
   if(rings){
    float rt=dot(primary,axis)/dot(d,axis),radius=length(rt*d-primary);
    if(rt>0.&&radius>1.17&&radius<2.12&&(r>=1.||rt<t)){
     float grain=.14+.36*n(vec2(120.*radius,1.))+.18*n(vec2(541.*radius,2.));
     float density=smoothstep(1.17,1.38,radius)*(1.-smoothstep(1.91,2.12,radius));
     if(abs(radius-1.72)<.028||abs(radius-1.36)<.009)density*=.08;
     col=mix(col,mix(ground,vec3(.88),.45)*grain,density*.88);
    }
   }
  }
  float mt=dot(d,moon),mr=length(d*mt-moon);
  if(mt>0.&&mr<1.){
   vec3 norm=normalize(d*(mt-sqrt(1.-mr*mr))-moon);
   float craters=terrain(norm*8.);
   float sunlight=max(0.,dot(norm,source));
   float bounce=max(0.,dot(norm,normalize(primary)));
   vec3 stone=mix(ground,vec3(.62),.69)*(.18+craters);
   col=vec3(.004,.006,.013)+stone*(sunlight*1.6+.045)+air*(.045*bounce+.22*pow(mr,21.));
  }
  return col;
 }
 void main(){
 if(kind!=0){gl_FragColor=vec4(vista(normalize(dir)),1.);return;}
 vec3 d=normalize(dir),sun=normalize(vec3(.05,.24,-1.));
 vec2 uv=vec2(d.x+d.z*.48,d.y+d.x*.35-d.z*.22)*4.;
 float gas=fb(uv*2.+3.*fb(uv*1.6));
 float cloud=pow(max(0.,gas-.28),2.)*smoothstep(.85,0.,abs(d.y+.23*d.z-.24*d.x+.11));
 vec3 col=vec3(.001,.002,.006)+cloud*mix(vec3(.06,.27,.54),vec3(.53,.19,.16),smoothstep(-.8,.7,d.x));
 float glare=max(0.,dot(d,sun));
 col+=vec3(1.,.61,.32)*(.15*pow(glare,24.)+.7*pow(glare,250.)+3.*pow(glare,3000.));
 vec3 center=normalize(vec3(-.968,-.135,-.21))*3.4;
 float t=dot(d,center),r=length(d*t-center);
 vec3 pole=normalize(vec3(-.12,1.,.31));
 float rt=dot(center,pole)/dot(d,pole);
 float ring=length(rt*d-center);
 if(t>0.){
 col+=vec3(.12,.48,1.)*exp(-max(0.,r-1.)*42.)*.52;
 if(r<1.){
 vec3 norm=normalize(d*(t-sqrt(1.-r*r))-center);
 float lat=dot(norm,pole);
 vec2 p=vec2(dot(norm,vec3(.4,.1,1.))*3.,lat*11.);
 float flow=fb(p*2.);
 float bands=fb(vec2(p.x*.48,lat*74.+flow*5.));
 vec3 base=mix(vec3(.023,.078,.17),vec3(.62,.85,.97),smoothstep(.23,.82,bands*.76+flow*.24));
 float light=max(0.,dot(norm,sun));
 col=vec3(.003,.008,.021)+base*(.04+light*1.3)+vec3(.19,.62,1.)*pow(r,12.)*(.25+light);
 }
 }
 if(rt>0.&&ring>1.18&&ring<2.1&&(r>=1.||rt<t)){
 float grain=.14+.36*n(vec2(120.*ring,1.))+.18*n(vec2(541.*ring,2.));
 float opacity=smoothstep(1.18,1.45,ring)*(1.-smoothstep(1.93,2.1,ring))*(ring>1.74&&ring<1.79?.08:1.);
 col=mix(col,vec3(.51,.65,.79)*grain,opacity*.72);
 }
 gl_FragColor=vec4(col,1.);
 }`}))
 world.add(dome)
 const target=new T.WebGLCubeRenderTarget(1024,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const camera=new T.CubeCamera(.1,10,target)
 scene.background=target.texture
 scene.backgroundIntensity=.54
 const probe=new T.WebGLCubeRenderTarget(128),probeCamera=new T.CubeCamera(.1,10,probe)
 const filter=new T.PMREMGenerator(renderer)
 let reflection,current=-1
 scene.environmentIntensity=1.35
 const stars=new T.Group(),catalog=[]
 let starSeed=4751
 const starRandom=()=>((starSeed=Math.imul(starSeed,1664525)+1013904223>>>0)/4294967296)
 for(let j=0;j<3;j++){
 const v=[]
 for(let i=0;i<15000/(1+j*6);i++){
  const y=starRandom()*2-1,angle=starRandom()*Math.PI*2,r=Math.sqrt(1-y*y)
  v.push(new T.Vector3(r*Math.cos(angle),y,r*Math.sin(angle)))
 }
 catalog.push(v)
 stars.add(new T.Points(new T.BufferGeometry(),new T.PointsMaterial({color:[0x526278,0xafaba3,0xafc7dc][j],size:[1,1.2,1.6][j],sizeAttenuation:false})))
 }
 scene.add(stars)
 function select(system){
  const style=vistas[system],id=style.seed
  if(current===id)return
  current=id
  const index=id%3,u=uniforms
  u.kind.value=['classic','rock','ocean','gas','lava','ice'].indexOf(style.surface)
  u.seed.value=id;u.rings.value=style.rings
  for(const [key,color] of Object.entries({cloudColor:style.cloud,dust:style.dust,ground:style.ground,air:style.air}))u[key].value.setHex(color)
  const primary=u.primary.value,moon=u.moon.value
  const flip=index===1||index===0&&id%6===3
  if(id===0)primary.set(-.968,-.135,-.21).normalize().multiplyScalar(3.4)
  else primary.set(flip?-.44:-.97,-.08+.085*Math.sin(id),flip?-.89:-.24).normalize().multiplyScalar([3.95,3.15,4.7][index])
  const angle=(flip?1.17:.51)+.14*Math.sin(id*4.3)
  moon.set(-Math.sin(angle),-.045+.068*Math.cos(id),-Math.cos(angle)).normalize().multiplyScalar(13+id%5*2)
  u.source.value.set(flip?-.97:.49,.36+.25*Math.sin(id),flip?.48:-1).normalize()
  u.axis.value.set(.31*Math.sin(id),1.,.38*Math.cos(id)).normalize()
  camera.update(renderer,world)
  probeCamera.update(renderer,world)
  reflection=filter.fromCubemap(probe.texture,reflection)
  scene.environment=reflection.texture
  // Reuse the point buffers and suppress foreground stars on both silhouettes.
  stars.children.forEach(({geometry},i)=>{
   const points=catalog[i],positions=geometry.attributes.position??new T.BufferAttribute(new Float32Array(points.length*3),3)
   const edge=Math.sqrt(primary.lengthSq()-1),moonEdge=Math.sqrt(moon.lengthSq()-1)
   let count=0
   for(const p of points)if(p.dot(primary)<edge&&(!id||p.dot(moon)<moonEdge))
    positions.setXYZ(count++,p.x*22000,p.y*22000,p.z*22000)
   positions.needsUpdate=true
   geometry.setAttribute('position',positions);geometry.setDrawRange(0,count)
   geometry.boundingSphere=new T.Sphere(new T.Vector3(),22000)
  })
 }
 return {stars,select}
}
