const {readFileSync:read,writeFileSync:write}=require('fs')
const {Resvg}=require('@resvg/resvg-js')
const {Resource:R,NtExecutable:Exe,NtExecutableResource:Resources,Data}=require('resedit')
let svg=read('src/reader.svg')
const images=[16,20,24,32,40,48,64,128,256].map(width=>new Resvg(svg,{fitTo:{mode:'width',value:width}}).render().asPng())
const table=Buffer.alloc(6+images.length*16)
table.writeUInt16LE(1,2);table.writeUInt16LE(images.length,4)
let off=table.length
images.forEach((p,i)=>{const j=6+16*i;table[j]=table[j+1]=p.readUInt32BE(16)%256;table.writeUInt16LE(1,j+4);table.writeUInt16LE(32,j+6);table.writeUInt32LE(p.length,j+8);table.writeUInt32LE(off,j+12);off+=p.length})
let ico=Buffer.concat([table,...images])
write('work/reader.ico',ico);write('work/reader.png',images.at(-1))
let pe=Exe.from(read(process.argv[2]),{ignoreCert:true}),res=Resources.from(pe)
for(let {id,lang} of R.IconGroupEntry.fromEntries(res.entries)){
 R.IconGroupEntry.replaceIconsForResource(res.entries,id,lang,Data.IconFile.from(ico).icons.map(i=>i.data))
}
for(let v of R.VersionInfo.fromEntries(res.entries)){
 for(const lang of v.getAvailableLanguages())v.setStringValues(lang,{ProductName:'读者',FileDescription:'读者 · 本地文献库',OriginalFilename:'Duzhe.exe',InternalName:'Duzhe',CompanyName:'读者',ProductVersion:'1.3.0'})
 v.outputToResourceEntries(res.entries)
}
res.outputResource(pe)
write(process.argv[3],Buffer.from(pe.generate()))

