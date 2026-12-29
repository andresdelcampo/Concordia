import {headsReady} from './heads.js'
// Yield between large model builds so the loading controls can paint and take input.
const startup=document.getElementById('startup')
startup.stage=message=>{
 document.getElementById('detail').textContent=message
 return new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
}
headsReady.then(async()=>{
 await startup.stage('Loading fleet…')
 return import('./main.js')
}).catch(e=>{
 console.error(e)
 window.startupError(e.message)
})
