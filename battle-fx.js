import * as T from 'three'

// Fire, smoke, bolts and sparks for battles, drawn by the graphics card.
//
// Nothing here feeds back into the simulation. Each effect in the battle state
// is turned once into particles that carry their own birth time, speed and
// drag, and the shaders work out the rest from the simulation clock. Pausing
// freezes a fireball, and time acceleration speeds it up.
//
// There are two layers. `glow` holds the thin, bright things (bolts, sparks,
// flashes) and is drawn with the ships. `gas` holds the soft volumes (fire and
// smoke) and is drawn by cinema.js at half size, with the finished depth of the
// scene, so that it fades softly where it meets a hull.

const vec=T.Vector3
let seed=9173
// Looks only: these numbers never reach the simulation.
const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
const between=(a,b)=>a+(b-a)*random()
function anywhere(out=new vec()){
 const z=2*random()-1,a=2*Math.PI*random(),r=Math.sqrt(1-z*z)
 return out.set(r*Math.cos(a),r*Math.sin(a),z)
}

// A ring of instances. New particles overwrite the oldest ones.
function ring(size,layout){
 const geometry=new T.InstancedBufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 geometry.setIndex([0,1,2,0,2,3])
 const fields=Object.entries(layout).map(([name,n])=>{
  const attribute=new T.InstancedBufferAttribute(new Float32Array(size*n),n)
  attribute.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute(name,attribute)
  return [attribute,n]
 })
 geometry.instanceCount=0
 let at=0,fresh=0,until=-1
 return {
  geometry,
  put(death,...values){
   const slot=at
   for(let i=0;i<fields.length;i++)fields[i][0].array.set(values[i],at*fields[i][1])
   at=(at+1)%size
   fresh=Math.min(size,fresh+1)
   geometry.instanceCount=Math.max(geometry.instanceCount,at||size)
   until=Math.max(until,death)
   return slot
  },
  // End one particle early: born, then the life it had.
  cut(slot,now){
   const [attribute]=fields[2],born=attribute.array[slot*4]
   if(born>now)return
   attribute.array[slot*4+1]=Math.min(attribute.array[slot*4+1],Math.max(1e-4,now-born))
   attribute.addUpdateRange(slot*4,4);attribute.needsUpdate=true
  },
  // Send what was added since the last frame.
  flush(now){
   if(fresh){
    for(const [attribute,n] of fields){
     const first=(at-fresh+size)%size
     if(first+fresh<=size)attribute.addUpdateRange(first*n,fresh*n)
     else{
      attribute.addUpdateRange(first*n,(size-first)*n)
      attribute.addUpdateRange(0,(first+fresh-size)*n)
     }
     attribute.needsUpdate=true
    }
    fresh=0
   }
   // Start over from the beginning whenever the ring has burnt out.
   if(now>until&&geometry.instanceCount){geometry.instanceCount=0;at=0}
   return geometry.instanceCount>0
  },
  clear(){geometry.instanceCount=0;at=0;fresh=0;until=-1}
 }
}

// ---------------------------------------------------------------- the fire
// A burning cloud, computed once as a film of 64 frames: ray marched through
// turbulent noise. Red holds its cover, green its heat, and blue and alpha the
// way its surface leans, which lets the sun light the smoke at run time.
const frames=8
const march=`precision highp sampler3D;
uniform sampler3D noise;uniform float t;
varying vec2 at;
float fbm(vec3 p){
 float v=0.,a=.5;
 for(int i=0;i<5;i++){v+=a*texture(noise,p).r;p=p*2.03+vec3(.17,.31,.07);a*=.5;}
 return v*1.03;
}
// How thick the cloud is at a point, and how hot.
vec2 cloud(vec3 p){
 float r=length(p),grown=.22+.62*(1.-exp(-t*5.5));
 // Lobes roll outwards and turn over as they go.
 vec3 q=p*.19/(.35+.65*grown);
 float a=t*.9*(1.-r);
 q.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xy;
 float big=texture(noise,q*.9+vec3(.3,.1,t*.05)).r;
 float n=fbm(q*1.7-normalize(p+1e-4)*t*.1+big*.08);
 float edge=grown-r+(big-.5)*(.5+.5*grown)*.95+(n-.5)*1.15*grown;
 // Later on it frays into wisps from within.
 float worn=smoothstep(.34,1.,t);
 float d=smoothstep(0.,.17,edge-worn*(.16+.75*n))*(1.-smoothstep(.86,1.,t));
 float heat=1.42-1.75*pow(t,.62)+(.5-n)*2.3*(.35+.65*t)+(.5-r/grown)*.55*(1.-t);
 return vec2(d,clamp(heat,0.,1.));
}
void main(){
 vec2 uv=at*2.-1.;
 float left=1.,cover=0.,heat=0.;vec2 lean=vec2(0.);
 if(dot(uv,uv)<1.){
  float deep=sqrt(1.-dot(uv,uv)),stride=2.*deep/STEPS;
  vec3 p=vec3(uv,deep-stride*.5);
  for(float i=0.;i<STEPS;i++){
   vec2 c=cloud(p);
   if(c.x>.002){
    float take=left*(1.-exp(-c.x*stride*9.));
    heat+=take*c.y;cover+=take;
    vec3 q=p*.19/(.35+.65*(.22+.62*(1.-exp(-t*5.5))))*1.7;
    float here=texture(noise,q).r;
    vec2 slope=vec2(texture(noise,q+vec3(.03,0.,0.)).r,texture(noise,q+vec3(0.,.03,0.)).r)-here;
    lean+=take*(p.xy*.9+slope*2.4);
    left-=take;
    if(left<.02)break;
   }
   p.z-=stride;
  }
 }
 heat/=max(cover,1e-4);lean/=max(cover,1e-4);
 gl_FragColor=vec4(cover,heat,clamp(lean*.5+.5,0.,1.));
}`
// Is there no graphics card at all?
export function software(renderer){
 const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
 return /swiftshader|llvmpipe|basic render/i.test(info?String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)):'')
}
function film(renderer){
 // Without a graphics card, a quarter of the detail has to do.
 const soft=software(renderer),tile=soft?96:256,n=32
 const data=new Uint8Array(n*n*n)
 for(let i=0;i<data.length;i++)data[i]=256*random()
 const noise=new T.Data3DTexture(data,n,n,n)
 noise.format=T.RedFormat;noise.minFilter=noise.magFilter=T.LinearFilter
 noise.wrapS=noise.wrapT=noise.wrapR=T.RepeatWrapping
 noise.unpackAlignment=1;noise.needsUpdate=true
 const target=new T.WebGLRenderTarget(tile*frames,tile*frames,{generateMipmaps:true,
  minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,depthBuffer:false})
 const uniforms={noise:{value:noise},t:{value:0}}
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,defines:{STEPS:soft?'20.':'48.'},
  depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:march}))
 const scene=new T.Scene().add(quad),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const before=renderer.getRenderTarget(),clear=renderer.autoClear
 renderer.autoClear=false
 for(let i=0;i<frames*frames;i++){
  uniforms.t.value=(i+.5)/(frames*frames)
  target.viewport.set(i%frames*tile,Math.floor(i/frames)*tile,tile,tile)
  target.texture.generateMipmaps=i===frames*frames-1
  renderer.setRenderTarget(target)
  renderer.render(scene,lens)
 }
 renderer.setRenderTarget(before);renderer.autoClear=clear
 quad.geometry.dispose();quad.material.dispose();noise.dispose()
 return target.texture
}

const path=`
 // Where a particle is: it slows down by its own drag.
 vec3 flown(vec3 from,vec3 speed,float age,float drag){
  return from+speed*(drag>.001?(1.-exp(-drag*age))/drag:age);
 }`
const gasVertex=`attribute vec3 from,speed;attribute vec4 span,look,tint;
// span: born, life, first size, last size. look: turn, spin, heat, drag.
uniform float now;
varying vec2 at;varying vec4 cel,skin;varying vec3 mood;varying float deep,wide;
varying vec2 turn;
${path}
void main(){
 float age=now-span.x,u=age/span.y;
 gl_Position=vec4(0.,0.,2.,1.);
 at=vec2(0.);cel=vec4(0.);skin=tint;mood=vec3(0.);deep=wide=1.;turn=vec2(1.,0.);
 if(age<0.||u>=1.)return;
 float size=mix(span.z,span.w,1.-exp(-3.2*u));
 vec4 eye=viewMatrix*vec4(flown(from,speed,age,look.w),1.);
 if(eye.z>-.3)return;
 float a=look.x+look.y*age;
 turn=vec2(cos(a),sin(a));
 vec2 corner=position.xy*size;
 eye.xy+=vec2(corner.x*turn.x-corner.y*turn.y,corner.x*turn.y+corner.y*turn.x);
 deep=-eye.z;wide=size;
 gl_Position=projectionMatrix*eye;
 // Cross-fade between neighbouring frames of the film.
 float f=7.+pow(u,.85)*56.,first=floor(f),second=min(63.,first+1.);
 vec2 uv=position.xy*.5+.5;
 cel=vec4((uv+vec2(mod(first,8.),floor(first/8.)))/8.,(uv+vec2(mod(second,8.),floor(second/8.)))/8.);
 mood=vec3(fract(f),look.z,u);
 at=position.xy;
}`
const gasFragment=`uniform sampler2D film,depth;uniform vec2 screen;uniform vec2 range;
uniform vec3 sun,sunlight,ambient;
varying vec2 at;varying vec4 cel,skin;varying vec3 mood;varying float deep,wide;varying vec2 turn;
// From cherry red through orange to a white heart, as in Wing Commander II.
vec3 flame(float h){
 vec3 c=mix(vec3(.46,.02,.004),vec3(1.,.17,.016),smoothstep(.05,.4,h));
 c=mix(c,vec3(1.,.47,.085),smoothstep(.34,.68,h));
 c=mix(c,vec3(1.,.83,.5),smoothstep(.66,1.,h));
 return c*(.04+7.5*h*h*h+.9*h);
}
void main(){
 vec4 s=mix(texture2D(film,cel.xy),texture2D(film,cel.zw),mood.x);
 float cover=s.r*skin.a;
 if(cover<.003)discard;
 // Fade where the cloud meets a hull, and right in front of the lens.
 float z=texture2D(depth,gl_FragCoord.xy/screen).r*2.-1.;
 float wall=2.*range.x*range.y/(range.y+range.x-z*(range.y-range.x));
 float round=sqrt(max(0.,1.-dot(at,at)));
 cover*=clamp((wall-deep+wide*.32*round)/(wide*.34),0.,1.)*clamp((deep-.4)/(wide*.55),0.,1.);
 if(cover<.003)discard;
 float heat=clamp(s.g*mood.y,0.,1.);
 vec2 lean=(s.ba-.5)*2.;
 vec3 n=vec3(lean.x*turn.x-lean.y*turn.y,lean.x*turn.y+lean.y*turn.x,0.);
 n.z=sqrt(max(.05,1.-dot(n.xy,n.xy)));
 float lit=pow(max(0.,dot(normalize(n),sun)*.6+.4),1.8);
 vec3 smoke=skin.rgb*(sunlight*lit+ambient);
 float burn=smoothstep(.02,.22,heat);
 // Thick soot swallows light; thin wisps let the stars through.
 vec3 c=smoke*(1.-.85*burn)+flame(heat)*burn;
 gl_FragColor=vec4(c*cover,cover*(1.-.35*heat));
}`

const glowVertex=`attribute vec3 from,speed;attribute vec4 span,look,tint;
// span: born, life, drag, length of the streak in seconds.
// look: width, kind, strength, how fast it fades. Kinds: 0 flash, 1 bolt, 2 spark, 3 shell.
uniform float now,pixel;
varying vec2 at;varying vec4 skin;varying vec3 mood;
${path}
void main(){
 float age=now-span.x,u=age/span.y,kind=look.y;
 gl_Position=vec4(0.,0.,2.,1.);at=vec2(0.);skin=vec4(0.);mood=vec3(0.);
 if(age<0.||u>=1.)return;
 float fade=pow(1.-u,look.w);
 skin=vec4(tint.rgb,look.z*fade);
 mood=vec3(kind,u,1.);
 at=position.xy;
 vec4 head=viewMatrix*vec4(flown(from,speed,age,span.z),1.);
 if(kind<.5||kind>2.5){
  if(head.z>-.3)return;
  float size=look.x*(kind>2.5?1.-pow(1.-u,2.4):.72+.28*u);
  head.xy+=position.xy*size;
  gl_Position=projectionMatrix*head;
  return;
 }
 vec4 tail=viewMatrix*vec4(flown(from,speed,max(0.,age-span.w),span.z),1.);
 // Keep both ends in front of the lens.
 if(head.z>-.3&&tail.z>-.3)return;
 if(head.z>-.3)head=mix(tail,head,(-.3-tail.z)/(head.z-tail.z));
 if(tail.z>-.3)tail=mix(head,tail,(-.3-head.z)/(tail.z-head.z));
 vec4 a=projectionMatrix*head,b=projectionMatrix*tail;
 float aspect=projectionMatrix[1][1]/projectionMatrix[0][0];
 vec2 along=(a.xy/a.w-b.xy/b.w)*vec2(aspect,1.);
 float seen=length(along);
 along=seen>1e-5?along/seen:vec2(0.,1.);
 vec2 across=vec2(-along.y,along.x);
 vec4 end=position.y>0.?head:tail;
 // Never thinner than a pixel or so: far rounds stay visible, only dimmer.
 float least=-end.z*pixel*(kind>1.5?1.1:2.6),width=max(look.x,least);
 skin.a*=mix(1.,look.x/width,kind>1.5?.75:.35);
 end.xy+=across*position.x*width+along*(position.y>0.?width:-width);
 mood.z=1.+seen*.5/max(1e-5,width*projectionMatrix[1][1]/-end.z);
 gl_Position=projectionMatrix*end;
}`
const glowFragment=`varying vec2 at;varying vec4 skin;varying vec3 mood;
void main(){
 float kind=mood.x,k;vec3 c=skin.rgb;
 if(kind<.5){
  float r=length(at);
  if(r>1.)discard;
  k=pow(1.-r,2.6)*.55+exp(-r*r*38.)*1.6;
  c=mix(c,vec3(1.),exp(-r*r*55.)*.8);
 }else if(kind>2.5){
  // A thin shell of glowing gas is brightest at its limb.
  float r=length(at);
  if(r>1.)discard;
  k=pow(r,7.)*smoothstep(1.,.93,r);
 }else{
  // A capsule: a white-hot core inside a coloured glow.
  float y=abs(at.y)*mood.z,x=at.x;
  float d=length(vec2(x,max(0.,y-(mood.z-1.))));
  if(d>1.)discard;
  if(kind>1.5){
   k=(1.-d)*(1.-.75*step(0.,-at.y)*-at.y);
   // Sparks cool from white through orange to a dull red.
   c*=mix(vec3(1.,.9,.72),mix(vec3(1.,.42,.1),vec3(.7,.07,.01),smoothstep(.45,1.,mood.y)),smoothstep(0.,.4,mood.y));
  }else{
   float tail=.5+.5*at.y;
   k=(pow(1.-d,2.2)*.8+smoothstep(.42,.12,d)*1.5)*mix(.3,1.,tail);
   c=mix(c,vec3(1.),smoothstep(.34,.04,d)*.22);
  }
 }
 gl_FragColor=vec4(c*k*skin.a,1.);
}`

export const fireColor=[1,.56,.2]
const bolts={
 // colour, half width, strength, length in seconds of flight
 laser:[[1,.035,.015],.19,4,.02],
 mass:[[.6,.62,1],.17,1.9,.009],
 neutron:[[1,.3,.03],.26,3,.0105],
 particle:[[.1,.2,1],.24,4.6,.014],
 flak:[[1,.36,.12],.45,2.4,.016],
 phase:[[.55,.24,1],.3,5,.011]
}
export const gunColor=gun=>bolts[gun]?.[0]??bolts.laser[0]

export function battleEffects(scene){
 const gas=ring(6144,{from:3,speed:3,span:4,look:4,tint:4})
 const glow=ring(8192,{from:3,speed:3,span:4,look:4,tint:4})
 const clock={value:0}
 const gasUniforms={now:clock,film:{value:null},depth:{value:null},screen:{value:new T.Vector2()},range:{value:new T.Vector2()},
  sun:{value:new vec(0,0,1)},sunlight:{value:new T.Color(1,1,1)},ambient:{value:new T.Color(.1,.12,.16)}}
 const gasScene=new T.Scene()
 const gasMesh=new T.Mesh(gas.geometry,new T.ShaderMaterial({uniforms:gasUniforms,vertexShader:gasVertex,fragmentShader:gasFragment,
  transparent:true,depthTest:false,depthWrite:false,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor}))
 gasMesh.frustumCulled=false
 gasScene.add(gasMesh)
 const glowUniforms={now:clock,pixel:{value:.001}}
 const glowMesh=new T.Mesh(glow.geometry,new T.ShaderMaterial({uniforms:glowUniforms,vertexShader:glowVertex,fragmentShader:glowFragment,
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor}))
 glowMesh.frustumCulled=false
 glowMesh.renderOrder=5
 scene.add(glowMesh)

 const lamps=[]
 let epoch=null,now=0
 const fx={
  get now(){return now},
  // One cloud of fire or smoke. `heat` above 1 stays alight longer, 0 is smoke.
  puff(at,speed,{delay=0,life=1.4,size=[2,8],heat=1,drag=1.5,spin=.4,shade=.032,cover=1,tint}={}){
   const born=now+delay,[r,g,b]=tint??[shade*1.05,shade,shade*.97]
   gas.put(born+life,[at.x,at.y,at.z],[speed.x,speed.y,speed.z],[born,life,size[0],size[1]],
    [2*Math.PI*random(),(random()-.5)*2*spin,heat,drag],[r,g,b,cover])
  },
  flash(at,speed,size,{delay=0,life=.16,strength=4,color=fireColor,fade=1.6,drag=0}={}){
   const born=now+delay
   glow.put(born+life,[at.x,at.y,at.z],[speed.x,speed.y,speed.z],[born,life,drag,0],[size,0,strength,fade],[...color,1])
  },
  // A thin sphere of gas racing outwards.
  shell(at,speed,size,{delay=0,life=.5,strength=.7,color=[1,.62,.34]}={}){
   const born=now+delay
   glow.put(born+life,[at.x,at.y,at.z],[speed.x,speed.y,speed.z],[born,life,0,0],[size,3,strength,1.8],[...color,1])
  },
  spark(at,speed,{delay=0,life=1,width=.07,strength=5,drag=.7,length=.05,color=[1,1,1],fade=.8}={}){
   const born=now+delay
   glow.put(born+life,[at.x,at.y,at.z],[speed.x,speed.y,speed.z],[born,life,drag,length],[width,2,strength,fade],[...color,1])
  },
  bolt(gun,at,speed,life,age=0,scale=1){
   const [color,width,strength,length]=bolts[gun]??bolts.laser,born=now-age
   return glow.put(born+life,[at.x,at.y,at.z],[speed.x,speed.y,speed.z],[born,life,0,length*scale],[width*scale,1,strength,0],[...color,1])
  },
  douse:slot=>glow.cut(slot,now),
  // Light thrown on everything around. cinema.js shades it from the depth of the picture.
  lamp(at,speed,reach,{delay=0,life=.6,strength=1,color=fireColor,hold=0}={}){
   lamps.push({at:at.clone(),speed:speed.clone(),reach,born:now+delay,life,strength,color,hold})
   if(lamps.length>90)lamps.shift()
  },
  clear(){gas.clear();glow.clear();lamps.length=0},
  // Returns true when the picture has jumped in time and everything was dropped.
  begin(seconds){
   const t=epoch==null?0:seconds-epoch
   const jumped=epoch==null||t<now-.001||t>now+8||t>5400
   if(jumped){epoch=seconds;now=0;fx.clear()}else now=t
   clock.value=now
   return jumped
  },
  finish(){
   gasMesh.visible=gas.flush(now)
   glowMesh.visible=glow.flush(now)
   for(let i=lamps.length;i--;)if(now>lamps[i].born+lamps[i].life)lamps.splice(i,1)
  },
  anywhere,between,random,
  // For cinema.js.
  layer:{
   scene:gasScene,uniforms:gasUniforms,pixel:glowUniforms.pixel,
   get busy(){return gasMesh.visible},
   prepare(renderer){gasUniforms.film.value??=film(renderer)},
   // The strongest lights as the lens sees them: place and reach, then colour.
   light(camera,places,colors){
    const lit=[]
    for(const l of lamps){
     const age=now-l.born
     if(age<0)continue
     const u=age/l.life,level=l.strength*(u<l.hold?1:(1-(u-l.hold)/(1-l.hold))**2)
     const p=l.at.clone().addScaledVector(l.speed,age)
     lit.push([level*l.reach/Math.max(l.reach,camera.position.distanceTo(p)),level,p,l])
    }
    lit.sort((a,b)=>b[0]-a[0])
    const n=Math.min(lit.length,places.length)
    for(let i=0;i<n;i++){
     const [,level,p,l]=lit[i]
     p.applyMatrix4(camera.matrixWorldInverse)
     places[i].set(p.x,p.y,p.z,l.reach)
     colors[i].set(l.color[0],l.color[1],l.color[2]).multiplyScalar(level)
    }
    return n
   }
  }
 }
 scene.userData.battle=fx.layer
 return fx
}
