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
    if(!validImage(o.image)){o.missingImage=v;delete o.image;missing=true;continue}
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
  let previous;
  for(const suffix of ['.tmp','.bak']){
   try{previous=await readWorkspace(path+suffix);break}catch{}
  }
  if(!previous)throw error;
  const archive=path+'.unreadable-'+Date.now();
  if(await IOUtils.exists(path))await IOUtils.move(path,archive,{noOverwrite:true});
  toast('已从上一份工作区恢复，并保留异常文件',true);
  return previous;
 }
}

async function verifyLibrary(){
 const files=await allPDF(),missing=[],broken=[];
 for(const file of files){
  const path=await file.getFilePathAsync().catch(()=>null);
  if(!path||!await IOUtils.exists(path)){missing.push(fileName(file));continue}
  try{
   const header=await IOUtils.read(path,{maxBytes:1024});
   if(!String.fromCharCode(...header).includes('%PDF-'))broken.push(fileName(file));
  }catch{broken.push(fileName(file))}
 }
 const result=await Z.DB.valueQueryAsync('PRAGMA quick_check');
 const images=new Set(),objects=[state];
 while(objects.length){
  const v=objects.pop();
  for(const [key,value] of Object.entries(v)){
   if(key==='missingImage'&&value)images.add(value);
   if(value&&typeof value==='object')objects.push(value);
  }
 }
 return {count:files.length,missing,broken,images:images.size,result};
}
async function integrityReport(){
 const {count,missing,broken,images,result}=await verifyLibrary();
 const names=[...missing.map(v=>'缺失 · '+v),...broken.map(v=>'无法识别 · '+v)];
 const head='数据库快速检查  '+result+'\nPDF  '+count+' 份，缺失 '+missing.length+' 份，文件头异常 '+broken.length+' 份\n缺失笔记图片  '+images+' 张';
 alert([head,...names.slice(0,12)].join('\n'));
 if(names.length){
  const path=await pick('保存检查结果','txt','文库检查.txt');
  if(path)await IOUtils.writeUTF8(path,[head,...names].join('\r\n'));
 }
}
async function saveNow(){
 activeBoard?.finishCard();if(editor?.isConnected)editor.saveSync();
 await Promise.all([...annotationSaves].map(fn=>fn()));
 await flush();toast('工作区已保存');
}
