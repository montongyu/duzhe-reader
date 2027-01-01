const validImage=s=>typeof s==='string'&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(s);
const imageCache=new Map();
async function storeWorkspace(data,path){
 const dir=PathUtils.join(rootPath,'ReaderImages');
 const images=new Map();
 const text=JSON.stringify(data,(key,value)=>{
  if(key!=='image'||typeof value!=='string'||value.length<2048||!validImage(value))return value;
  const file=imageCache.get(value)||images.get(value)||uid()+'.data';
  if(!imageCache.has(value))images.set(value,file);
  return 'dz-image:'+file;
 });
 if(images.size){
  await IOUtils.makeDirectory(dir,{ignoreExisting:true});
  for(const [value,file] of images){
   const target=PathUtils.join(dir,file);
   await IOUtils.writeUTF8(target,value,{tmpPath:target+'.tmp'});

   imageCache.set(value,file);
  }
 }
 await IOUtils.writeUTF8(path,text,{tmpPath:path+'.tmp',backupFile:path+'.bak'});
}
async function readWorkspace(path){
 const parsed=JSON.parse(await IOUtils.readUTF8(path));
 if(parsed.version!==1||!Array.isArray(parsed.boards)||!parsed.boards.length||!Array.isArray(parsed.notes)||
  parsed.boards.some(b=>!Array.isArray(b.nodes)||!Array.isArray(b.edges)))throw Error('无法读取工作区数据');
 const todo=[parsed],files=new Map();let missing=false;
 while(todo.length){
  const o=todo.pop();
  for(const [k,v] of Object.entries(o)){
   if(v&&typeof v==='object')todo.push(v);
   if(k!=='image'&&k!=='missingImage'||!v)continue;
   if(k==='missingImage'&&o.image){delete o.missingImage;continue}
   if(typeof v==='string'&&/^dz-image:[a-f0-9-]{36}\.data$/i.test(v)){
    const file=v.slice(9);
    const full=PathUtils.join(rootPath,'ReaderImages',file);
    if(!files.has(file)){
     if(!await IOUtils.exists(full)){
      o.missingImage=v;delete o.image;missing=true;continue;
     }
     files.set(file,await IOUtils.readUTF8(full));
    }
    o.image=files.get(file);delete o.missingImage;
    if(!validImage(o.image))throw Error('笔记图片数据异常');
    imageCache.set(o.image,file);continue;
   }
   if(!validImage(o[k]))throw Error('笔记图片数据异常');
  }
 }
 if(missing)toast('部分图片缺失，已保留笔记和图片引用。可从文库备份找回。',true);
 return parsed;
}
async function recoverWorkspace(path){
 try{return await readWorkspace(path)}
 catch(error){
  const previous=await readWorkspace(path+'.bak');
  const archive=path+'.unreadable-'+Date.now();
  if(await IOUtils.exists(path))await IOUtils.move(path,archive,{noOverwrite:true});
  toast('已从上一份工作区恢复，并保留异常文件',true);
  return previous;
 }
}
