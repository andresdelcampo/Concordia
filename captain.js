import {submit} from './advisor.js'
import {tail} from './command-watch.js'
import {traffic} from './traffic.js'

const $=id=>document.getElementById(id)
// Captain's orders go to the officer who carries them out: each intent is a
// key on that officer's bridge terminal. Repair priority sits in the hangar.
export function captainOrders(world,s,craft,announce){
 let refusal='',until=0,inventory=''
 function order(value,extra={}){
  const c={type:'captain',value,...extra}
  if(value==='power')c.enabled=!s.command.autoPower
  const ok=submit(world,s.id,JSON.stringify(c))
  refusal=ok?'':value==='patrol'||value==='campaign'?'End the watch, recover flights and clear the deck first.':
   value==='repair'?'Select a local tail outside the current repair.':'Order unavailable during this operation.'
  until=world.tick+480
  return ok
 }
 // Repair priority opens from the hangar strip like the cockpit menu.
 const list=$('repairList')
 list.onclick=e=>{
  const b=e.target.closest('button[data-tail]')
  if(!b||b.disabled)return
  const ok=order('repair',{tail:b.dataset.tail})
  announce(ok?'Repair deck  /  Priority to '+b.dataset.name:refusal)
  if(ok)$('repairs').hidePopover()
  inventory=''
 }
 function update(){
  const b=s.command,waiting=b.distress?.status==='waiting'
  // The top bar only flags a decision; it opens Edmond's terminal.
  $('orders').hidden=!waiting
  $('orders').title=waiting?'Distress call: decide at Edmond’s console (O)':''
  if($('hangarAngles').hidden)return
  // Airframes already with the crews stay listed, greyed, so the order shows.
  const aircraft=craft.filter(a=>a.frame&&!a.away).sort((a,b)=>!!a.fault-!!b.fault||a.frame.condition-b.frame.condition)
  const queued=b.repair,working=s.ops.incident?.slot
  const key=aircraft.map(a=>a.frame.id+'-'+a.frame.condition).join()+'|'+queued+'|'+working
  if(key===inventory)return
  list.replaceChildren(...aircraft.map(a=>{
   const button=document.createElement('button'),name=tail(a),note=a.frame.id===queued?'Next up':a.fault==='repair'||a.i===working?'In repair':a.fault?'In service':''
   button.dataset.tail=a.frame.id;button.dataset.name=name
   button.disabled=!!note
   button.append(name,Object.assign(document.createElement('span'),{textContent:a.frame.condition+'%'}),Object.assign(document.createElement('i'),{textContent:note}))
   return button
  }))
  if(!aircraft.length)list.append(Object.assign(document.createElement('div'),{className:'none',textContent:'No airframes aboard to repair.'}))
  $('repairToggle').disabled=!aircraft.some(a=>!a.fault)
  inventory=key
 }
 // The distress call Edmond reads out while the captain decides.
 const call=()=>{
  const d=s.command.distress
  return d?.status==='waiting'?traffic(s)[1].name+' needs an escort. Automatic relay in '+Math.ceil((d.until-world.tick)/60)+'s':''
 }
 return {order,update,call,refusal:()=>world.tick<until?refusal:''}
}
