// The captain's gunsight: what WC2 draws on the glass and on the two screens,
// over the cockpit or the chase view.
import {Vector3} from 'three'
import {specs} from './wc2-data.js'
import {kps} from './campaign.js'
import {targetOf,contactsOf,tailing,leadPoint,bank,atStick,loadName,types,axes} from './stick.js'
import {incoming,magazine} from './missiles.js'
import {arm} from './combat.js'

const green='#63ff9c',red='#ff5a46',amber='#ffc247',blue='#6db7ff',dim='#2b6b4a'
const keys=[
 ['Mouse or arrows','Steer'],['Q / E','Roll'],['Shift or Tab','Afterburner'],['+ / −, wheel','Throttle'],
 ['Left button, Space','Guns'],['Right button, Enter','Fire missile'],['W','Next weapon'],['X','Chaff pod'],
 ['T / R','Next target / target in sight'],['B / F','Wingman: break and attack / form on my wing'],['A / H','Wingman: attack my target / help me out'],
 ['G / Y','Damage report / taunt'],['V','Cockpit or chase view'],['C','Look around in the cockpit'],['L','Return to base'],['P','Pause'],['I','Reverse up and down'],['Esc','Give the stick back'],['?','This list']]

export function stickView(){
 const glass=document.createElement('canvas'),c=glass.getContext('2d')
 glass.id='sight';glass.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2'
 document.getElementById('world').after(glass)
 glass.hidden=true
 const p=new Vector3(),eye=new Vector3(),look=new Vector3()
 let health=null,struck=-9,from=0,note='',noteUntil=0,help=true,helpUntil=null
 const text=(s,x,y,size,ink=green,align='left',weight=600)=>{
  c.font=weight+' '+size+'px "Bahnschrift","DIN Alternate","Arial Narrow",Arial,sans-serif';c.textAlign=align
  c.lineWidth=3;c.strokeStyle='#02080cb0';c.strokeText(s,x,y);c.fillStyle=ink;c.fillText(s,x,y)
 }
 const meter=(x,y,w,h,f,ink,n=16)=>{
  for(let i=0;i<n;i++){c.fillStyle=i/n<f-.001?ink:'#0c2a1ecc';c.fillRect(x+i*w/n,y,w/n-1.5,h)}
 }
 const centre=[0,0]
 return {
  centre,
  note(t,seconds=2.6){note=t;noteUntil=performance.now()+seconds*1000},
  toggleHelp(){help=!help;helpUntil=null},
  start(){help=true;helpUntil=null;health=null},
  hide(){glass.hidden=true},
  draw(camera,s,craft,controls,cockpit){
   const k=s.stick,a=craft[k.i],w=innerWidth,h=innerHeight,ratio=Math.min(2,devicePixelRatio),t=s.sectorTick,now=performance.now()
   glass.hidden=false
   if(glass.width!==Math.round(w*ratio)||glass.height!==Math.round(h*ratio)){glass.width=Math.round(w*ratio);glass.height=Math.round(h*ratio)}
   c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h)
   const u=Math.max(.75,Math.min(1.5,h/900)),flying=atStick(s,a)
   if(!flying){
    text(a.pilot.callsign+'  ·  you have the stick once clear of the bow',w/2,h*.16,17*u,amber,'center')
    return
   }
   if(help&&helpUntil==null)helpUntil=now+16000
   if(helpUntil&&now>helpUntil){help=false;helpUntil=null}
   camera.updateMatrixWorld();camera.getWorldPosition(eye);camera.getWorldDirection(look)
   const project=v=>{
    p.set(v[0]??v.x,v[1]??v.y,v[2]??v.z)
    const behind=p.clone().sub(eye).dot(look)<=0
    p.project(camera)
    return {x:(p.x+1)/2*w,y:(1-p.y)/2*h,behind,on:!behind&&Math.abs(p.x)<.97&&Math.abs(p.y)<.95}
   }
   const state=arm(a),spec=specs[types[a.type]],aim=targetOf(s),{ahead}=axes(a)
   magazine(state,types[a.type])
   c.save();c.lineJoin='round'
   // The sight rides on the line of the guns.
   const sight=project([a.x+ahead[0]*420,a.y+ahead[1]*420,a.z+ahead[2]*420])
   const good=aim&&(()=>{const q=leadPoint(a,aim.b),v=[q[0]-a.x,q[1]-a.y,q[2]-a.z],d=Math.hypot(...v);return d<430&&(v[0]*ahead[0]+v[1]*ahead[1]+v[2]*ahead[2])/d>.9989})()
   centre[0]=cockpit&&sight.on?sight.x:w/2;centre[1]=cockpit&&sight.on?sight.y:h*.46
   if(sight.on){
    const r=(good?15:19)*u;c.strokeStyle=good?'#eaffea':green;c.lineWidth=good?2.4:1.6
    c.shadowColor=green;c.shadowBlur=6
    c.beginPath();c.arc(sight.x,sight.y,r,0,7);c.stroke()
    for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]){c.beginPath();c.moveTo(sight.x+x*r*.72,sight.y+y*r*.72);c.lineTo(sight.x+x*r*1.7,sight.y+y*r*1.7);c.stroke()}
    c.fillStyle=good?'#fff':green;c.fillRect(sight.x-1,sight.y-1,2.4,2.4)
    // Rounds going home: four ticks close on the sight.
    const since=t-(k.landed??-99)
    if(since>=0&&since<9){
     c.strokeStyle='#fff';c.lineWidth=2.6;const q=(9+since*.9)*u
     for(const [x,y] of [[1,1],[-1,1],[-1,-1],[1,-1]]){c.beginPath();c.moveTo(sight.x+x*q,sight.y+y*q);c.lineTo(sight.x+x*(q+8*u),sight.y+y*(q+8*u));c.stroke()}
    }
    // Where the mouse holds the stick.
    if(controls){c.globalAlpha=.55;c.beginPath();c.moveTo(centre[0],centre[1]);c.lineTo(controls[0],controls[1]);c.lineWidth=1;c.stroke();c.beginPath();c.arc(controls[0],controls[1],4*u,0,7);c.stroke();c.globalAlpha=1}
    c.shadowBlur=0
   }
   // Every contact gets a mark; the locked one gets brackets and its name.
   for(const {b} of contactsOf(s,a)){
    const q=project(b),d=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),locked=b===aim?.b
    const size=Math.max(9*u,Math.min(h*.3,(b.length??6)*h*.62/(Math.max(d,8)*Math.tan(camera.fov*Math.PI/360)*2)))
    if(q.on){
     c.strokeStyle=b.ace?amber:red;c.lineWidth=locked?2.2:1.2;c.globalAlpha=locked?1:.6
     const e=size*.45
     for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){c.beginPath();c.moveTo(q.x+x*size,q.y+y*(size-e));c.lineTo(q.x+x*size,q.y+y*size);c.lineTo(q.x+x*(size-e),q.y+y*size);c.stroke()}
     c.globalAlpha=1
     if(locked){
      text((b.ace?.name??b.name.replace('Kilrathi ','').split(' / ')[0]).toUpperCase(),q.x,q.y-size-9*u,13*u,b.ace?amber:red,'center')
      text(Math.round(d*1.97/10)*10+' m',q.x,q.y+size+16*u,12*u,red,'center')
     }
    }else if(locked){
     // An arrow at the edge of the glass shows the shortest way round.
     let dx=q.x-w/2,dy=q.y-h/2;if(q.behind){dx=-dx;dy=-dy}
     const n=Math.hypot(dx,dy)||1,r=Math.min(w,h)*.33,x=w/2+dx/n*r,y=h/2+dy/n*r
     c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));c.fillStyle=red;c.beginPath();c.moveTo(15*u,0);c.lineTo(-8*u,-9*u);c.lineTo(-3*u,0);c.lineTo(-8*u,9*u);c.fill();c.restore()
     text(Math.round(d*1.97/10)*10+' m',x,y+24*u,12*u,red,'center')
    }
   }
   if(aim){
    // I.T.T.S.: put the sight on the cross. The old Ferret has to guess.
    const d=Math.hypot(aim.b.x-a.x,aim.b.y-a.y,aim.b.z-a.z)
    if(a.type!==2&&!aim.b.capital&&d<640){
     const q=project(leadPoint(a,aim.b))
     if(q.on){c.strokeStyle=d<430?'#ff8a78':'#a24639';c.lineWidth=2;for(const [x,y] of [[1,0],[0,1]]){c.beginPath();c.moveTo(q.x-8*u*x,q.y-8*u*y);c.lineTo(q.x+8*u*x,q.y+8*u*y);c.stroke()}}
    }
    if(k.lock>0||k.ready){
     const q=project(aim.b),full=k.weapon==='torpedo'?90:{HS:42,IR:108}[k.weapon]??1,f=Math.min(1,k.lock/full)
     if(q.on&&(!k.ready||now%360<230)){c.strokeStyle=red;c.lineWidth=2.4;c.beginPath();c.arc(q.x,q.y,(54-24*f)*u,-Math.PI/2,-Math.PI/2+2*Math.PI*f);c.stroke()}
    }
   }
   // The cat behind you, and the way to turn to face it.
   const cat=tailing(s,a)
   if(cat){
    const v=[cat.x-a.x,cat.y-a.y,cat.z-a.z],{right:r,up:v1}=axes(a),on=q=>q[0]*v[0]+q[1]*v[1]+q[2]*v[2]
    const at=Math.atan2(-on(v1),on(r)),R=Math.min(w,h)*.27,x=w/2+Math.cos(at)*R,y=h/2+Math.sin(at)*R
    // The locked target already has its own arrow.
    if(cat!==aim?.b){c.save();c.translate(x,y);c.rotate(at);c.strokeStyle=amber;c.lineWidth=3*u;c.beginPath();for(const q of [0,9]){c.moveTo((q-6)*u,-11*u);c.lineTo((q+4)*u,0);c.lineTo((q-6)*u,11*u)}c.stroke();c.restore()}
    text('ON YOUR TAIL  ·  '+Math.round(Math.hypot(...v)*1.97/10)*10+' m',w/2,h*(cockpit?.205:.255),15*u,amber,'center')
   }
   // The cockpit has its own radar. Outside, WC2's round scope: what is ahead
   // sits in the middle, what is behind runs along the rim.
   if(!cockpit){
    const R=50*u,x=w/2,y=h-92*u,{right:r,up:v1}=axes(a)
    c.fillStyle='#03120cb0';c.beginPath();c.arc(x,y,R+4*u,0,7);c.fill()
    c.strokeStyle='#2f7d56aa';c.lineWidth=1;for(const q of [1,.5]){c.beginPath();c.arc(x,y,R*q,0,7);c.stroke()}
    const dot=(b,ink,size)=>{
     const v=[b.x-a.x,(b.y??0)-a.y,b.z-a.z],d=Math.hypot(...v)||1,on=q=>(q[0]*v[0]+q[1]*v[1]+q[2]*v[2])/d
     const off=Math.acos(Math.max(-1,Math.min(1,on(ahead))))/Math.PI,p=on(r),q=-on(v1),n=Math.hypot(p,q)||1
     c.fillStyle=ink;c.beginPath();c.arc(x+p/n*off*R,y+q/n*off*R,size*u,0,7);c.fill()
    }
    dot(s,blue,3.4)
    for(const m of craft)if(m!==a&&m.mode==='patrol')dot(m,green,2.3)
    for(const {b} of contactsOf(s,a))dot(b,b===aim?.b?'#fff':b.ace?amber:red,b.capital?4:b===aim?.b?3.2:2.5)
   }
   // Own ship, left; target, right.
   const y0=h-(cockpit?34:42)*u,left=26*u
   const box=(x,y,w,h)=>{c.fillStyle='#03120ccc';c.fillRect(x,y,w,h);c.strokeStyle='#2f7d5688';c.lineWidth=1;c.strokeRect(x+.5,y+.5,w,h)}
   box(left-10*u,y0-118*u,214*u,138*u)
   const shield=state.shield/spec.shield,armor=state.armor/spec.armor,charge=bank(state,t)/100
   const row=(n,k,f,ink,v)=>{const y=y0-96*u+n*22*u;text(k,left,y+9*u,12*u,'#8fd9b0');meter(left+54*u,y,104*u,10*u,f,ink);text(v??Math.round(f*100),left+190*u,y+9*u,12*u,ink,'right')}
   row(0,'SHIELD',shield,shield>.3?blue:red);row(1,'ARMOR',armor,armor>.5?green:armor>.25?amber:red);row(2,'GUNS',charge,charge>.2?amber:red);row(3,'FUEL',(a.fuel??100)/100,a.fuel>25?green:red)
   const speed=Math.hypot(a.vx-s.vx,a.vy,a.vz-s.vz)
   text('KPS '+kps(speed),left,y0-96*u+4*22*u+11*u,14*u,k.burn&&a.fuel>2?amber:green)
   text('SET '+Math.round(k.throttle*100)+'%',left+190*u,y0-96*u+4*22*u+11*u,14*u,'#8fd9b0','right')
   const right=w-230*u
   box(right-10*u,y0-142*u,214*u,162*u)
   if(aim){
    const b=aim.b,k=b.full?b.full/(specs[b.type].shield+specs[b.type].armor):1,f={shield:specs[b.type].shield*k,armor:specs[b.type].armor*k},name=b.ace?.name??b.name.replace('Kilrathi ','').split(' / ')[0]
    text(name.toUpperCase(),right,y0-122*u,14*u,b.ace?amber:red)
    for(const [n,key,v,ink] of [[0,'SHIELD',b.shield/f.shield,blue],[1,'ARMOR',b.armor/f.armor,b.armor>.5*f.armor?green:amber]]){const y=y0-108*u+n*17*u;text(key,right,y+8*u,11*u,'#8fd9b0');meter(right+54*u,y,136*u,8*u,Math.max(0,v),ink,20)}
   }else text('NO TARGET',right,y0-122*u,14*u,dim)
   let line=y0-54*u
   for(const kind of [...Object.keys(state.missiles),...state.torps!=null&&a.type===4||a.type===1?['torpedo']:[]]){
    const n=kind==='torpedo'?state.torps:state.missiles[kind],on=kind===k.weapon
    if(!n&&!on)continue
    text((on?'▸ ':'   ')+loadName(kind),right,line,12*u,on?k.ready?'#fff':green:dim);text('×'+n,right+190*u,line,12*u,on?green:dim,'right');line+=17*u
   }
   if(state.chaff)text('Chaff ×'+state.chaff,right+190*u,y0-122*u,12*u,'#8fd9b0','right')
   if(k.ready&&k.weapon&&k.weapon!=='DF'&&now%360<230)text(k.weapon==='torpedo'?'TORPEDO LOCKED':'MISSILE LOCKED',w/2,h*.64,18*u,red,'center')
   // Warnings in the middle, where the eyes are.
   const missile=Math.min(...[s.raid,s.skirmish].map(g=>g?incoming(g,'pilot'+a.i,[a.x,a.y,a.z])??Infinity:Infinity))
   if(missile<1200&&now%300<190)text('MISSILE  '+Math.round(missile*1.97/10)*10+' m',w/2,h*(cockpit?.43:.3),24*u,red,'center')
   if(k.scrape)text('COLLISION',w/2,h*(cockpit?.38:.35),20*u,amber,'center')
   else if(armor<.35&&now%900<500)text('EJECT  ·  HULL CRITICAL',w/2,h*(cockpit?.38:.35),17*u,red,'center')
   const order={free:'Free to attack',form:'On your wing',mine:'On your target',help:'Covering you'}[k.order],mate=craft[a.i^1]
   if(mate.mode==='patrol')text(mate.pilot.callsign+'  ·  '+(mate.battle?.disabled?'Out of the fight':order),w/2,h-20*u,13*u,'#8fd9b0','center')
   if(k.kills)text('KILLS '+k.kills,w/2,h*.055,15*u,amber,'center')
   if(now<noteUntil)text(note,w/2,h*.7,16*u,'#dfffea','center')
   // A hit reddens the edge of the glass.
   const sum=state.shield+state.armor
   if(health!=null&&sum<health-2.5){struck=now;from=state.shield>1?0:1}
   health=sum
   const age=(now-struck)/420
   if(age<1){const g=c.createRadialGradient(w/2,h/2,h*.34,w/2,h/2,Math.hypot(w,h)*.56);g.addColorStop(0,'#0000');g.addColorStop(1,from?'#ff2a10':'#3f8cff');c.globalAlpha=.55*(1-age);c.fillStyle=g;c.fillRect(0,0,w,h);c.globalAlpha=1}
   if(help){
    const n=keys.length,x=26*u,y=70*u
    box(x-10*u,y-22*u,392*u,(n*19+20)*u)
    keys.forEach(([key,what],i)=>{text(key,x,y+i*19*u,13*u,amber);text(what,x+150*u,y+i*19*u,13*u,'#cfeedd','left',400)})
   }
   c.restore()
  }
 }
}
