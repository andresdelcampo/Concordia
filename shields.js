import * as T from 'three'

// A hit on a shield lights up the part of the bubble that stopped it: a bright
// spot, a ripple running outwards, and a faint web of the field around it.
const pool=14
const vertexShader=`varying vec3 n,eye;
void main(){
 n=normalize(position);
 vec4 v=modelViewMatrix*vec4(position,1.);
 eye=normalize(normalMatrix*normal)*sign(-v.z);
 eye.x=abs(dot(normalize(normalMatrix*(normal)),normalize(-v.xyz)));
 gl_Position=projectionMatrix*v;
}`
const fragmentShader=`uniform vec3 from,color;uniform float age,life,tight,force;varying vec3 n,eye;
float hash(vec3 p){return fract(sin(dot(p,vec3(41.3,289.1,97.7)))*43758.5);}
float noise(vec3 p){
 vec3 f=fract(p);f=f*f*(3.-2.*f);p=floor(p);
 return mix(mix(mix(hash(p),hash(p+vec3(1,0,0)),f.x),mix(hash(p+vec3(0,1,0)),hash(p+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(p+vec3(0,0,1)),hash(p+vec3(1,0,1)),f.x),mix(hash(p+vec3(0,1,1)),hash(p+vec3(1)),f.x),f.y),f.z);
}
void main(){
 vec3 d=normalize(n);
 float u=age/life,away=acos(clamp(dot(d,from),-1.,1.))*tight;
 float fade=(1.-u)*(1.-u);
 float spot=exp(-away*away*13.)*(1.-smoothstep(0.,.5,u))*1.7;
 float front=u*2.1;
 float wave=exp(-(away-front)*(away-front)*36.)*1.1*exp(-away*1.5);
 float web=pow(max(0.,1.-abs(noise(d*tight*9.+vec3(0.,age*5.,0.))*2.-1.)),9.)*exp(-away*2.)*1.5;
 float rim=.4+.8*pow(max(0.,1.-eye.x),2.);
 vec3 c=color*(wave+web*.3+spot*.5)*rim+vec3(.85,.95,1.)*spot*.7;
 gl_FragColor=vec4(c*fade*force,1.);
}`
export function shieldFlares(scene){
 const geometry=new T.SphereGeometry(1,48,32)
 const flares=Array.from({length:pool},()=>{
  const uniforms={from:{value:new T.Vector3(0,0,1)},color:{value:new T.Color()},age:{value:0},life:{value:.5},tight:{value:1},force:{value:1}}
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
   transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor}))
  mesh.visible=false;mesh.renderOrder=4;mesh.frustumCulled=false
  scene.add(mesh)
  return {mesh,uniforms,born:-9,carry:null}
 })
 let next=0
 const back=new T.Quaternion()
 return {
  // `carry(mesh)` puts the bubble around its ship on every frame.
  hit(now,outward,carry,{color=[.2,.5,1],life=.5,tight=1,force=1}={}){
   const f=flares[next=(next+1)%pool]
   f.born=now;f.carry=carry;f.uniforms.life.value=life
   f.uniforms.tight.value=tight;f.uniforms.force.value=force
   f.uniforms.color.value.setRGB(...color)
   carry(f.mesh)
   // The struck side stays with the hull as it turns.
   f.uniforms.from.value.copy(outward).applyQuaternion(back.copy(f.mesh.quaternion).invert())
    .divide(f.mesh.scale).normalize()
  },
  update(now){
   for(const f of flares){
    const age=now-f.born
    f.mesh.visible=age>=0&&age<f.uniforms.life.value
    if(!f.mesh.visible)continue
    f.uniforms.age.value=age
    f.carry(f.mesh)
   }
  },
  clear(){for(const f of flares){f.born=-9;f.mesh.visible=false}}
 }
}
