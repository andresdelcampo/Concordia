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
   shader.vertexShader='attribute vec4 roots; varying vec4 hairline;\n'+shader.vertexShader
    .replace('#include <morphtarget_vertex>',`#include <morphtarget_vertex>
     hairline=roots;
     photoUV.z*=1.-smoothstep(.0005,.003,length(transformed-position));`)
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
 float edge=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
 outgoingLight+=diffuseColor.rgb*vec3(.24,.144,.093)*edge;
 outgoingLight+=vec3(.097,.066,.054)*lips*softSpot(face-vec2(5.,creaseY-5.),vec2(7.,1.55))*(.8+lipLines);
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

// The corneas are independent meshes. Register their irises to the same
// portrait plane as the lids and preserve a small moving reflection.
export function cornea(material,params){
 return finish(material,'cornea',`
 vec2 uv=vec2(cx-localMM.x/mm,1254.-eye+(localMM.y-eyeHeight)/mm)/1254.;
 diffuseColor.rgb=texture2D(map,uv).rgb;
 `,'',`
 vec3 viewDir=normalize(vViewPosition);
 vec2 iris=(vMapUv-(vMapUv.x<.5?vec2(.298,.284):vec2(.702,.684)))/.102;
 vec2 q=iris+vec2(viewDir.x,-viewDir.y)*.65;
 outgoingLight-=reflectedLight.directSpecular*.96;
 outgoingLight+=vec3(.39,.44,.49)*softSpot(q-vec2(.31,.28),vec2(.11,.082));`,params)
}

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
 float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 outgoingLight+=vec3(.88,.81,.76)*(.014*edge+.003)*(1.+sheen);`,
 {sweep,coil:Number(coil),grey:Number(grey)})
 const compile=material.onBeforeCompile
 material.onBeforeCompile=shader=>{
  compile(shader)
  shader.uniforms.hairTone={value:base}
  shader.vertexShader='attribute vec3 groom;varying vec3 flow;\n'+shader.vertexShader
   .replace('#include <uv_vertex>','#include <uv_vertex>\nflow=groom;')
  shader.fragmentShader='uniform vec3 hairTone;varying vec3 flow;\n'+shader.fragmentShader
 }
 return material
}

// Lock coordinates run across and along the fibres, in millimetres.
// Shade the individual fibres only when the camera can resolve them.
export function lockMaterial(){
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.65})
 mat.defines={USE_UV:''}
 return finish(mat,'locks',`
 vec2 strand=vUv;
 strand.x+=.6*sin(.07*strand.y+.13*strand.x)+.31*sin(.14*strand.y);
 float wave=grain(strand*vec2(.19,.012))-.5;
 float fine=grain(strand*vec2(1.38,.043)+wave)-.5;
 float thread=grain(strand*vec2(3.13,.08))-.5;
 float detail=1.-smoothstep(1.2,4.2,length(fwidth(strand)));
 float lustre=.76*wave+detail*(fine*.94+thread*.62);
 diffuseColor.rgb*=max(.23,1.+lustre);
 `,`roughnessFactor=clamp(.61-.23*lustre,.42,.8);`,`
 float rim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
 outgoingLight+=vec3(.024,.019,.016)*rim*rim*(1.+lustre);`)
}

// Woven cloth, most visible on the shoulders under raking light.
const fabrics=new Map()
export function textile(color){
 if(fabrics.has(color))return fabrics.get(color)
 const mat=new T.MeshStandardMaterial({color,roughness:.89})
 finish(mat,'twill',`
 vec2 uv=localMM.xy+localMM.z*vec2(.56,-.63);
 float nearCloth=1.-smoothstep(.8,2.8,length(fwidth(uv)));
 if(nearCloth>0.){
  float thread=sin(3.2*uv.x+1.6*uv.y)*sin(2.4*uv.y);
  diffuseColor.rgb*=1.+nearCloth*(.085*thread+.23*(grain(uv*.88)-.5)+.07*(grain(uv*.17)-.5));
 }
 `,'',`
 outgoingLight+=vec3(.048,.058,.068)*pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);`)
 fabrics.set(color,mat)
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
 outgoingLight+=vec3(.15,.115,.087)*pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);`,{},'',atlas)
}
