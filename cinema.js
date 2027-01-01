import * as T from 'three'

// Light spills off anything brighter than white: a chain of smaller and smaller
// copies of the picture, blurred on the way down and added up on the way back.
const levels=6
function glare(renderer,type){
 const make=()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
 const chain=Array.from({length:levels},make)
 const pass=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const uniforms={frame:{value:null},gas:{value:null},px:{value:new T.Vector2()},first:{value:false},burning:{value:false}}
 const common={depthTest:false,depthWrite:false,uniforms,
  vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}'}
 const down=new T.ShaderMaterial({...common,fragmentShader:`uniform sampler2D frame,gas;uniform vec2 px;uniform bool first,burning;varying vec2 at;
 vec3 get(vec2 o){
  vec2 uv=at+o*px;vec3 c=texture2D(frame,uv).rgb;
  if(!first)return c;
  if(burning){vec4 g=texture2D(gas,uv);c=c*(1.-g.a)+g.rgb;}
  float top=max(c.r,max(c.g,c.b));
  // One blinding pixel must not turn into a flickering blob.
  c*=max(0.,top-1.)/max(top,1e-4);
  return c/(1.+.16*top);
 }
 void main(){
  vec3 c=get(vec2(0.))*.25;
  for(int i=0;i<4;i++){
   vec2 d=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);
   c+=get(d)*.125+get(i<2?vec2(d.y*1.9,0.):vec2(0.,d.y*1.9))*.0625;
  }
  gl_FragColor=vec4(c,1.);
 }`})
 const up=new T.ShaderMaterial({...common,transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
  fragmentShader:`uniform sampler2D frame;uniform vec2 px;varying vec2 at;
 void main(){
  vec3 c=texture2D(frame,at).rgb*.25;
  for(int i=0;i<4;i++){
   vec2 d=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);
   c+=texture2D(frame,at+d*px).rgb*.0625+texture2D(frame,at+(i<2?vec2(d.y,0.):vec2(0.,d.y))*px).rgb*.125;
  }
  gl_FragColor=vec4(c*.9,1.);
 }`})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),down)
 pass.add(quad)
 return function(frame,size,gas){
  quad.material=down
  let from=frame,w=size.x,h=size.y
  uniforms.gas.value=gas;uniforms.burning.value=!!gas
  for(const [i,target] of chain.entries()){
   uniforms.frame.value=from;uniforms.first.value=!i
   uniforms.px.value.set(1/w,1/h)
   w=Math.max(1,w>>1);h=Math.max(1,h>>1)
   target.setSize(w,h)
   renderer.setRenderTarget(target);renderer.render(pass,lens)
   from=target.texture
  }
  quad.material=up
  renderer.autoClear=false
  for(let i=levels-1;i>0;i--){
   uniforms.frame.value=chain[i].texture
   uniforms.px.value.set(1/chain[i].width,1/chain[i].height)
   renderer.setRenderTarget(chain[i-1]);renderer.render(pass,lens)
  }
  renderer.autoClear=true
  return chain[0].texture
 }
}

const lamps=8
// Screen-space contact shading with color and depth from the same MSAA pass.
// battle-fx.js adds fire and smoke at half size, and the light that they throw.
export function cinema(renderer){
 const size=new T.Vector2()
 const target=new T.WebGLRenderTarget(1,1,{
  samples:Math.min(renderer.capabilities.maxSamples,4),
  depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
  type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
 })
 const type=target.texture.type,fog=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false}),bright=glare(renderer,type)
 let painted=0,pace=16,part=2,changed=0
 const clear=new T.Color()
 const pass=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const uniforms={
  gas:{value:fog.texture},mood:{value:new T.Vector2()},glow:{value:null},burning:{value:false},cabin:{value:false},indoors:{value:false},lit:{value:0},
  place:{value:Array.from({length:lamps},()=>new T.Vector4())},color:{value:Array.from({length:lamps},()=>new T.Vector3())},
  frame:{value:target.texture},depth:{value:target.depthTexture},
  px:{value:new T.Vector2()},inv:{value:new T.Matrix4()}
 }
 const post=new T.ShaderMaterial({defines:{LAMPS:lamps},depthTest:false,depthWrite:false,uniforms,
 vertexShader:`varying vec2 coord;
 void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`uniform sampler2D frame,depth,gas,glow;
 uniform bool burning,cabin,indoors;uniform vec2 mood;uniform int lit;uniform vec4 place[LAMPS];uniform vec3 color[LAMPS];
 uniform vec2 px;
 uniform mat4 inv;
 varying vec2 coord;
 vec3 point(vec2 uv){
  vec4 v=inv*vec4(vec3(uv,texture2D(depth,uv).r)*2.-1.,1.);
  return v.xyz/v.w;
 }
 void main(){
  vec3 p=point(coord);
  vec3 col=texture2D(frame,coord).rgb;
  float ao=0.;
  bool far=texture2D(depth,coord).r>=.9999999;
  if(-p.z<1750.&&!far){
   vec3 left=p-point(coord-vec2(px.x,0.)),right=point(coord+vec2(px.x,0.))-p;
   vec3 down=p-point(coord-vec2(0.,px.y)),up=point(coord+vec2(0.,px.y))-p;
   vec3 n=normalize(cross(abs(left.z)<abs(right.z)?left:right,abs(down.z)<abs(up.z)?down:up));
   vec2 axis=vec2(.707,.707);
   float radius=clamp(5300./-p.z,6.,36.);
   for(int i=0;i<20;i++){
    vec2 uv=coord+floor(axis*(1.3+radius*(float(i)+1.)*.05)+.5)*px;
    vec3 d=point(uv)-p;
    float l=max(.00001,length(d));
    ao+=max(0.,dot(n,d)/l-.105)*(1.-smoothstep(.0,22.,l));
    axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
   }
   // Explosions and hits light up the hulls around them, and the cabin.
   vec3 shine=vec3(0.);
   for(int i=0;i<LAMPS;i++){
    if(i>=lit)break;
    // A cabin is a few centimetres wide on a scale of its own.
    vec3 d=cabin?place[i].xyz:place[i].xyz-p;
    float l=length(d),reach=place[i].w,near=l/reach;
    shine+=color[i]*max(0.,dot(n,d)/max(l,.001)*.6+.4)/(.25+near*near)*smoothstep(7.,2.,near);
   }
   // Indoors only what comes in through the windows.
   if(indoors)shine*=.06+.94*smoothstep(12.,26.,-p.z);
   col+=shine*(cabin?col*.7+.006:col*.5+.05)*(1.-smoothstep(900.,1700.,-p.z));
   col*=max(.22,exp(-ao*.215));
  }
  // The world behind a cockpit shows where the cabin left the depth empty.
  if(burning&&(!cabin||far)){vec4 g=texture2D(gas,coord);col=col*(1.-g.a)+g.rgb;}
  // Battle stations on the bridge: the lamps turn red, and falter on a hit.
  if(mood.x+mood.y>0.){
   float room=1.-smoothstep(9.,16.,-p.z);
   col*=mix(vec3(1.),vec3(1.16,.66,.6),mood.x*room)*(1.-mood.y*room);
  }
  col+=texture2D(glow,coord).rgb*.09;
  col*=1.09-.64*dot(coord-.5,coord-.5);
  // Soft highlight shoulder, cool blacks and subtle fine-grain dither.
  col=col*(1.+col*.18)/(1.+col*.78);
  col=mix(col,vec3(dot(col,vec3(.21,.72,.07))),.12);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  col+=grain*(.0011+.008*sqrt(max(col.g,0.)));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }`})
 pass.add(new T.Mesh(new T.PlaneGeometry(2,2),post))
 // `inside` is a cockpit in front of everything else. Contact shading then follows it.
 return function draw(scene,camera,inside,preparing=false){
  if(preparing)size.set(64,64)
  else renderer.getDrawingBufferSize(size)
  target.setSize(size.x,size.y)
  uniforms.px.value.set(1/size.x,1/size.y)
  uniforms.inv.value.copy((inside?.lens??camera).projectionMatrixInverse)
  renderer.setRenderTarget(target)
  const battle=scene.userData.battle
  if(battle&&!preparing)battle.pixel.value=2/(camera.projectionMatrix.elements[5]*size.y)
  renderer.render(scene,camera)
  const burning=!!battle&&(battle.busy||preparing)
  if(burning){
   battle.prepare(renderer)
   const {uniforms:u}=battle
   // Slow graphics cards get coarser clouds instead of a slower picture.
   const now=performance.now(),spent=now-painted
   painted=now
   if(spent<200&&!battle.soft){
    pace+=(spent-pace)*.05
    if(pace>30&&part<4){part++;pace=20;changed=now}else if(pace<15&&part>2&&now-changed>8000){part--;changed=now}
   }
   fog.setSize(Math.max(1,Math.floor(size.x/part)),Math.max(1,Math.floor(size.y/part)))
   u.depth.value=target.depthTexture;u.screen.value.set(fog.width,fog.height)
   u.range.value.set(camera.near,camera.far)
   const star=scene.userData.sun
   if(star){
    u.sun.value.copy(star.position).sub(star.target.position).transformDirection(camera.matrixWorldInverse)
    u.sunlight.value.copy(star.color).multiplyScalar(star.intensity)
   }
   renderer.getClearColor(clear);const alpha=renderer.getClearAlpha()
   renderer.setClearColor(0,0);renderer.setRenderTarget(fog);renderer.render(battle.scene,camera)
   renderer.setClearColor(clear,alpha);renderer.setRenderTarget(target)
  }
  uniforms.burning.value=burning;uniforms.cabin.value=!!inside;uniforms.indoors.value=!!scene.userData.indoors
  uniforms.mood.value.set(scene.userData.alert??0,scene.userData.falter??0)
  uniforms.lit.value=battle?battle.light(camera,uniforms.place.value,uniforms.color.value):0
  if(inside){
   renderer.autoClear=false;renderer.clearDepth();renderer.render(inside.scene,inside.lens);renderer.autoClear=true
  }
  uniforms.glow.value=bright(target.texture,size,burning?fog.texture:null)
  renderer.setRenderTarget(null)
  if(preparing)return
  renderer.render(pass,lens)
 }
}
