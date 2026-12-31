// Read only a private copy of the selected snapshot. Never open a source DB with SQLite.
async function snapshotData(file){
 if(PathUtils.filename(file).toLowerCase()!=='zotero.sqlite')throw Error('请选择已关闭文库的 zotero.sqlite 副本');
 const dir=PathUtils.parent(file);
 if([rootPath,PathUtils.join(Services.env.get('USERPROFILE'),'Zotero')].some(p=>p.toLowerCase()===dir.toLowerCase()))throw Error('请使用独立的文库副本');
 if(await IOUtils.exists(file+'-wal')||await IOUtils.exists(file+'-journal'))throw Error('副本存在未合并的日志，请退出源程序后重新复制');
 const tmp=PathUtils.join(rootPath,'import-'+uid()+'.sqlite');
 await IOUtils.copy(file,tmp,{noOverwrite:true});
 let db;
 try{
  db=Cc['@mozilla.org/storage/service;1'].getService(Ci.mozIStorageService).openDatabase(Z.File.pathToFile(tmp));
  db.executeSimpleSQL('PRAGMA trusted_schema=OFF');db.executeSimpleSQL('PRAGMA query_only=ON');
  function rows(sql){
   const st=db.createStatement(sql),list=[];
   try{
    while(st.executeStep()){
     const rec={};for(let i=0;i<st.columnCount;i++)rec[st.getColumnName(i)]=st.getIsNull(i)?null:st.getUTF8String(i);list.push(rec);
    }
   }finally{st.finalize()}
   return list;
  }
  const scope=" WHERE libraryID IN (SELECT libraryID FROM libraries WHERE type='user')";
  const items=rows('SELECT itemID AS id,key,typeName AS kind FROM items JOIN itemTypesCombined USING(itemTypeID)'+scope+' AND itemID NOT IN (SELECT itemID FROM deletedItems)');
  const map=new Map(items.map(i=>[i.id,i]));
  for(const [prop,sql] of [
   ['fields','SELECT itemID,fieldName,value FROM itemData JOIN fieldsCombined USING(fieldID) JOIN itemDataValues USING(valueID)'],
   ['creators','SELECT itemID,firstName,lastName,fieldMode,creatorType FROM itemCreators JOIN creators USING(creatorID) JOIN creatorTypes USING(creatorTypeID) ORDER BY orderIndex'],
   ['tags','SELECT itemID,name FROM itemTags JOIN tags USING(tagID)'],
   ['collections','SELECT itemID,collectionID FROM collectionItems']
  ])for(const value of rows(sql)){
   const i=map.get(value.itemID);if(i)(i[prop]??=[]).push(value);
  }
  for(const sql of ['SELECT itemID,parentItemID,path,contentType FROM itemAttachments','SELECT itemID,parentItemID,note FROM itemNotes','SELECT itemID,parentItemID,type,text,comment,color,pageLabel,sortIndex,position FROM itemAnnotations']){
   for(const r of rows(sql))if(map.has(r.itemID))Object.assign(map.get(r.itemID),r);
  }
  return {dir,items,folders:rows('SELECT collectionID AS id,collectionName AS name,parentCollectionID AS parent FROM collections'+scope)};
 }finally{if(db)db.close();await IOUtils.remove(tmp,{ignoreAbsent:true})}
}
function selectedSnapshot(snapshot,folder){
 if(!folder)return snapshot;
 const keep=new Set([folder]),ids=new Set();
 let changed=true;
 while(changed){
  changed=false;
  for(const f of snapshot.folders)if(!keep.has(f.id)&&keep.has(f.parent)){keep.add(f.id);changed=true}
 }
 const items=snapshot.items;
 for(const i of items)if(i.collections?.some(c=>keep.has(c.collectionID)))ids.add(i.id);
 for(let j=0;j<3;j++)for(const i of items)if(ids.has(i.parentItemID))ids.add(i.id);
 return {...snapshot,folders:snapshot.folders.filter(f=>keep.has(f.id)),items:items.filter(i=>ids.has(i.id))};
}
async function copySnapshot(snap){
 const folders=new Map(),created=new Map(),failed=[],libraryID=Z.Libraries.userLibraryID;
 async function collection(name,parent){
  const f=new Z.Collection();f.libraryID=libraryID;f.name=name;if(parent)f.parentID=parent.id;await f.saveTx();return f;
 }
 const root=await collection('迁移副本 '+new Date().toLocaleString());
 const pending=snap.folders.slice(),known=new Set(pending.map(f=>f.id));
 while(pending.length){
  const i=pending.findIndex(f=>!known.has(f.parent)||folders.has(f.parent));
  const [f]=pending.splice(Math.max(i,0),1);
  folders.set(f.id,await collection(f.name,folders.get(f.parent)||root));
 }
 const order=i=>({attachment:2,note:3,annotation:4})[i.kind]||1;
 for(const i of [...snap.items].sort((a,b)=>order(a)-order(b))){
  try{
   const parent=created.get(i.parentItemID);
   if(i.parentItemID&&!parent)throw Error('未导入父条目');
   let obj;
   if(i.kind==='attachment'){
    if(i.contentType!=='application/pdf'||!/^storage:[^\\/:]+\.pdf$/i.test(i.path)||!/^[A-Z0-9]{8}$/.test(i.key))throw Error('仅支持已存储 PDF');
    const path=PathUtils.join(snap.dir,'storage',i.key,i.path.slice(8));
    for(const dir of [PathUtils.parent(PathUtils.parent(path)),PathUtils.parent(path),path])if(Z.File.pathToFile(dir).isSymlink())throw Error('不导入符号链接');
    obj=await Z.Attachments.importFromFile({file:path,libraryID,parentItemID:parent?.id,moveFile:false,title:i.fields?.find(f=>f.fieldName==='title')?.value});
   }else if(i.kind==='annotation'){
    const type=['','highlight','note','image','ink','underline','text'][i.type];
    if(!parent||!type)throw Error('不支持的批注');
    obj=await Z.Annotations.saveFromJSON(parent,{key:Z.DataObjectUtilities.generateKey(),type,text:i.text||'',comment:i.comment||'',color:i.color,pageLabel:i.pageLabel,sortIndex:i.sortIndex,position:JSON.parse(i.position)});
   }else{
    obj=new Z.Item(i.kind);obj.libraryID=libraryID;
    if(parent)obj.parentID=parent.id;
    if(i.kind==='note')obj.setNote(i.note||'');
    else{
     for(const f of i.fields||[])obj.setField(f.fieldName,f.value);
     if(i.creators)obj.setCreators(i.creators.map(c=>({firstName:c.firstName,lastName:c.lastName,fieldMode:+c.fieldMode,creatorTypeID:Z.CreatorTypes.getID(c.creatorType)})));
    }
   }
   if(!parent)obj.setCollections([...new Set([root.id,...(i.collections||[]).map(c=>folders.get(c.collectionID)?.id).filter(Boolean)])]);
   for(const t of i.tags||[])obj.addTag(t.name);
   await obj.saveTx();created.set(i.id,obj);
  }catch(e){failed.push(i.key+' '+e.message);Z.logError(e)}
 }
 return {root,folders,created,failed};
}
async function importPanel(){
 const file=await pick('选择可信副本中的 zotero.sqlite','sqlite');if(!file)return;
 const snap=await snapshotData(file);render('space');
 const p=box.firstChild;p.replaceChildren();
 const list=el('div',p,'dz-scroll'),h=row(list);
 el('b',h,'dz-grow','导入副本');icon(h,'cross','关闭',()=>render('space'));
 const search=input(list,'筛选分类'),area=el('div',list);
 function draw(){
  area.replaceChildren();
  for(const f of [{id:null,name:'整个个人文库'},...snap.folders]){
   if(!f.name.includes(search.value))continue;
   button(area,f.name,async()=>{
    const s=selectedSnapshot(snap,f.id);
    if(!confirm('复制「'+f.name+'」及子分类共 '+s.items.length+' 条记录？只复制已存储的 PDF，重复导入会生成副本。'))return;
    list.replaceChildren();toast('正在复制文献…');
    const result=await copySnapshot(s);
    alert('已复制 '+result.created.size+' 条，跳过 '+result.failed.length+' 条。\n'+result.failed.slice(0,8).join('\n'));
    if(p.isConnected)render('space');
   },f.name,'item');
  }
 }
 search.oninput=draw;draw();
}
