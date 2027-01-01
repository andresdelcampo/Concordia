import assert from 'node:assert/strict'
import {battleMood,movements,writeBar} from './score.js'
import {fresh,command,step} from './sim.js'
// Every bar can be played, and stays inside its four beats.
const instruments=new Set()
for(const [name,bars] of Object.entries(movements))for(let i=0;i<bars*2;i++){
 const notes=writeBar(name,i)
 assert(notes.length)
 for(const [who,pitch,at,beats,loud] of notes){
  instruments.add(who)
  assert(at>=0&&at<4&&beats>0&&at+beats<=5&&loud>0&&loud<=1.2,name)
  assert(pitch==null||pitch>=26&&pitch<=96,name+' '+who+' '+pitch)
 }
}
assert(instruments.size>=9)
// A raid brings the music in, and leaves silence behind.
const world=fresh(),s=world.ships[0],mood=battleMood(),heard=new Set()
command(world,'cv',{type:'watch'})
for(let i=0;i<1800;i++)step(world)
assert.equal(mood(s,world.tick/60),null)
s.spawnIndex=1
command(world,'cv',{type:'spawnKilrathi'})
for(let i=0;i<60*200;i++){step(world);heard.add(mood(s,world.tick/60))}
assert(heard.has('battle')&&heard.has('edge'),[...heard].join())
console.log('Battle score passed',[...heard].join(' '))
