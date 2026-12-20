// All timings are simulation ticks. Preflight can be unwound before clearance.
export const preflight=582,service=720
// Rail timings are in seconds. Keep the arm down throughout engine startup.
// railStop leaves the taxi to the launch mark at a walking pace on the deck.
export const railStop=8.25,railWait=.75
export const pointStart=-.35,pointEnd=-.1
export const ignition=pointStart-.52,armDown=ignition-.05
export const signalDuration=.24-armDown
export const railRelease=railStop+railWait+signalDuration
export function launchPower(u){
 const t=u-railRelease
 const rise=x=>{const f=Math.max(0,Math.min(1,x));return f*f*(3-2*f)}
 return .64*rise((t-ignition)/.12)+.36*rise(t/.2)
}
export const launchEnd=railRelease+3.05
export const laneClear=launchEnd-.6
// Seconds a surging fighter stays on station under Carrier Defense, long
// enough for the relief pair to taxi, launch and join first.
export const emergencyHold=launchEnd+17.8
// Entering the cockpit takes 2.3 s from the top of the steps: keep it unhurried.
export const boardingTick=93,seatedTick=351,canopyTick=423,startupTick=477
const cues={1:'walkout',[boardingTick]:'boarding',[canopyTick]:'canopy',[startupTick]:'startup',[preflight]:'clear'}
export function deckState(){return {prep:0,wave:0,retried:false}}
export function deckTask(a){
 if(!a.frame)return 'Transfer'
 if(a.fault)return ({surge:'Emergency',offline:'Shutdown',inspection:'Inspect',repair:'Repair'})[a.fault]
 if(a.mode!=='bay')return a.mode
 if(a.turnaround)return a.turnaround>540?'Shutdown':a.turnaround>120?'Inspection':'Stand clear'
 if(!a.deck.prep)return a.mission==='patrol'?'Queued':'Ready'
 if(a.mission!=='patrol')return 'Stand down'
 const t=a.deck.prep
 return t<boardingTick?'Walkout':t<seatedTick?'Boarding':t<canopyTick?'Helmet':t<startupTick?'Seal':t<preflight?'Start-up':'Cleared'
}
export function advanceDeck(a,emit){
 if(a.fault==='inspection'||a.fault==='repair')return
 if(a.turnaround){
  if(--a.turnaround===0){a.fuel=100;a.pilot.available=true;emit('ready',a.id)}
  else if(a.turnaround===540)emit('inspection',a.id)
  return
 }
 if(a.mode!=='bay')return
 const d=a.deck
 if(a.mission!=='patrol'||!a.pilot.available){d.prep=Math.max(0,d.prep-1);return}
 if(d.prep===preflight)return
 d.prep++
 const event=cues[d.prep]
 if(event)emit(event,a.id)
}
export const runway=i=>Math.sign(i%3-1)||(i%2?1:-1)
export function occupied(a,craft){
 return craft.some(b=>b!==a&&
  (b.mode==='land'||b.final||(b.mode==='launch'&&b.u<laneClear&&
   !(a.mode==='bay'&&b.i===(a.i^1)&&runway(b.stand)!==runway(a.stand)&&b.u>=.75))))
}
// The first pilot to line up on a busy lane is waved off once, and stays in
// the parked orbit for at least four seconds.
export function holdOff(a,blocked,emit){
 const d=a.deck
 if(d.wave)d.wave--
 else if(blocked&&!d.retried){d.wave=240;d.retried=true;emit('waveOff',a.id)}
}
