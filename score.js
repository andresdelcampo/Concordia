// An original battle score that follows the fight. It is written out below as
// notes and played by a small synthesised orchestra: horns and low brass,
// strings, timpani, snare and cymbals. The music only ever changes on a bar line.
//
//  tension  a raid is inbound            battle   rounds are flying
//  edge     the fight hangs in balance   triumph  most of the raiders are gone
const rate=44100,tau=2*Math.PI,tempo=138,beat=60/tempo,bar=4*beat

const noiseFrom=seed=>()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1
const names={C:0,D:2,E:4,F:5,G:7,A:9,B:11}
const midi=n=>{const [,k,s,o]=/^([A-G])([#b]?)(-?\d)$/.exec(n);return 12*(+o+1)+names[k]+(s==='#'?1:s==='b'?-1:0)}
const hertz=m=>440*2**((m-69)/12)

// ------------------------------------------------------------ the players
// One cycle of a tone at several degrees of brightness. Loud brass is bright
// brass, so the envelope moves through these tables.
const size=2048,shades=[1.6,3,5.5,10,18,32]
const tables={}
function table(kind,hz){
 const top=Math.min(64,Math.floor(11000/hz)),key=kind+top
 return tables[key]??=shades.map(shade=>{
  const t=new Float32Array(size+1)
  for(let k=1;k<=top;k++){
   let a=k**(kind==='brass'?-.55:-.95)*Math.exp(-k/shade)
   // A trace of the body of the instrument.
   const f=k*hz
   a*=kind==='brass'?1+1.3*Math.exp(-(((f-950)/650)**2)):1+.8*Math.exp(-(((f-420)/240)**2))+.7*Math.exp(-(((f-2500)/900)**2))
   const phase=k*k*.37
   for(let i=0;i<=size;i++)t[i]+=a*Math.sin(tau*k*i/size+phase)
  }
  let top_=0;for(const v of t)top_+=v*v
  const gain=1/Math.sqrt(top_/size)
  return t.map(v=>v*gain)
 })
}
function section(kind,hz,seconds,{players,detune,attack,shade,release=.18,vibrato=.0035,noise=0}){
 const n=Math.ceil((seconds+release)*rate),out=new Float32Array(n),tone=table(kind,hz),random=noiseFrom(Math.round(hz*100))
 for(let p=0;p<players;p++){
  const tune=1+detune*(players>1?2*p/(players-1)-1:0)+detune*.3*random(),late=.016*Math.abs(random())
  const speed=5.1+.7*random(),turn=random()*3
  let phase=size*Math.abs(random()),breath=0
  for(let i=Math.floor(late*rate);i<n;i++){
   const t=i/rate-late
   const wave=1+vibrato*Math.sin(tau*speed*t+turn)*Math.min(1,t*1.6)
   phase+=hz*tune*wave*size/rate
   if(phase>=size)phase-=size
   const loud=Math.min(1,t/attack)*Math.min(1,Math.max(0,(n/rate-late-t)/release))
   const b=Math.max(0,Math.min(shades.length-1.001,shade(t)*loud)),lo=Math.floor(b),f=b-lo,at=phase|0,u=phase-at
   const a=tone[lo][at]+(tone[lo][at+1]-tone[lo][at])*u,c=tone[lo+1][at]+(tone[lo+1][at+1]-tone[lo+1][at])*u
   breath+=.3*(random()-breath)
   out[i]+=(a+(c-a)*f+noise*breath*Math.exp(-t*26))*loud
  }
 }
 return level(out)
}
function level(data,to=.8){
 let top=0;for(const v of data)top=Math.max(top,Math.abs(v))
 for(let i=0;i<data.length;i++)data[i]*=to/(top||1)*Math.min(1,(data.length-1-i)/300)
 return data
}
function struck(seconds,play){
 const data=new Float32Array(Math.ceil(seconds*rate))
 for(let i=0;i<data.length;i++)data[i]=play(i/rate)
 return level(data)
}
const pitched={
 // lowest and highest sampled note, then how to play one
 horns:[50,77,m=>section('brass',hertz(m),2.9,{players:4,detune:.0032,attack:.045,shade:t=>2.5+1.5*Math.exp(-t*5),noise:.3})],
 trumpets:[57,84,m=>section('brass',hertz(m),2.2,{players:3,detune:.0026,attack:.022,shade:t=>3.6+1.2*Math.exp(-t*9),noise:.4})],
 trombones:[33,62,m=>section('brass',hertz(m),2.4,{players:4,detune:.003,attack:.028,shade:t=>3.7+1.3*Math.exp(-t*7),noise:.4,vibrato:.0012})],
 strings:[43,86,m=>section('strings',hertz(m),3.6,{players:7,detune:.0062,attack:.16,shade:()=>4,release:.3,vibrato:.0052})],
 celli:[26,62,m=>section('strings',hertz(m),.34,{players:6,detune:.005,attack:.008,shade:t=>4.7*Math.exp(-t*3.2)+.4,release:.14,vibrato:0,noise:2.2})]
}
const drums={
 timpani:()=>{const r=noiseFrom(5);return struck(1.9,t=>{
  let v=0;for(const [k,a,d] of [[1,1,.75],[1.504,.55,.5],[1.742,.3,.34],[2,.34,.38],[2.245,.2,.24]])v+=a*Math.sin(tau*73.42*k*t*(1+.016*Math.exp(-t*22)))*Math.exp(-t/d)
  return (v+.5*r()*Math.exp(-t*170))*Math.min(1,t*1200)})},
 taiko:()=>{const r=noiseFrom(9);let low=0;return struck(1.3,t=>{low+=.05*(r()-low);return Math.tanh(1.6*(Math.sin(tau*(52*t+2.1*(1-Math.exp(-t*19))))*Math.exp(-t*5.2)+low*3.4*Math.exp(-t*21)))})},
 snare:()=>{const r=noiseFrom(13);let low=0;return struck(.32,t=>{const n=r();low+=.34*(n-low);return (n-low)*Math.exp(-t*19)*.9+(Math.sin(tau*186*t)+.6*Math.sin(tau*331*t))*Math.exp(-t*34)*.6})},
 cymbal:()=>{const r=noiseFrom(17);let low=0;return struck(3.4,t=>{
  const n=r();low+=.52*(n-low);let ring=0
  for(const [f,a] of [[3170,.2],[4411,.17],[5683,.15],[7219,.12],[8837,.1]])ring+=a*Math.sin(tau*f*t+3*Math.sin(tau*f*.271*t))
  return ((n-low)+ring)*(Math.exp(-t*1.55)*.55+Math.exp(-t*9)*.6)*Math.min(1,t*500)})},
 swell:()=>{const r=noiseFrom(19);let low=0;return struck(1.75,t=>{const n=r();low+=.5*(n-low);return (n-low)*(t/1.74)**3.2*Math.min(1,(1.75-t)*60)})}
}

// --------------------------------------------------------------- the notes
// Melodies as "note:beats", with - for a rest. Chords are named by bar.
const line=text=>{
 let at=0
 return text.trim().split(/\s+/).filter(w=>w!=='|').map(w=>{
  const [n,d]=w.split(':'),note={at,beats:+d,m:n==='-'?null:midi(n)}
  at+=+d
  return note
 }).filter(n=>n.m!=null)
}
const chords={
 Dm:['D','F','A'],Gm:['G','Bb','D'],Bb:['Bb','D','F'],C:['C','E','G'],A:['A','C#','E'],Asus:['A','D','E'],
 Eb:['Eb','G','Bb'],F:['F','A','C'],D:['D','F#','A'],Ddim:['D','F','Ab'],Am:['A','C','E']
}
// The driving figure in the low strings: three, three and two.
const drive=[0,0,0,0,0,0,1,0,0,0,2,0,0,0,1,0],accent=[1,.5,.55,.95,.5,.55,.95,.5,1,.5,.6,.95,.5,.5,.9,.6]
const march=[.9,0,.28,.28,.7,0,.3,0,.85,0,.28,.28,.75,.3,.55,.35]
const sections={
 tension:{bars:['Dm','Dm','Bb','Ddim'],low:.34,pads:.5,drums:'pulse',
  horns:line('D4:3 - :1 | -:4 | F4:2 E4:2 | D4:3 -:1'.replace('- :1','-:1'))},
 battle:{bars:['Dm','Dm','Bb','C','Dm','Gm','Asus','A'],low:.85,pads:.34,drums:'march',
  horns:line(`D4:1.5 A4:.5 A4:1 G4:.5 F4:.5 | E4:1 F4:.5 G4:.5 A4:2 | Bb4:1.5 A4:.5 G4:1 F4:1 | G4:1.5 E4:.5 C4:1 E4:1
   D4:1.5 A4:.5 D5:1.5 C5:.5 | Bb4:1 A4:.5 G4:.5 Bb4:2 | A4:3 G4:.5 F4:.5 | E4:2 C#4:2`)},
 edge:{bars:['Dm','Eb','Dm','Eb','Gm','Eb','Ddim','A'],low:1,pads:.3,drums:'heavy',stabs:true,
  trumpets:line(`-:2 A4:.5 A4:.5 D5:1 | -:2 Bb4:.5 Bb4:.5 Eb5:1 | -:2 A4:.5 D5:.5 F5:1 | Eb5:1.5 D5:.5 Bb4:2
   -:2 D5:.5 D5:.5 G5:1 | -:2 Bb4:.5 Eb5:.5 G5:1 | F5:1.5 D5:.5 Ab4:1 F5:1 | E5:2 C#5:1 A4:1`)},
 triumph:{bars:['Bb','C','Dm','Dm','Bb','C','D','D'],low:.75,pads:.5,drums:'march',
  horns:line(`D4:2 F4:1 Bb4:1 | G4:2 C5:1 E4:1 | F4:3 E4:.5 D4:.5 | D4:1 A4:3 | Bb4:2 D4:1 F4:1 | E4:2 D4:1 C4:1 | D4:4 | F#4:2 A4:2`),
  trumpets:line(`D5:2 C5:1 Bb4:1 | C5:1.5 D5:.5 E5:2 | F5:3 E5:.5 D5:.5 | D5:1 A4:3 | Bb4:2 D5:1 F5:1 | E5:2 D5:1 C5:1 | D5:4 | D5:2 A4:1 D5:1`)},
 won:{bars:['Bb','C','D','D'],low:0,pads:.8,drums:'end',once:true,
  horns:line('F4:1.5 G4:.5 Bb4:2 | G4:1.5 A4:.5 C5:2 | A4:4 | A4:3 -:1'),trumpets:line('Bb4:1.5 C5:.5 D5:2 | C5:1.5 D5:.5 E5:2 | F#5:4 | D5:3 -:1')},
 lost:{bars:['Gm','Dm','Asus','Dm'],low:0,pads:.9,drums:'toll',once:true,
  horns:line('D4:2 Bb4:2 | A4:3 F4:1 | E4:2 D4:1 C4:1 | D4:4')}
}
const near=(letter,low)=>{let m=midi(letter+'1');while(m<low)m+=12;return m}
// Every note of one bar: [instrument, pitch or null, beat, beats, loudness].
export function writeBar(name,index){
 const part=sections[name],i=index%part.bars.length,chord=chords[part.bars[i]],notes=[]
 const add=(...n)=>notes.push(n)
 const root=near(chord[0],33)
 if(part.low)for(let k=0;k<16;k++){
  const step=chord[drive[(k+(i%4===3?5:0))%16]]
  add('celli',near(step,33)+(k%8===6?12:0),k/4,.25,part.low*accent[k])
  if(name==='edge'&&k%2===0)add('celli',near(step,45),k/4,.25,part.low*.6*accent[k])
 }
 // Strings hold the harmony, moving as little as they can.
 for(const [j,n] of chord.entries()){
  add('strings',near(n,57),0,4,part.pads*(j?.8:1))
  if(name!=='tension')add('strings',near(n,69),0,4,part.pads*.62)
 }
 if(name!=='tension')add('trombones',root,0,part.stabs?1:name==='won'||name==='lost'?4:2.6,.62)
 if(part.stabs)for(const [at,loud] of [[0,1],[1.5,.85],[3,.9]])for(const n of chord)add('trombones',near(n,45),at,.45,.5*loud)
 for(const who of ['horns','trumpets'])for(const n of part[who]??[])if(n.at>=i*4&&n.at<i*4+4){
  add(who,n.m,n.at-i*4,n.beats,who==='horns'?name==='tension'?.5:.95:.72)
  if(who==='horns'&&name==='battle'&&index%16>=8)add('trumpets',n.m+12,n.at-i*4,n.beats,.5)
 }
 const d=part.drums
 if(d==='pulse'){add('taiko',null,0,1,.55);add('taiko',null,.75,1,.32);if(i===3)add('swell',null,0,4,.3)}
 if(d==='march'||d==='heavy'){
  add('timpani',root%12===2||root%12===9?root:38,0,1,.85);add('timpani',38,2.5,1,.55);if(i%2)add('timpani',33+12,3.5,1,.6)
  add('taiko',null,0,1,.8);add('taiko',null,1.5,1,.55);add('taiko',null,3,1,d==='heavy'?.8:.5)
  for(let k=0;k<16;k++){const v=march[k]*(d==='heavy'?1:.8);if(v)add('snare',null,k/4,.25,v*.55)}
  if(i===0)add('cymbal',null,0,4,.6)
  if(i===part.bars.length-1){add('swell',null,0,4,.45);for(let k=8;k<16;k++)add('snare',null,k/4,.25,.2+.05*(k-8));add('timpani',45,3,1,.7);add('timpani',45,3.5,1,.8)}
 }
 if(d==='end'&&i<3){add('timpani',38,0,1,.9);add('cymbal',null,0,4,i===2?.8:.45);if(i===2)for(let k=0;k<12;k++)add('timpani',38,k/4,.5,.7-.05*k)}
 if(d==='toll'){add('timpani',i===2?45:38,0,2,.7);add('taiko',null,0,2,.5)}
 return notes
}
const spot={horns:[-.35,.62,.5],trumpets:[.28,.4,.42],trombones:[.42,.5,.35],strings:[-.1,.26,.5],celli:[.2,.5,.22],
 timpani:[.12,.62,.4],taiko:[0,.75,.35],snare:[-.14,.34,.3],cymbal:[.3,.3,.4],swell:[.25,.3,.4]}
const longest={horns:2.9,trumpets:2.2,trombones:2.4,strings:3.6}

export function battleScore(audio,{immediate=false}={}){
 const samples=new Map(),master=audio.createGain(),fader=audio.createGain(),wet=audio.createGain(),glue=audio.createDynamicsCompressor()
 master.gain.value=0;fader.gain.value=1
 glue.threshold.value=-14;glue.ratio.value=3
 master.connect(glue).connect(fader).connect(audio.destination)
 const hall=audio.createBuffer(2,Math.ceil(audio.sampleRate*2.9),audio.sampleRate)
 for(let c=0;c<2;c++){
  const random=noiseFrom(77+c*991),data=hall.getChannelData(c);let low=0
  for(let i=0;i<data.length;i++){const t=i/audio.sampleRate;low+=(.16+.5*Math.exp(-t*2.2))*(random()-low);data[i]=low*Math.exp(-t*2.1)*Math.min(1,Math.max(0,t-.018)*90)}
 }
 const room=audio.createConvolver();room.buffer=hall;wet.connect(room).connect(master)
 const place=Object.fromEntries(Object.entries(spot).map(([name,[pan,gain,send]])=>{
  const g=audio.createGain(),p=audio.createStereoPanner(),w=audio.createGain()
  g.gain.value=gain;p.pan.value=pan;w.gain.value=send
  g.connect(p).connect(master);p.connect(w).connect(wet)
  return [name,g]
 }))
 const key=(who,m)=>{
  if(drums[who])return [who,m==null?0:m-38]
  const [low,high]=pitched[who],base=Math.max(low,Math.min(high,low+Math.round((m-low)/3)*3))
  return [who+base,m-base,base]
 }
 const make=(who,base)=>{
  const data=drums[who]?drums[who]():pitched[who][2](base),b=audio.createBuffer(1,data.length,rate)
  b.copyToChannel(data,0)
  return b
 }
 // The orchestra is tuned up in quiet moments; only what the score needs.
 const todo=new Map()
 for(const name of Object.keys(sections))for(let i=0;i<16;i++)for(const [who,m] of writeBar(name,i)){const [id,,base]=key(who,m);todo.set(id,[who,base])}
 const idle=globalThis.requestIdleCallback??(f=>setTimeout(f,40))
 const prepare=()=>{
  const first=todo.entries().next()
  if(first.done)return
  const [id,[who,base]]=first.value
  samples.set(id,make(who,base));todo.delete(id)
  if(immediate)prepare();else idle(prepare)
 }
 function play(t,[who,m,at,beats,loud]){
  const [id,shift]=key(who,m),buffer=samples.get(id)
  if(!buffer)return
  const v=audio.createBufferSource(),g=audio.createGain(),when=t+at*beat+(who==='celli'||who==='snare'?.004*Math.random():0)
  v.buffer=buffer;v.playbackRate.value=2**(shift/12)
  g.gain.value=loud*.42
  v.connect(g).connect(place[who])
  if(longest[who]){
   const end=when+beats*beat*.94
   g.gain.setValueAtTime(loud*.42,when);g.gain.setValueAtTime(loud*.42,end);g.gain.setTargetAtTime(0,end,.055)
   v.start(when);v.stop(end+.35)
  }else v.start(when)
  v.onended=()=>{v.disconnect();g.disconnect()}
 }
 let now=null,index=0,next=0,started=false
 return {
  prepare(){if(!started){started=true;if(immediate)prepare();else idle(prepare)}},
  get ready(){return started&&!todo.size},
  playBar(name,i,t){for(const n of writeBar(name,i))play(t,n)},
  master,fader,bar,
  // Called once a frame with the mood the fight calls for, or null.
  update(mood,quiet=1){
   if(audio.state!=='running')return
   const t=audio.currentTime
   fader.gain.setTargetAtTime(quiet,t,.25)
   if(!mood&&!now)return
   this.prepare()
   if(!this.ready)return
   if(t<next-.3)return
   // The next bar line is near: decide what it plays.
   const part=now&&sections[now],over=part?.once&&index>=part.bars.length
   if(over)now=null
   else if(part?.once){/* let an ending finish */}
   else if(mood!==now&&(!now||!mood||now==='tension'||sections[mood]?.once||index%4===0)){now=mood;index=0}
   if(!now){master.gain.setTargetAtTime(0,t+.3,.8);return}
   if(next<t){next=t+.06}
   master.gain.setTargetAtTime(1,Math.max(t,next-.2),index?.05:.12)
   this.playBar(now,index++,next)
   next+=bar
  },
  silence(){now=null;next=0;master.gain.cancelScheduledValues(0);master.gain.setTargetAtTime(0,audio.currentTime,.06)}
 }
}
export const movements=Object.fromEntries(Object.entries(sections).map(([k,v])=>[k,v.bars.length]))

// What the fight calls for, from the battle itself. Keeps a little memory of
// its own, because the music should not stop at every lull.
export function battleMood(){
 let fired=-1e9,was=0,ended=-1e9,verdict=null,seen=null
 return (s,clock)=>{
  const groups=[s.raid,s.skirmish].filter(g=>g&&g.system===s.system)
  const ships=groups.flatMap(g=>g.ships),live=ships.filter(a=>!a.gone&&!a.destroyed&&a.doom==null)
  if(seen!==s.system||clock<fired){seen=s.system;fired=-1e9;was=0;verdict=null;ended=-1e9}
  if(s.jump?.phase==='jump')return null
  const close=live.some(a=>Math.hypot(a.x-s.x,a.z-s.z)<2600||a.local)
  if(live.length&&groups.some(g=>g.effects.some(e=>e.mounts&&!e.stray&&!e.shell)))fired=clock
  const lost=groups.some(g=>g.done&&g.kills<g.ships.length&&g.effects.some(e=>e.blast>=70&&e.length&&e.blast===72))
  // A fight that is over ends with a last word.
  if(was&&!live.length&&clock-fired<14){verdict=groups.some(g=>g.kills)?'won':null;ended=clock}
  if(lost){verdict='lost';ended=clock}
  was=live.length
  if(verdict&&clock-ended<3)return verdict
  if(!live.length||!close)return null
  if(clock-fired>11)return groups.some(g=>g.warned||g.contact||g.split!=null||g===s.skirmish)&&groups.every(g=>g.leaving==null)?'tension':null
  const inbound=groups.some(g=>g.effects.some(e=>e.torpedo&&e.enemy))||live.some(a=>a.run?.lock>20)
  if(inbound||s.reactor.shields<45||live.some(a=>a.capital)&&clock%96>58)return 'edge'
  return ships.length>1&&live.length*2<=ships.length?'triumph':'battle'
 }
}
