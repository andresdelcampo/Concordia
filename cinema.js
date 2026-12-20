import * as T from 'three'

// Screen-space contact shading with color and depth from the same MSAA pass.
export function cinema(renderer){
 const size=new T.Vector2()
 const target=new T.WebGLRenderTarget(1,1,{
  samples:Math.min(renderer.capabilities.maxSamples,4),
  depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
  type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
 })
 const pass=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const uniforms={
  frame:{value:target.texture},depth:{value:target.depthTexture},
  px:{value:new T.Vector2()},inv:{value:new T.Matrix4()}
 }
 const post=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,
 vertexShader:`varying vec2 coord;
 void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`uniform sampler2D frame,depth;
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
  if(-p.z<1750.){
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
   col*=max(.22,exp(-ao*.215));
  }
  vec3 bloom=vec3(0.);
  for(int j=0;j<8;j++){
   float a=float(j)*2.39996;
   vec3 c=texture2D(frame,coord+px*vec2(cos(a),sin(a))*(float(j)+1.)*1.35).rgb;
   bloom+=clamp(c-.8,0.,2.);
  }
  col+=bloom*.036;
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
  renderer.render(scene,camera)
  if(inside){
   renderer.autoClear=false;renderer.clearDepth();renderer.render(inside.scene,inside.lens);renderer.autoClear=true
  }
  renderer.setRenderTarget(null)
  if(preparing)return
  renderer.render(pass,lens)
 }
}
