// Comm-window video. Art comes from the private WC2 folder (globalThis.WC2_COMMS),
// so nothing here contains game data. One small WebGL pass does the screen look.
const W=568,H=512
// Mouth pictures as WC2 stores them, 24 to 36.
const REST=24,SHAPE={a:27,e:26,i:29,o:28,u:30,y:29,w:30,r:28,m:31,b:31,p:31,f:33,v:33,l:34,s:29,z:29,c:29,x:29,
 t:25,d:25,n:25,k:35,g:35,h:32,j:28,q:30,'th':33,'sh':28,'ch':28,'oo':30,'ee':29,'ou':27,'ai':32,'ay':32,'ow':27,'er':28,'ea':29,'ar':27}
const WEIGHT=s=>/^[aeiouy]/.test(s)?1.55:s==='m'||s==='b'||s==='p'?.95:.7
export function shapes(text){
 const out=[]
 for(const word of text.toLowerCase().match(/[a-z']+|[.,;!?-]+/g)??[]){
  if(!/[a-z]/.test(word)){out.push({gap:true,w:/[.!?]/.test(word)?2.2:1.3,m:REST});continue}
  let k=word.replace(/'/g,'').replace(/(?<=[a-z]{2}[^aeiou])e$/,'').replace(/ck/g,'k').replace(/([a-z])\1/g,(m,c)=>c==='e'||c==='o'?m:c).replace(/igh/g,'ai')
  for(let i=0;i<k.length;){
   const s=SHAPE[k.slice(i,i+2)]&&k.length>=i+2?k.slice(i,i+2):k[i]
   out.push({w:WEIGHT(s),m:SHAPE[s]??35});i+=s.length
  }
 }
 return out
}
// Loudness of a mono clip in 100 steps per second.
export function loudness(samples,rate){
 const n=Math.round(rate/100),out=[]
 for(let i=0;i<samples.length;i+=n){let e=0,c=0;for(let j=i;j<i+n&&j<samples.length;j++,c++)e+=samples[j]**2;out.push(Math.sqrt(e/c))}
 const peak=out.slice().sort((a,b)=>a-b)[Math.floor(out.length*.95)]||1
 return out.map((v,i)=>Math.min(1,((out[i-1]??v)+v+(out[i+1]??v))/3/peak))
}
// Spread the text's mouth shapes over the voiced part of the recording. With no
// recording (browser speech), pass only a duration and the line is spread evenly.
export function lipsync(text,{samples,rate,duration}={}){
 const env=samples?loudness(samples,rate):Array(Math.round((duration??text.length*.065)*100)).fill(.8)
 const list=shapes(text).filter((s,i,a)=>!(s.gap&&i===a.length-1)),total=list.reduce((n,s)=>n+s.w,0)
 const voiced=env.map(v=>v>.1?.35+v:.02),sum=voiced.reduce((a,b)=>a+b,0),track=[]
 let used=0,i=0,until=list[0]?.w??0
 for(let t=0;t<env.length;t++){
  used+=voiced[t]/sum*total
  while(used>until&&i<list.length-1)until+=list[++i].w
  track.push(!list.length||env[t]<.07?REST:env[t]<.2&&list[i].m===27?35:list[i].m)
 }
 // Drawn mouths hold for at least 60 ms, as a hand-timed exposure sheet would.
 for(let t=0;t<track.length;t++){const k=Math.floor(t/6)*6;track[t]=track[Math.min(k+3,track.length-1)]}
 return {env,duration:env.length/100,at:t=>track[Math.floor(t*100)]??REST,level:t=>env[Math.floor(t*100)]??0}
}
const vert='attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;uv.y=1.-uv.y;gl_Position=vec4(p,0,1);}'
const frag=`precision highp float;varying vec2 uv;uniform sampler2D tex;uniform float t,signal,mono;uniform vec2 px;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 at(vec2 p){return texture2D(tex,clamp(p,0.,1.)).rgb;}
void main(){
 vec2 q=uv-.5;q*=1.+.045*dot(q,q)*2.;vec2 p=q+.5;
 float loss=1.-signal,row=floor(p.y*128.),f=floor(t*24.);
 // Tearing while the link opens, closes or breaks up.
 p.x+=(h(vec2(floor(p.y*18.),f))-.5)*loss*.34*step(.35,h(vec2(floor(p.y*18.),f+7.)));
 p.x+=sin(p.y*40.+t*3.)*.0004+.004*smoothstep(.012,0.,abs(fract(p.y-t*.11)-.5));
 p.y+=loss*loss*.12*(h(vec2(f,3.))-.5);
 float ca=.0011+.012*loss+.0022*dot(q,q)*4.;
 vec3 c=vec3(at(p+vec2(ca,0)).r,at(p).g,at(p-vec2(ca,0)).b);
 // A narrow video channel smears sideways, which also softens the painted edges.
 c=c*.4+(at(p+vec2(px.x*1.8,0))+at(p-vec2(px.x*1.8,0)))*.2+(at(p+vec2(px.x*4.,0))+at(p-vec2(px.x*4.,0)))*.1;
 // Bloom from the brighter parts of the picture.
 vec3 g=vec3(0);for(int i=0;i<12;i++){float a=float(i)*.5236;vec2 d=vec2(cos(a),sin(a));g+=max(at(p+d*px*9.)-.42,0.)+max(at(p+d*px*20.)-.42,0.)*.6;}
 c+=g/12.*.42;
 // Film grade: pull the VGA orange toward skin, cool shadows, soft shoulder.
 float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,.72);
 c.r*=.97;c.b+=.035*(1.-l);c=mix(c,c*vec3(.8,.97,1.16),.75*(1.-smoothstep(.05,.6,l)));
 c=c*1.08/(c*.22+.92);c=pow(c,vec3(1.06));
 // Phosphor: near-black green, through the tube's main green, to a pale hot core.
 float k=smoothstep(.0,1.,pow(l,.9)*.96);
 vec3 green=mix(mix(vec3(.004,.035,.014),vec3(.10,.50,.13),smoothstep(0.,.5,k)),vec3(.62,1.,.50),smoothstep(.42,1.,k));
 c=mix(c,green,mono);
 float line=.5+.5*cos(p.y*6.2832*128.);c*=.74+.34*line;
 c*=1.+.05*sin(t*61.)*loss+.035*smoothstep(.07,0.,abs(fract(p.y*.5-t*.16)-.25));
 float n=h(uv*vec2(568.,512.)+fract(t)*91.);c+=(n-.5)*.045;
 c=mix(c,vec3(n*.5+.12*line)*vec3(.62,.9,1.),smoothstep(.15,1.,loss)*(.5+.5*h(vec2(row*.13,f))));
 c*=1.-1.15*pow(length(q)*1.12,3.2);c+=vec3(.004,.012,.018);
 vec2 e=smoothstep(vec2(0),vec2(.008),p)*smoothstep(vec2(0),vec2(.008),1.-p);gl_FragColor=vec4(c*e.x*e.y,1);}`
export function createCommVideo(art=globalThis.WC2_COMMS){
 if(!art)return null
 const canvas=document.createElement('canvas'),raw=document.createElement('canvas')
 canvas.width=raw.width=W;canvas.height=raw.height=H
 const c=raw.getContext('2d'),gl=canvas.getContext('webgl',{preserveDrawingBuffer:true})
 if(!gl)return null
 const prog=gl.createProgram()
 for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(prog,s)
 }
 gl.linkProgram(prog);gl.useProgram(prog)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
 gl.enableVertexAttribArray(0);gl.bindAttribLocation(prog,0,'p');gl.vertexAttribPointer(gl.getAttribLocation(prog,'p'),2,gl.FLOAT,false,0,0)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 const u=Object.fromEntries(['t','signal','mono','px'].map(n=>[n,gl.getUniformLocation(prog,n)])),images=new Map()
 const load=(key,url)=>{let i=images.get(key);if(!i){i=new Image();i.src=url;images.set(key,i)}return i}
 const ready=(name,room)=>Promise.all([load(name,art.crew[name].atlas).decode(),load('/'+room,art.rooms[room]).decode()])
 // t: scene clock in seconds. talk: lipsync() result. since: seconds into the line.
 function draw({name,room,t,talk,since=0,mood=7,signal=1,mono=.86}){
  const a=art.crew[name],img=a&&load(name,a.atlas),back=art.rooms[room]&&load('/'+room,art.rooms[room])
  if(!img?.complete||!img.naturalWidth)return null
  const seed=[...name].reduce((n,ch)=>n+ch.charCodeAt(0),0),lv=talk?.level(since)??0
  const x=Math.sin(t*.9+seed)*3.2+Math.sin(t*2.3+seed)*1.1,y=Math.sin(t*1.3+seed*2)*2.2-lv*3.4
  c.setTransform(1,0,0,1,0,0);c.fillStyle='#0a1118';c.fillRect(0,0,W,H)
  if(back?.complete&&back.naturalWidth)c.drawImage(back,-76-x*1.5,-8-y*.6,735,523)
  c.fillStyle='rgba(6,12,20,.34)';c.fillRect(0,0,W,H)
  c.setTransform(1.035,0,0,1.035,-10+x,y-2);c.translate(W/2,H);c.rotate(Math.sin(t*.7+seed)*.006+lv*.004);c.translate(-W/2,-H)
  c.drawImage(img,0,0,W,H,0,0,W,H)
  const patch=p=>p&&c.drawImage(img,p[0],p[1],p[2],p[3],p[4],p[5],p[2],p[3])
  const beat=(t*.31+seed*.17)%1,blink=beat<.035||(beat>.5&&beat<.53&&seed%2)
  patch(a.eyes[blink?9:mood]);patch(a.mouths[talk?talk.at(since):REST])
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,raw);gl.viewport(0,0,W,H)
  gl.uniform1f(u.t,t%600);gl.uniform1f(u.signal,signal);gl.uniform1f(u.mono,mono);gl.uniform2f(u.px,1/W,1/H)
  gl.drawArrays(gl.TRIANGLES,0,3)
  return canvas
 }
 return {canvas,draw,ready,has:n=>!!art.crew[n]}
}
// Recorded lines register here, so the mouth follows the real voice. A line
// without a recording gets an even, text-only estimate.
const heard=new Map()
export function hear(name,text,clip){heard.set(name+'|'+text,lipsync(text,clip))}
export function spoken(name,text){
 const key=name+'|'+text
 if(!heard.has(key))heard.set(key,lipsync(text))
 return heard.get(key)
}

// Read the audio clock at draw time. A decoded or booked call isn't on air yet.
let playback=()=>null
export function connectPlayback(read){playback=read}
export function onAir(){return playback()}
export function transmission(name,text,since){
 const who=name.replace(/^Major /,''),talk=spoken(who,text)
 return {name,who,text,talk,since,duration:talk.duration}
}
// Jaw travel and lip rounding for the same mouth shapes as the video feed.
const opening=[0,.24,.64,1,.75,.32,.45,0,.84,.12,.43,.36,.25]
export function articulation(line){
 if(!line)return null
 const {talk,since}=line
 let jaw=0,round=0
 // Blend neighbouring exposures to ease through consonants and short pauses.
 for(let i=-2;i<=2;i++){
  const t=since+i*.02,m=talk.at(t),weight=(3-Math.abs(i))/9
  jaw+=weight*(opening[m-REST]??0)*Math.min(1,talk.level(t)*2.5)**.5
  if(m===28||m===30)round+=weight
 }
 return {jaw,round}
}
export function speaking(name){
 const line=onAir()
 return line?.who===name?articulation(line):null
}
