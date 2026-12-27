// Typing fingers land on the key they press, on both hands, at any time.
import assert from 'node:assert/strict'
import * as T from 'three'
import {hand,reach} from './hands.js'
import {typing} from './typing.js'
import {deck,keyAt} from './keyboard.js'

const pad=(m,f)=>{
 // The pad sits just under the tip of the last bone.
 const [,,last]=m.fingers[f],[l,r]=[[20,6.2],[21,6.4],[21,6],[18,5.2]][f]
 return last.localToWorld(new T.Vector3(0,-l*.001,0)).add(new T.Vector3(0,-r*.0009,0))
}
let strokes=0,worst=0
for(const d of [-1,1]){
 const m=hand(d,new T.MeshBasicMaterial())
 for(let k=0;k<4000;k++){
  const w=typing(k/60,d,2)
  assert.deepEqual(typing(k/60,d,2).id,w.id)
  if(w.depth<.98)continue
  const row=Math.floor(w.id%100/deck.cols),col=w.id%100%deck.cols,key=keyAt(d,col,row)
  assert(row>=0&&row<deck.rows)
  const f=w.fingers.findIndex(q=>q.press>=w.depth)
  assert(w.fingers[f].point.distanceTo(key)<.006,'finger misses its key')
  // Place the wrist as officers.js does and solve the finger.
  m.position.copy(keyAt(d,d>0?5.1:4.9,2)).add(new T.Vector3(d*.004+w.sway,.0475,.136-w.advance))
  m.rotation.set(Math.PI/2-.115,0,0);m.updateMatrixWorld(true)
  reach(m,f,d,w.fingers[f].point.clone().applyMatrix4(m.matrix.clone().invert()))
  m.updateMatrixWorld(true)
  worst=Math.max(worst,pad(m,f).distanceTo(w.fingers[f].point));strokes++
 }
}
assert(strokes>100,'nobody is typing')
assert(worst<.009,'fingertip is '+(worst*1000).toFixed(1)+' mm off')
console.log({strokes,worst:+(worst*1000).toFixed(1)})
