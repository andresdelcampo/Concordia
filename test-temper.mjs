import assert from 'node:assert/strict'
import {temperOf,skillOf} from './temper.js'
import {pilots} from './campaign.js'
import {fresh,step,command} from './sim.js'
// Everybody on the roster has a complete character of their own.
const seen=new Set()
for(const [,callsign] of pilots){
 const t=temperOf({callsign})
 for(const k of ['guard','quit','aim','share','skill'])assert(Number.isFinite(t[k]),callsign+' '+k)
 seen.add(JSON.stringify(t))
}
assert.equal(seen.size,pilots.length)
assert(temperOf({callsign:'Shadow'}).quit>1&&temperOf({callsign:'Doomsday'}).quit<1)
assert(skillOf({callsign:'Downtown',career:{kills:30}})>skillOf({callsign:'Downtown'}))
// An ace takes more killing than the same ship with anybody else in it.
const lasts=ace=>{
 const w=fresh(),s=w.ships[0]
 command(w,'cv',{type:'launchPair',value:0})
 for(let i=0;i<1500;i++)step(w)
 s.spawnIndex=0;command(w,'cv',{type:'spawnKilrathi'})
 const a=s.raid.ships[0]
 if(ace)a.ace={name:'Khasra',skill:.8,id:'khasra'}
 step(w);const full=a.shield+a.armor
 return full
}
assert(lasts(true)>1.5*lasts(false))
console.log('Pilots’ characters and aces ok')
