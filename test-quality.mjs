import assert from 'node:assert/strict'
import {pacer,hush} from './quality.js'
const run=(cost,seconds)=>{
 const p=pacer(),log=[];let now=0
 while(now<seconds*1000){const ms=Math.max(16.7,cost(p.step,now/1000));now+=ms;p.tick(ms,now);if(log.at(-1)?.[1]!==p.step)log.push([now/1000,p.step])}
 return [p,log]
}
// A fast card keeps the full picture.
assert.equal(run(()=>6,120)[0].step,0)
// A slow one settles where it is smooth, without hunting up and down.
const size=[1,.85,.68,.52,.38],[weak,log]=run(k=>38*size[k],300)
assert(weak.step>=2&&weak.step<=4,'step '+weak.step)
assert(log.length<14,'changes '+JSON.stringify(log))
// When the processor is the limit, the picture stays sharp.
const [cpu,tries]=run(()=>40,300)
assert(cpu.step<=1);assert(tries.length<14)
// One heavy scene, then calm: detail comes back.
assert.equal(run((k,t)=>t<20?45*size[k]:8,160)[0].step,0)
// A single hitch changes nothing.
assert.equal(run((k,t)=>t>5&&t<5.2?200:10,30)[1].length,1)
const mesh={castShadow:true,userData:{}},plain={castShadow:false,userData:{}},root={userData:{},traverse:f=>[mesh,plain].forEach(f)}
hush(root,true);assert(!mesh.castShadow);hush(root,true);hush(root,false);assert(mesh.castShadow&&!plain.castShadow)
console.log('Picture quality steps passed')
