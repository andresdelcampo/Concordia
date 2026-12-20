import {headsReady} from './heads.js'
headsReady.then(()=>import('./main.js')).catch(e=>{
 console.error(e)
 window.startupError(e.message)
})
