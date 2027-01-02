import {ShaderChunk} from 'three'

// A pixel that is not a number, or is infinite, spreads through the blurred
// copies of the picture as a large black block. Graphics cards differ in where
// they produce one (pow of a tiny negative number, a normal of no length), so
// every material is cleaned where it writes, and the picture where it is read.
// The bits are tested because a compiler may drop a test on the value itself.
export const finite=`float finite(float v){
 uint bits=floatBitsToUint(v);
 if((bits&0x7f800000u)==0x7f800000u)return bits==0x7f800000u?999.:0.;
 return clamp(v,0.,999.);
}
vec3 finite(vec3 c){return vec3(finite(c.r),finite(c.g),finite(c.b));}
vec4 finite(vec4 c){return vec4(finite(c.rgb),min(1.,finite(c.a)));}
`
ShaderChunk.common+='\n#ifndef FINITE\n#define FINITE\n'+finite+'#endif\n'
ShaderChunk.opaque_fragment+='\ngl_FragColor=finite(gl_FragColor);\n'
