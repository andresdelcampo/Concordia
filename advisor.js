// The provider receives only a serialized briefing. The host retains authority
// over when (and whether) to submit the parsed proposal between ticks.
import {command,complement} from './sim.js'
import {traffic} from './traffic.js'
import {systemOf} from './systems.js'
import {tail} from './command-watch.js'

export const intents=['campaign','handover','report','delay','patrol','prepare','meet','repair','power','escort','relay']
export function briefing(world,id){
 const s=world.ships.find(a=>a.kind==='carrier'&&a.id===id)
 if(!s||s.model!==1)return null
 return JSON.stringify({tick:world.tick,system:systemOf(s).name,convoy:traffic(s)[1].name,
  staff:s.command.staff,recent:s.command.log.slice(-8),intents,
  aircraft:complement(world,id).filter(a=>a.frame).map(a=>({tail:a.frame.id,label:tail(a),
   pilot:a.pilot.callsign,condition:a.frame.condition,status:a.frame.status}))})
}
export function proposal(json){
 if(typeof json!=='string'||json.length>512)return null
 let c
 try{c=JSON.parse(json)}catch{return null}
 if(!intents.includes(c?.value)||c.type!=='captain')return null
 const keys=['type','value']
 if(c.value==='repair'){
  if(typeof c.tail!=='string')return null
  keys.push('tail')
 }
 if(c.value==='power'){
  if(typeof c.enabled!=='boolean')return null
  keys.push('enabled')
 }
 return Object.keys(c).every(k=>keys.includes(k))?c:null
}
export function submit(world,id,json){
 const c=proposal(json)
 return !!c&&command(world,id,c)
}
