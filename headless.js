import {advance,command,complement,fresh} from './sim.js'

const world=fresh()
const log=event=>console.log(JSON.stringify(event))
command(world,'cv',{type:'navigate',value:0})
command(world,'cv',{type:'watch'})
advance(world,120,1,log)
command(world,'cv',{type:'recover'})
advance(world,60,1,log)
console.log(JSON.stringify({
 tick:world.tick,scans:world.scans,
 wing:complement(world,'cv').map(({id,mode,sorties,pilot})=>({id,mode,sorties,pilot}))
}))
