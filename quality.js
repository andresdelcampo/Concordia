// Keeps the picture smooth on slow graphics cards. `pacer` watches the time
// between pictures and picks a step: first coarser clouds of fire, then a
// slightly smaller picture that is stretched to the window.
export const steps=[
 {clouds:2,size:1},{clouds:3,size:.92},{clouds:3,size:.82},{clouds:4,size:.71},{clouds:4,size:.6}
]
const slow=23,fast=19,settle=50
export function pacer(){
 let step=0,pace=16,seen=0,before=0,changed=0,hold=0,stubborn=30000,patience=10000,tried=-1e9
 const go=(d,now)=>{step+=d;seen=0;changed=now}
 return {
  get step(){return step},
  // `spent` is the time since the last picture, `now` the clock, in milliseconds.
  tick(spent,now){
   // Hidden tabs and loading pauses say nothing about the graphics card.
   if(!(spent>0)||spent>1000)return steps[step]
   pace+=(Math.min(spent,80)-pace)*.06
   if(++seen<settle)return steps[step]
   // A smaller picture that is no faster means that something else is slow:
   // give the detail back and leave it alone for a while.
   if(before){
    const same=pace>before*.95
    before=0
    if(same){go(-1,now);hold=now+stubborn;stubborn=Math.min(600000,stubborn*3);return steps[step]}
   }
   if(pace>slow&&step<steps.length-1&&now>=hold){
    // The better picture was too much after all. Wait longer before the next try.
    if(now-tried<6000)patience=Math.min(300000,patience*3)
    else before=pace
    go(1,now)
   }else if(pace<fast&&step&&now-changed>patience){tried=now;go(-1,now)}
   return steps[step]
  }
 }
}

// Things that nobody can see need no shadows: the crowded rooms inside
// Concordia cast several hundred of them.
export function hush(root,on){
 if(!!root.userData.hushed===on)return
 root.userData.hushed=on
 root.traverse(m=>{
  if(on&&m.castShadow){m.castShadow=false;m.userData.cast=true}
  else if(!on&&m.userData.cast){m.castShadow=true;m.userData.cast=false}
 })
}
