const fs=require('fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
// Only numeric coordinates and file references go into the local build.
const folder=process.env.WC2_COCKPITS||path.join(require('node:os').homedir(),'AppData','Local','Concordia','WC2')
const layout=path.join(folder,'cockpit-layout.json')
const cockpits={}
if(fs.existsSync(layout)){
 const doc=JSON.parse(fs.readFileSync(layout,'utf8'))
 if(doc.format!=='wc2-cockpit-layout'||doc.version!==1)throw Error('Unsupported cockpit layout')
 for(const ship of Object.values(doc.ships)){
  const id=['V01','V04','V00',null,'V02','V03'].indexOf(ship.file.split('.')[1])
  if(id<0)continue
  const views=['front','side1','side2','rear'].map(k=>pathToFileURL(path.join(folder,path.basename(ship.views[k]))).href)
  const values=fields=>Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]))
  cockpits[id]={views,gauges:values(ship.gauges),bars:values(ship.bars)}
 }
}
// The upscaled briefing room ships in art/ and is embedded.
const roomURL=Object.fromEntries(['briefing-0','briefing-1'].map(k=>[k,'art/'+k+'.png']).filter(([,f])=>fs.existsSync(f)).map(([k,f])=>[k,'data:image/png;base64,'+fs.readFileSync(f,'base64')]))
// WC2 canopy pictures stay in the private folder; the 3D cockpits do not need them.
const canopy=['canopy-twin.png','canopy-split.png'].map(n=>fs.existsSync(path.join(folder,n))?pathToFileURL(path.join(folder,n)).href:null)
// The comm-window portraits ship in art/; a local rebuild in the private folder still wins.
const comms=[path.join(folder,'comms.js'),'art/wc2-comms.js'].find(f=>fs.existsSync(f))
const commTag=comms?'<script>'+fs.readFileSync(comms,'utf8').replaceAll('</script','<\\/script')+'</script>':''
const code=require('esbuild').buildSync({entryPoints:['start.js'],define:{WC2_ROOMS:JSON.stringify(roomURL),WC2_CANOPY:JSON.stringify(canopy),WC2_COCKPITS:JSON.stringify(cockpits)},loader:{'.bin':'binary','.png':'dataurl'},bundle:true,minify:true,write:false}).outputFiles[0].text
const license='Three.js (MIT)\n'+fs.readFileSync('node_modules/three/LICENSE','utf8')
const emblem='data:image/svg+xml;base64,'+fs.readFileSync('Concordia.svg','base64')
fs.writeFileSync('Concordia.html',fs.readFileSync('game.template','utf8')
 .replaceAll('Concordia.svg',emblem)
 .replace('<script src="bundle.js"></script>',()=>commTag+'<script>/* '+license+' */\n'+code+'</script>'))
