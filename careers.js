import {history} from './storage.js'
import {pair} from './patrol.js'

const traits={
 Hobbes:['Honorable','supply','You held your place beside me. I will remember that.'],
 Spirit:['Composed','survey','I knew where you would be, even before I looked.'],
 Stingray:['Competitive','identify','Next time I get there first.'],
 Jazz:['Self-assured','identify','We might make a duet of this yet.'],
 Doomsday:['Pessimistic','supply','One more trip we were never going to survive.'],
 Downtown:['Eager','survey','Same wing tomorrow? I know those turns now.'],
 Shadow:['Cautious','supply','Good to hear a familiar voice out there.'],
 Maverick:['Adaptable','survey','You kept the formation tight all the way home.']
}
export const fatigue=(p,t)=>Math.max(0,Math.ceil(((p.duty?.restUntil??0)-t)/60))
export function personality(p){
 const [trait,preference]=traits[p.callsign]??['Steady','survey']
 const c=p.career??={confidence:60,morale:75,setbacks:0,record:[]}
 Object.assign(c,{trait,preference})
 if(![c.confidence,c.morale,c.setbacks].every(n=>Number.isSafeInteger(n)&&n>=0)||c.confidence>100||c.morale>100||
  !Array.isArray(c.record)||c.record.length>16||c.record.some(x=>typeof x!=='string'))throw Error('Invalid career')
}
export const friend=p=>Object.entries(p.duty?.bonds??{}).sort((a,b)=>b[1]-a[1])[0]
const bounded=n=>Math.min(100,Math.max(0,n))
export function debrief(p,mate,r,tick){
 const c=p.career,d=p.duty??={missions:0,commendations:0,bonds:{},restUntil:0}
 const success=r.reason==='Complete',likes=c.preference===(r.assignment??'survey')
 const title=r.title??'Nav patrol'
 d.last=title+' / '+r.reason
 d.restUntil=tick+60*(success?150:90)
 c.confidence=bounded(c.confidence+(success?3:r.reason==='Emergency'?-9:-3))
 c.morale=bounded(c.morale+(success?(likes?5:1):-5))
 if(success){
  d.missions++
  d.bonds[mate.callsign]=(d.bonds[mate.callsign]??0)+1
 }else c.setbacks++
 const count=d.bonds[mate.callsign]??0
 const milestone=success&&(d.missions===1?'First mission':count===3?'Trusted wingman':d.missions%5===0?d.missions+' missions':null)
 c.record.push([milestone,title,mate.callsign,r.reason].filter(Boolean).join(' · '))
 if(c.record.length>16)c.record.shift()
 if(success&&count%4===3)return mate.callsign+'. '+traits[p.callsign][2]
 if(!success&&r.reason==='Emergency')return 'Thanks for covering my return, '+mate.callsign+'.'
}

// Only exchange people on idle posts. Score the actual crew that could fly.
export function plan(s,craft,teams,tick,task){
 const reserves=s.ops.pool.filter(p=>p.available&&!fatigue(p,tick))
 const options=[]
 for(const team of teams){
  const flight=pair(craft,team),spare=[...reserves]
  const pilots=flight.map(a=>fatigue(a.pilot,tick)?spare.shift():a.pilot)
  if(pilots.some(p=>!p))continue
  const score=pilots.reduce((sum,p,i)=>sum+4*(p.duty?.missions??0)-
   (p.career.preference===task?2:0)-(friend(p)?.[0]===pilots[1-i].callsign?1:0)-
   (p.career.confidence+p.career.morale)/100,0)
  options.push({team,flight,pilots,score})
 }
 return options.sort((a,b)=>a.score-b.score)[0]
}
export function relieve(s,a,p,tick){
 const old=a.pilot
 s.ops.pool[s.ops.pool.indexOf(p)]=old
 old.assignment=null
 a.pilot=p;p.assignment=a.frame.id
 history(p,{tick,assigned:a.frame.id})
 history(old,{tick,relievedBy:p.id})
}
