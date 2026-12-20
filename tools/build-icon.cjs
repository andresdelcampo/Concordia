// Run with node tools/build-icon.cjs after changing Concordia.svg.
const fs=require('node:fs')
const {chromium}=require('playwright-core')

async function buildIcon(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage()
  const sizes=[16,20,24,32,40,48,64,96,128,256]
  const svg=fs.readFileSync('Concordia.svg','base64')
  const images=await page.evaluate(async ({svg,sizes})=>{
   const img=new Image()
   img.src='data:image/svg+xml;base64,'+svg
   await img.decode()
   return sizes.map(size=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=size
    canvas.getContext('2d').drawImage(img,0,0,size,size)
    return canvas.toDataURL().split(',')[1]
   })
  },{svg,sizes})
  // ICO directory followed by one transparent PNG per Windows display size.
  const directory=Buffer.alloc(6+16*sizes.length)
  directory.writeUInt16LE(1,2)
  directory.writeUInt16LE(sizes.length,4)
  let offset=directory.length
  const frames=images.map((image,i)=>{
   const png=Buffer.from(image,'base64')
   const entry=6+i*16
   directory[entry]=directory[entry+1]=sizes[i]%256
   directory.writeUInt16LE(1,entry+4)
   directory.writeUInt16LE(32,entry+6)
   directory.writeUInt32LE(png.length,entry+8)
   directory.writeUInt32LE(offset,entry+12)
   offset+=png.length
   return png
  })
  fs.writeFileSync('Concordia.ico',Buffer.concat([directory,...frames]))
 }finally{await browser.close()}
}
buildIcon().catch(error=>{console.error(error);process.exitCode=1})
