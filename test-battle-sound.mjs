import assert from 'node:assert/strict'
import {sample,sounds} from './combat-audio.js'
// Every sound must be finite, free of clicks at both ends and worth hearing.
for(const [name,{seconds,variants}] of Object.entries(sounds))for(let i=0;i<variants;i++){
 const data=sample(name,i)
 let power=0,top=0
 for(const v of data){assert(Number.isFinite(v),name);power+=v*v;top=Math.max(top,Math.abs(v))}
 assert(Math.abs(data.length/44100-seconds)<.01,name)
 assert(top>.8&&top<=.93,name+' peak '+top)
 assert(Math.sqrt(power/data.length)>.1,name+' too quiet')
 assert(Math.abs(data[0])<.75&&Math.abs(data.at(-1))<.01,name+' clicks')
}
console.log('Battle sounds passed',Object.keys(sounds).length)
