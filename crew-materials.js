import * as T from 'three'

// Surface detail is anchored to the model, with the scale expressed in mm.
// Skip subpixel features in the distant bridge and flight-deck views.
const noise=`
float fleck(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float grain(vec2 p){
 vec2 a=floor(p),b=fract(p);
 b=b*b*(3.-2.*b);
 return mix(mix(fleck(a),fleck(a+vec2(1.,0.)),b.x),
            mix(fleck(a+vec2(0.,1.)),fleck(a+1.),b.x),b.y);
}
float softSpot(vec2 p,vec2 size){vec2 t=p/size;return exp(-dot(t,t));}
`
function finish(material,id,color,roughness='',lighting='',params={},surface='',atlas=null){
 material.customProgramCacheKey=()=>id+(atlas?'-portrait':'')
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 localMM;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nlocalMM=position*1000.;')
  const uniforms=Object.keys(params).map(k=>'uniform float '+k+';').join('\n')
  for(const [key,value] of Object.entries(params)){
   if(!Number.isFinite(value))throw Error('Invalid '+id+' parameter '+key)
   shader.uniforms[key]={value}
  }
  shader.fragmentShader='varying vec3 localMM;\n'+uniforms+noise+shader.fragmentShader
   .replace('#include <color_fragment>','#include <color_fragment>\n'+color)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+roughness)
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+surface)
   .replace('#include <opaque_fragment>',lighting+'\n#include <opaque_fragment>')
  if(atlas){
    shader.uniforms.portraitMap={value:atlas}
    shader.vertexShader='attribute vec3 portrait; varying vec3 photoUV;\n'+shader.vertexShader
     .replace('#include <uv_vertex>','#include <uv_vertex>\nphotoUV=portrait;')
    shader.fragmentShader='uniform sampler2D portraitMap; varying vec3 photoUV;\n'+shader.fragmentShader
     .replace('// portrait layer',`
      vec3 albedo=texture2D(portraitMap,photoUV.xy).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,albedo*${id==='pelt'?'vec3(1.)':'mix(vec3(1.),vColor.rgb,.53)'},photoUV.z);`)
  }
  if(id==='complexion'){
   // The open-eye photo has no closed eyelids. Reveal the underlying
   // skin on the moving lids instead of stretching the lash line over them.
   shader.vertexShader='attribute vec4 roots; varying vec4 hairline; uniform float eyeHeight;\n'+shader.vertexShader
    .replace('#include <morphtarget_vertex>',`#include <morphtarget_vertex>
     hairline=roots;
     vec2 lid=vec2(abs(position.x)*1000.-31.,position.y*1000.-eyeHeight-2.)/vec2(21.,11.);
     photoUV.z*=1.-smoothstep(.0005,.003,length(transformed-position))*(1.-smoothstep(.6,1.,length(lid)));`)
   shader.fragmentShader='varying vec4 hairline;\n'+shader.fragmentShader
   // Approximate dermal scattering with a wider red terminator on each
   // incident light. Use the already attenuated, shadowed irradiance.
   const lights=T.ShaderChunk.lights_fragment_begin.replace(/RE_Direct\( directLight,[^;]*;/g,match=>match+`
    {
     float ndl=dot(geometryNormal,directLight.direction);
     float scatter=max(0.,.34-abs(ndl));
     reflectedLight.directDiffuse+=directLight.color*material.diffuseColor*
      vec3(.145,.065,.037)*scatter*scatter*2.7;
    }`)
   shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',lights)
   // Soften the studio key on the cheeks. Ship lights keep their own radius.
   const shadows=T.ShaderChunk.shadowmap_pars_fragment.replace('#if defined( SHADOWMAP_TYPE_PCF )',`
    #if defined( SHADOWMAP_TYPE_PCF_SOFT )
     shadow=0.;
     vec2 offset=vec2(1.,0.);
     int taps=shadowRadius>5.?24:5;
     for(int s=0;s<24;s++){
      if(s>=taps)break;
      float r=sqrt((float(s)+.5)/float(taps))*shadowRadius;
      shadow+=texture2DCompare(shadowMap,shadowCoord.xy+offset*r/shadowMapSize,shadowCoord.z-.0005*r);
      offset=mat2(-.73737,.67549,-.67549,-.73737)*offset;
     }
     shadow/=float(taps);
    #elif defined( SHADOWMAP_TYPE_PCF )`)
   shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',shadows)
  }
 }
 return material
}
export function complexion(material,params,atlas){
 return finish(material,'complexion',`
 vec2 face=vec2(abs(localMM.x),localMM.y);
 // Wrap around the jaw so stubble doesn't stretch into horizontal lines
 // on the temples. Keep the angular seam on the back of the head.
 vec2 cheekUV=vec2(atan(localMM.x,10.-localMM.z)*96.,localMM.y);
 float front=1.-smoothstep(-70.,-32.,localMM.z);
 float nearDetail=1.-smoothstep(1.3,4.,length(fwidth(cheekUV)));
 float blush=softSpot(face-vec2(43.,eyeHeight-28.),vec2(20.,15.))*front;
 float orbit=softSpot(face-vec2(31.,eyeHeight),vec2(22.,12.))*front;
 // The mouth island runs vertically in the shared MakeHuman UV atlas.
 float span=abs(vMapUv.y-.4832)/.018;
 float bow=.719-.005*exp(-pow(abs(span-.28)*6.,2.))+.03*span*span;
 float lips=front*(1.-smoothstep(.85,1.08,span))*smoothstep(bow,bow+.009,vMapUv.x)
            *(1.-smoothstep(.793,.803,vMapUv.x+.032*span*span));
 float creaseY=lipHeight+lift*smoothstep(3.,mouthWidth,face.x);
 vec2 socket=vec2(face.x-31.,face.y-eyeHeight);
 float tear=softSpot(socket-vec2(-1.,-7.+.017*socket.x*socket.x),vec2(15.,2.7));
 float fold=softSpot(socket-vec2(0.,7.-.022*socket.x*socket.x),vec2(14.,1.4));
 float nose=softSpot(face-vec2(0.,54.),vec2(13.,12.))*front;
 diffuseColor.rgb*=1.+vec3(.14,-.125,-.092)*(blush+nose*.7);
 float lipLines=grain(vec2(localMM.x*1.6+localMM.y*.21,localMM.y*.25))-.5;
 float mottling=grain(cheekUV*.26)-.5;
 float pores=grain(cheekUV*1.14)-.5;
 float stubble=(1.-smoothstep(15.,38.,face.y-.32*face.x))*(1.-lips)*front;
 diffuseColor.rgb*=1.-beard*stubble*vec3(.32,.23,.15);
 // portrait layer
 // Draw the brows as hair: single strokes, fanning out towards the temple.
 vec2 browAt=vec2(face.x-29.,face.y-eyeHeight-19.+.006*(face.x-31.)*(face.x-31.));
 float browTone=dot(diffuseColor.rgb,vec3(.3,.59,.11));
 float browArea=softSpot(browAt,vec2(22.,8.5))*front*photoUV.z;
 float lean=.55+.03*browAt.x;
 float strokes=grain(vec2(browAt.x*cos(lean)*1.5-browAt.y*1.1,browAt.x*.16+browAt.y*.3))-.5;
 float brow=browArea*(1.-smoothstep(.12,.36,browTone));
 diffuseColor.rgb*=1.-brow*(.42+.62*strokes*nearDetail);
 float temple=smoothstep(.57,1.08,abs(cheekUV.x)/96.);
 float fuzz=grain(vec2(cheekUV.x*.93,face.y*.18))-.5;
 float rootsMask=smoothstep(-8.,1.,hairline.w+5.*fuzz+2.*pores);
 diffuseColor.rgb=mix(diffuseColor.rgb,hairline.rgb,temple*rootsMask*.85);
 if(marks>.5){
  float y=face.y+.62*face.x;
  float band=abs(fract(y*.078)-.5);
  float taper=smoothstep(21.,34.,face.x)*(1.-smoothstep(56.,67.,face.x));
  if(y>61. && y<100.)diffuseColor.rgb*=1.-.86*(1.-smoothstep(.02,.13,band))*taper*front;
 }
 `,`
 roughnessFactor=clamp(.59-.12*lips-.093*nose-.074*blush-.054*orbit+.12*mottling+.08*pores,.38,.78);
 `,`
 float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 outgoingLight+=diffuseColor.rgb*vec3(.24,.144,.093)*edge;
 outgoingLight+=vec3(.097,.066,.054)*lips*softSpot(face-vec2(5.,creaseY-5.),vec2(7.,1.55))*(.8+lipLines);
 // Hair in the brows takes no shine from the skin beneath it.
 outgoingLight-=(reflectedLight.directSpecular+diffuseColor.rgb*vec3(.24,.144,.093)*edge)*min(1.,brow*1.5)*.85;
 // Keep specular from the rim light off the inside of the lips.
 outgoingLight-=reflectedLight.directSpecular*lips*.89;
 `,params,`
 // Surface gradients in view space give pores relief without swimming as
 // the head turns. Keep the sub-millimetre relief out of distant views.
 vec3 px=dFdx(-vViewPosition)*1000.,py=dFdy(-vViewPosition)*1000.;
 vec3 rx=cross(py,normal),ry=cross(normal,px);
 float det=dot(px,rx);
 // Tie relief to photographed creases and lip lines as well as pore noise.
 float pigment=dot(diffuseColor.rgb,vec3(.28,.6,.12));
 float height=.047*pores+.06*mottling+.1*lipLines*lips-.16*fold-.16*tear+.38*sqrt(pigment);
 vec3 grad=dFdx(height)*rx+dFdy(height)*ry;
 normal=normalize(normal-nearDetail*sign(det)*grad/max(abs(det),.08));`,atlas)
}

// The corneas are independent meshes. Lift the iris out of the portrait and
// set it in a modelled eyeball, so it can turn beneath the photographed lids.
// Its lower half is mirrored upward, since the upper lid covers the top.
export function cornea(material,params,gaze){
 finish(material,'cornea',`
 float eyeSide=sign(localMM.x);
 vec2 eyeball=vec2(localMM.x-eyeSide*spacing,localMM.y-eyeLine);
 vec2 around=(eyeball-gaze)*.985;
 float irisR=length(around);
 vec2 pick=vec2(eyeSide*spacing+around.x*.95,-min(abs(around.y),5.)*.93);
 vec2 uv=vec2(cx-pick.x/mm,1254.-eye+(eyeLine-eyeHeight+pick.y)/mm)/1254.;
 vec3 irisTone=texture2D(map,uv).rgb;
 // Fibres, the dark limbal ring and a clean round pupil.
 float spoke=grain(vec2(atan(around.y,around.x)*13.,irisR*.4))-.5;
 irisTone*=(1.02+.5*spoke*smoothstep(2.1,3.2,irisR))*(1.-.62*smoothstep(4.8,6.1,irisR));
 irisTone=mix(irisTone,vec3(.006),1.-smoothstep(1.75,2.25,irisR));
 float corner=smoothstep(5.,13.,abs(eyeball.x));
 float vein=smoothstep(.66,.95,grain(eyeball*vec2(.55,2.3)+7.*grain(eyeball*.6)))*corner;
 vec3 white=mix(vec3(.46,.425,.40),vec3(.38,.26,.225),.55*corner)*(1.-.17*vein*vec3(0.,1.,1.));
 diffuseColor.rgb=mix(irisTone,white,smoothstep(5.9,6.7,irisR));
 // The lids and lashes shade the top and the corners of the ball.
 diffuseColor.rgb*=1.-.72*smoothstep(-2.4,5.2,eyeball.y+.013*eyeball.x*eyeball.x);
 diffuseColor.rgb*=1.-.35*smoothstep(3.2,5.4,-eyeball.y);
 `,'',`
 vec3 viewDir=normalize(vViewPosition);
 vec2 q=around/5.8+vec2(viewDir.x,-viewDir.y)*.45;
 outgoingLight-=reflectedLight.directSpecular*.96;
 outgoingLight+=vec3(.62,.70,.77)*softSpot(q-vec2(.27,.33),vec2(.13,.10));
 outgoingLight+=vec3(.10,.115,.13)*softSpot(q-vec2(-.22,-.34),vec2(.34,.13));
 // A thin line of moisture along the lower lid.
 outgoingLight+=vec3(.10)*softSpot(vec2(eyeball.x*.05,eyeball.y+4.5-.012*eyeball.x*eyeball.x),vec2(.9,.4));`,params)
 const compile=material.onBeforeCompile
 material.onBeforeCompile=shader=>{
  compile(shader)
  shader.uniforms.gaze=gaze
  shader.fragmentShader='uniform vec2 gaze;\n'+shader.fragmentShader
 }
 return material
}

// Light scatters along a hair, never around it. Find the direction of the
// fibre from the groom coordinate that runs down it, then add the two bands
// of a real head of hair: a pale one near the root and a tinted one below.
const fibre=coordinate=>`
${coordinate===null?'':coordinate?` vec3 hx=dFdx(-vViewPosition),hy=dFdy(-vViewPosition);
 vec3 fibreDir=cross(hy,normal)*dFdx(${coordinate})+cross(normal,hx)*dFdy(${coordinate});
 fibreDir=length(fibreDir)>1e-9?normalize(fibreDir):vec3(0.,1.,0.);`:
 // Short hair is combed back over the skull, following its surface.
 ` vec3 fibreDir=combed-normal*dot(combed,normal);
 fibreDir=length(fibreDir)>1e-5?normalize(fibreDir):vec3(0.,1.,0.);`}
 vec3 hairView=normalize(vViewPosition);
 outgoingLight-=reflectedLight.directSpecular*.86;
 #if NUM_DIR_LIGHTS > 0
  for(int k=0;k<min(NUM_DIR_LIGHTS,2);k++){
   vec3 l=directionalLights[k].direction;
   outgoingLight+=strandGlint(fibreDir,normal,l,hairView,diffuseColor.rgb,strandShift)*directionalLights[k].color*.16*sunlit;
  }
 #endif
`
const glint=`
vec3 strandGlint(vec3 t,vec3 n,vec3 l,vec3 v,vec3 tint,float shift){
 vec3 h=normalize(l+v);
 vec3 t1=normalize(t+n*(-.10+shift)),t2=normalize(t+n*(.13+shift));
 float a=dot(t1,h),b=dot(t2,h);
 float s1=pow(max(0.,1.-a*a),110.),s2=pow(max(0.,1.-b*b),22.);
 float facing=smoothstep(-.15,.45,dot(n,l));
 return facing*(s1*(.10+.5*tint)+s2*1.25*tint);
}
`

export function coiffure(material,tint,sweep,coil,grey){
 const base=new T.Color(tint)
 finish(material,'hair',`
 vec3 p=localMM;
 float a=flow.y,t=flow.z;
 float side=smoothstep(.55,1.45,abs(a));
 float along=t*126.+.04*p.z;
 float across=a*81.-sweep*along*.64;
 float wave=1.6*sin(along*.068+across*.023)+.49*cos(along*.084);
 vec2 path=vec2(across+wave,along);
 float clump=grain(path*vec2(.26,.036));
 float strand=grain(path*vec2(1.7,.07)+clump);
 float fine=grain(path*vec2(3.2,.11));
 float sheen=(strand-.5)*.8+(clump-.5)*.69+(fine-.5)*.52;
 float arc=p.y+.33*p.z+.003*p.z*p.z+1.5*wave;
 float comb=grain(vec2(arc*1.32,p.z*.047));
 float locks=grain(vec2(arc*.21,p.z*.028));
 sheen=mix(sheen,(comb-.5)*1.07+(locks-.5)*.8+(fine-.5)*.45,side);
 float curl=grain((p.xy+p.z*vec2(.41,.39))*.68);
 sheen=mix(sheen,(curl-.5)*1.46,coil);
 float silver=grey*smoothstep(.43,1.38,abs(a))*(1.-smoothstep(100.,177.,p.y));
 vec3 base=mix(hairTone,vec3(.39,.36,.33),silver);
 vec3 photo=diffuseColor.rgb;
 float detail=1.-smoothstep(2.,6.,length(fwidth(p)));
 diffuseColor.rgb=mix(base,photo,flow.x)*(1.+sheen*detail*(1.-.75*flow.x));
 `,`roughnessFactor=clamp(.65-.17*sheen,.43,.84);`,`
 float strandShift=.16*sheen;`+fibre()+`
 float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 outgoingLight+=diffuseColor.rgb*.22*edge;`,
 {sweep,coil:Number(coil),grey:Number(grey)})
 const compile=material.onBeforeCompile
 material.onBeforeCompile=shader=>{
  compile(shader)
  shader.uniforms.hairTone={value:base}
  shader.vertexShader='attribute vec3 groom;varying vec3 flow,combed;uniform float sweep;\n'+shader.vertexShader
   .replace('#include <uv_vertex>','#include <uv_vertex>\nflow=groom;combed=normalize(normalMatrix*vec3(sweep*.55*smoothstep(.0,.1,position.y-.12),-.32,1.));')
  shader.fragmentShader='uniform vec3 hairTone;varying vec3 flow,combed;const float sunlit=1.;\n'+glint+shader.fragmentShader
 }
 return material
}

// Lock coordinates run across and along the fibres, in millimetres.
// Shade the individual fibres only when the camera can resolve them.
export function lockMaterial(){
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.65})
 mat.defines={USE_UV:''}
 finish(mat,'locks',`
 vec2 strand=vUv;
 strand.x+=.6*sin(.07*strand.y+.13*strand.x)+.31*sin(.14*strand.y);
 float wave=grain(strand*vec2(.19,.012))-.5;
 float fine=grain(strand*vec2(1.38,.043)+wave)-.5;
 float thread=grain(strand*vec2(3.13,.08))-.5;
 float detail=1.-smoothstep(1.2,4.2,length(fwidth(strand)));
 float lustre=.76*wave+detail*(fine*.94+thread*.62);
 diffuseColor.rgb*=max(.23,1.+lustre);
 `,`roughnessFactor=clamp(.61-.23*lustre,.42,.8);`,`
 float strandShift=.13*lustre;`+fibre('vUv.y')+`
 float rim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
 outgoingLight+=diffuseColor.rgb*.2*rim*rim*(1.+lustre);`)
 const compile=mat.onBeforeCompile
 mat.onBeforeCompile=shader=>{
  compile(shader)
  shader.fragmentShader='const float sunlit=1.;\n'+glint+shader.fragmentShader
 }
 return mat
}

// A card carries a few dozen hairs. Cut the gaps between them out of it, thin
// it towards the edges and let every hair stop at a length of its own.
export function tressMaterial(tint){
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.7,alphaTest:.5})
 mat.alphaToCoverage=true
 // Coverage decides which samples are drawn. Leave the picture itself opaque.
 Object.assign(mat,{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.ZeroFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
 mat.defines={USE_UV:''}
 finish(mat,'tress',`
 vec2 hairUV=vUv;
 hairUV.x+=.5*sin(.05*hairUV.y+.7*hairUV.x);
 // Single hairs fade into locks, and locks into a solid head of hair, as they
 // shrink below a pixel.
 float grainSize=length(fwidth(vUv));
 float nearHair=1.-smoothstep(.16,.6,grainSize),nearLock=1.-smoothstep(.5,2.2,grainSize);
 float single=grain(hairUV*vec2(2.9,.012)),group=grain(hairUV*vec2(.8,.009)+31.);
 single=mix(.5,single,nearHair);group=mix(.5,group,nearLock);
 float gaps=.62*single+.38*group;
 float cover=1.02-.62*pow(abs(lane.x),2.6)-.9*smoothstep(.52,1.,lane.y+.3*(group-.5))-.75*(1.-smoothstep(0.,11.,lane.z+7.*(single-.5)));
 diffuseColor.a=smoothstep(-.09,.09,cover-gaps);
 float lustre=(single-.5)*.9+(group-.5)*.8;
 diffuseColor.rgb*=max(.3,1.+.72*lustre);
 // Once a whole card is about a pixel wide, neighbouring cards must agree or
 // the hair sparkles as the view moves. Settle on one tone and close the gaps.
 float farCard=smoothstep(.4,1.5,grainSize);
 diffuseColor.rgb=mix(diffuseColor.rgb,hairTone*(.55+.45*smoothstep(0.,40.,lane.z)),.9*farCard);
 diffuseColor.a=mix(diffuseColor.a,step(lane.y,.86),farCard);
 `,'',`
 float strandShift=.22*lustre;
 vec3 fibreDir=normalize(combed);`+fibre(null)+`
 // Light that passes through the outer hairs warms the edge of the head.
 float rim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
 outgoingLight+=diffuseColor.rgb*.16*rim*rim;`,{},'normal=normalize(vNormal);')
 const compile=mat.onBeforeCompile
 mat.onBeforeCompile=shader=>{
  compile(shader)
  shader.uniforms.hairTone={value:new T.Color(tint)}
  shader.vertexShader='attribute vec3 lane,combing;varying vec3 vLane,combed;\n'+shader.vertexShader
   .replace('#include <uv_vertex>','#include <uv_vertex>\nvLane=lane;combed=normalMatrix*combing;')
  shader.fragmentShader='uniform vec3 hairTone;varying vec3 vLane,combed;\n#define lane vLane\nconst float sunlit=1.;\n'+glint+shader.fragmentShader
 }
 return mat
}

// Hands share the skin shading of the face: creases and pores in relief, a
// soft red terminator and a dry sheen over the knuckles.
const palms=new Map()
export function flesh(color,key=color,shaded=true){
 if(palms.has(key))return palms.get(key)
 const mat=new T.MeshStandardMaterial({color,vertexColors:shaded,roughness:.62})
 finish(mat,'flesh',`
 vec2 weave=localMM.xy*vec2(1.,.72)+localMM.z*vec2(.4,.5);
 float nearSkin=1.-smoothstep(.9,3.2,length(fwidth(weave)));
 float mottle=grain(weave*.21)-.5,pore=grain(weave*1.7)-.5;
 diffuseColor.rgb*=1.+vec3(.05,.10,.10)*mottle+nearSkin*.07*pore;
 `,'roughnessFactor=clamp(.60+.16*mottle+.1*pore,.42,.8);',`
 float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 outgoingLight+=diffuseColor.rgb*vec3(.24,.144,.093)*edge;`)
 palms.set(key,mat)
 return mat
}

// Woven cloth, most visible on the shoulders under raking light.
const fabrics=new Map()
export function textile(color,map=null){
 if(!map&&fabrics.has(color))return fabrics.get(color)
 const mat=new T.MeshStandardMaterial({color,map,roughness:.89})
 finish(mat,'twill',`
 vec2 uv=localMM.xy+localMM.z*vec2(.56,-.63);
 float nearCloth=1.-smoothstep(.8,2.8,length(fwidth(uv)));
 if(nearCloth>0.){
  float thread=sin(3.2*uv.x+1.6*uv.y)*sin(2.4*uv.y);
  diffuseColor.rgb*=1.+nearCloth*(.085*thread+.23*(grain(uv*.88)-.5)+.07*(grain(uv*.17)-.5));
 }
 `,'',`
 outgoingLight+=vec3(.048,.058,.068)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);`)
 if(!map)fabrics.set(color,mat)
 return mat
}

export function fur(material,atlas){
 return finish(material,'pelt',`
 // portrait layer
 vec2 p=localMM.xy;
 float detail=1.-smoothstep(1.6,4.,length(fwidth(p)));
 if(detail>0.){
  float a=atan(p.y-78.,abs(p.x)+6.)*.53-.33;
  vec2 flow=vec2(abs(p.x)+.31*localMM.z,p.y);
  vec2 strands=vec2(dot(flow,vec2(cos(a),sin(a))),dot(flow,vec2(-sin(a),cos(a))));
  float tuft=grain(strands*vec2(.24,1.8))-.5;
  float flecks=grain(strands*vec2(.48,3.8))-.5;
  diffuseColor.rgb*=1.+detail*(tuft*.66+flecks*.42);
 }
 `,'',`
 outgoingLight+=vec3(.15,.115,.087)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);`,{},'',atlas)
}

// The bridge has no sun lamps: its people are lit by the glass in front of
// them and by the soft strips overhead. The ship's exterior sun cannot cast
// shadows at this scale, so give the crew a small light rig of their own in
// desk coordinates and let only a trace of the outside light through.
const rig=`
uniform mat4 stationFrame;uniform vec3 stationGlow;uniform float stationSide;
varying vec3 stationP;
float stationGGX(vec3 n,vec3 l,vec3 v,float rough){
 vec3 h=normalize(l+v);float a=rough*rough,nh=clamp(dot(n,h),0.,1.),d=nh*nh*(a*a-1.)+1.;
 return .032*a*a/(d*d)*max(dot(n,l),0.);
}
`
export function stationLight(root,{side,screen}){
 const frame=new T.Matrix4(),glow=new T.Color(screen),copies=new Map()
 const relight=mat=>{
  if(!mat.isMeshStandardMaterial)return mat
  if(copies.has(mat))return copies.get(mat)
  const lit=mat.clone(),key=mat.customProgramCacheKey?.()??''
  const id=/^(hair|locks|tress)/.test(key)?'hair':/^(complexion|flesh)/.test(key)?'skin':/^cornea/.test(key)?'eye':'plain'
  lit.defines={...mat.defines}
  lit.customProgramCacheKey=()=>key+'-station-'+id
  lit.onBeforeCompile=shader=>{
   mat.onBeforeCompile(shader)
   Object.assign(shader.uniforms,{stationFrame:{value:frame},stationGlow:{value:glow},stationSide:{value:side}})
   shader.vertexShader='uniform mat4 stationFrame;varying vec3 stationP;\n'+shader.vertexShader
    .replace('#include <project_vertex>','#include <project_vertex>\nstationP=(stationFrame*modelMatrix*vec4(transformed,1.)).xyz;')
   const wrap=id==='skin'?'.24':id==='hair'?'.3':'.1'
   shader.fragmentShader=rig+shader.fragmentShader.replace('const float sunlit=1.;','const float sunlit=.05;')
    .replace('#include <lights_fragment_maps>',`
     reflectedLight.directDiffuse*=.13;reflectedLight.directSpecular*=.10;
     {
      mat3 toDesk=mat3(stationFrame);
      vec3 sn=normalize(toDesk*inverseTransformDirection(normal,viewMatrix));
      vec3 sv=normalize((stationFrame*vec4(cameraPosition,1.)).xyz-stationP);
      vec3 sum=vec3(0.),shine=vec3(0.);
      // Three patches of the console glass.
      for(int k=0;k<3;k++){
       vec3 d=vec3(float(k-1)*.5,1.13,-.17)-stationP;
       float r2=dot(d,d);vec3 l=d/sqrt(r2);
       float emit=max(0.,dot(-l,vec3(0.,.453,.891)));
       float face=max(0.,(dot(sn,l)+${wrap})/(1.+${wrap}));
       vec3 e=${id==='skin'||id==='eye'?'mix(vec3(dot(stationGlow,vec3(.34))),stationGlow,.3)':'stationGlow'}*emit/(r2+.12);
       sum+=e*face*${id==='skin'||id==='eye'?'vec3(.25,.225,.21)':'.32'};shine+=e*stationGGX(sn,l,sv,material.roughness)*.9;
      }
      // Overhead strips: a soft key from the aisle, a weaker one behind.
      vec3 key=normalize(vec3(-stationSide*.62,.70,-.20)),back=normalize(vec3(stationSide*.75,.55,.62));
      float k1=max(0.,(dot(sn,key)+${wrap})/(1.+${wrap})),k2=max(0.,dot(sn,back)+.05);
      // Desk, chair and body hide the strips from anything near the floor.
      float open=.16+.84*smoothstep(.25,1.2,stationP.y);
      sum+=vec3(1.,.90,.80)*${id==='plain'?'.62':'.95'}*k1*open+vec3(.45,.64,1.)*.42*k2*open+vec3(.11,.14,.20)*(.6+.4*sn.y)*(.4+.6*open);
      shine+=vec3(1.,.93,.86)*open*1.1*stationGGX(sn,key,sv,material.roughness)+vec3(.45,.5,.6)*stationGGX(sn,back,sv,material.roughness);
      ${id==='skin'?`// Blood under the skin warms the edge of the shadow.
      float edge1=max(0.,.30-abs(dot(sn,key)));sum+=vec3(1.4,.34,.17)*edge1*edge1*2.2;`:''}
      reflectedLight.directDiffuse+=sum*material.diffuseColor;
      reflectedLight.directSpecular+=${id==='hair'?'vec3(0.)':id==='skin'?'shine*.42':'shine'};
     }
     #include <lights_fragment_maps>`)
   if(id==='hair')shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    {
     mat3 back3=mat3(viewMatrix)*transpose(mat3(stationFrame));
     vec3 k1=normalize(back3*vec3(-stationSide*.62,.70,-.20)),k2=normalize(back3*vec3(stationSide*.75,.55,.62));
     outgoingLight+=strandGlint(fibreDir,normal,k1,hairView,diffuseColor.rgb,strandShift)*vec3(1.,.93,.86)*.62;
     outgoingLight+=strandGlint(fibreDir,normal,k2,hairView,diffuseColor.rgb,strandShift)*vec3(.6,.75,1.)*.42;
    }
    #include <opaque_fragment>`)
  }
  copies.set(mat,lit)
  return lit
 }
 root.traverse(m=>{if(m.isMesh)m.material=relight(m.material)})
 return frame
}
