import {watch} from './heads.js'
import {commandStaff,pilots,types} from './campaign.js'
import {fatigue,friend} from './careers.js'
import {deckTask} from './deck.js'
import {systemOf} from './systems.js'
import {crewPhoto} from './instruments.js'

function cell(parent,tag,text){
 const node=document.createElement(tag)
 node.textContent=text
 parent.append(node)
 return node
}

export function crewReports(dialog,canvas,s,craft,world){
 const get=id=>dialog.querySelector('#'+id)
 const directory=get('directory'),bio=get('bio'),details=get('details'),log=get('history')
 const ctx=canvas.getContext('2d'),ref=new Image()
 let who=craft[0].pilot.callsign,angle=-.3,zoom=1,helmet=false,compare=false,last=''
 const pilot=()=>[...craft.map(a=>a.pilot),...s.ops.pool].find(p=>p.callsign===who)
 const buttons=new Map()
 for(const [group,names] of [['Air wing',pilots.map(p=>p[1])],['Command',[...watch,'Sparks','Tolwyn']]]){
  cell(directory,'small',group)
  for(const name of names){
   const b=cell(directory,'button',name)
   buttons.set(name,b)
   b.onclick=()=>{who=name;open()}
  }
 }
 function paint(){
  if(!dialog.open||get('files').hidden)return
  const p=pilot(),reference=ref.complete&&ref.naturalWidth
  canvas.width=compare?960:480
  canvas.height=compare?417:384
  ctx.fillStyle='#102536';ctx.fillRect(0,0,canvas.width,canvas.height)
  crewPhoto(ctx,0,who,angle,!!p&&helmet,zoom)
  if(compare){
   if(reference)ctx.drawImage(ref,0,0,568,512,507,0,426,384)
   else crewPhoto(ctx,480,who,angle+Math.PI*.5,!!p&&helmet,zoom)
   ctx.fillStyle='#91e6ea';ctx.font='16px Consolas'
   ctx.fillText('CONCORDIA',16,407)
   ctx.fillText(reference?'COMM ART':'PROFILE',496,407)
  }
  get('gear').hidden=!p
  get('gear').classList.toggle('on',helmet)
  get('identity').classList.toggle('compare',compare)
  get('compare').textContent=compare?'Return to file':'Compare portraits'
 }
 ref.onload=()=>{if(compare)paint()}
 function open(){
  get('photo').append(canvas)
  for(const [name,b] of buttons){
   b.classList.toggle('on',name===who)
   b.setAttribute('aria-pressed',String(name===who))
  }
  canvas.setAttribute('aria-label',who+' portrait')
  const src=globalThis.WC2_COMMS?.crew[who]?.atlas
  if(src)ref.src=src
  else ref.removeAttribute('src')
  angle=-.3;zoom=1;last=''
  get('dossier').scrollTop=0
  paint();update()
  buttons.get(who).scrollIntoView({block:'nearest'})
 }
 get('gear').onclick=()=>{helmet=!helmet;paint()}
 get('compare').onclick=()=>{compare=!compare;paint()}
 canvas.onpointerdown=e=>{if(!get('files').hidden)canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
  if(!canvas.hasPointerCapture(e.pointerId))return
  angle-=e.movementX*.012;paint()
 }
 canvas.onwheel=e=>{
  if(get('files').hidden)return
  e.preventDefault()
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?384:1)
  zoom=Math.max(1,Math.min(2.35,zoom*Math.exp(-delta*.0016)))
  paint()
 }
 canvas.ondblclick=()=>{zoom=1;angle=-.3;paint()}
 function update(){
  const p=pilot(),fields=[],meters=[]
  let name,status,entries,role
  if(p){
   const a=craft.find(a=>a.pilot===p),rest=fatigue(p,world.tick)
   const [mate,count]=friend(p)??[],c=p.career
   name=p.name
   role=a?.frame?types[a.type]:'Reserve'
   status=a?.away?systemOf(a.away).name:!a?'In reserve':a.mode==='bay'&&!p.available?'Off duty':
    ({launch:'Launching',patrol:'Flying',return:'Inbound',land:'Landing'})[a.mode]??deckTask(a)
   meters.push(['Morale',c.morale],['Confidence',c.confidence])
   fields.push(['Sorties',p.sorties],['Kills',c.kills??0],['Experience',p.experience+' XP'],['Awards',p.duty?.commendations??0],['Setbacks',c.setbacks],
    ['Temperament',c.trait],['Preference',c.preference],['Wingmate',mate?mate+' ×'+count:'Unpaired'],['Rest',rest?rest+' s remaining':'Rested'])
   entries=c.record
  }else{
   const officer=s.ops.officers[watch.indexOf(who)]
   const key=officer?.role??(who==='Sparks'?'deck':'fleet')
   const staff=s.command.staff[key]
   name=commandStaff[key]??officer.rank+' '+officer.name
   role=staff.domain
   status=officer?.task??staff.pending??staff.intent
   fields.push(['Assignment',staff.intent],['Pending',staff.pending??'None'])
   entries=staff.history.map(e=>new Date(e.tick/60*1000).toISOString().slice(11,19)+'   '+e.text)
  }
  const key=JSON.stringify([name,role,status,fields,meters,entries])
  if(key===last)return
  last=key
  bio.replaceChildren();details.replaceChildren();log.replaceChildren()
  cell(bio,'small',role+'  /  '+status)
  cell(bio,'h3',who)
  cell(bio,'p',name)
  for(const [label,value] of meters){
   const row=cell(bio,'div','')
   cell(row,'span',label);cell(row,'strong',value)
   const bar=cell(row,'progress','')
   bar.max=100;bar.value=value;bar.setAttribute('aria-label',label)
  }
  details.classList.toggle('officer',!p)
  for(const [label,value] of fields){
   const field=cell(details,'div','')
   cell(field,'small',label);cell(field,'span',value)
  }
  cell(log,'small',p?'Service record':'Watch log')
  for(const entry of [...entries].reverse())cell(log,'p',entry)
  if(!entries.length)cell(log,'p',p?'No missions recorded yet.':'No dispatches this watch.')
 }
 return {open,update}
}
