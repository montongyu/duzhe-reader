const roleList=[['original','英文原版'],['dual','中英双语'],['cn','中文版'],['extra','补充材料']];
const isPDF=a=>a?.isAttachment()&&a.attachmentContentType==='application/pdf'&&!a.deleted;
function role(a){return state.docs[a.key]?.role||(/双语|中英|英中|bilingual|dual[ _-]?lang/i.test(a.attachmentFilename+' '+label(a))?'dual':'original')}
const category=a=>roleList.find(([v])=>v===role(a))?.[1]||'补充材料';
function refreshTitles(){
 for(const t of T._tabs)if(t.type==='reader'&&t.data?.itemID)T.rename(t.id).catch(report);
}
function markRole(a,r){docInfo(a).role=r;refreshTitles();save()}
function rank(parent,files){
 if(!loaded||!files?.length)return files;
 const d=state.docs[parent.key]||{},pref=d.prefer||state.preference;
 let key=pref==='last'?d.lastKey:pref;
 const score=a=>!isPDF(a)?0:a.key===key?10:role(a)===pref?8:role(a)==='extra'?1:3;
 return [...files].sort((a,b)=>score(b)-score(a));
}
function fileName(a){
 const parent=a.parentItem;
 return parent?label(parent)+' · '+category(a):label(a);
}
async function openPDF(a){await Z.Reader.open(a.id)}
async function pick(title,ext='pdf',name){
 let fp=new FilePicker();fp.init(window,title,name?fp.modeSave:fp.modeOpen);fp.appendFilter(ext.toUpperCase(),'*.'+ext);
 if(name)fp.defaultString=name;
 let r=await fp.show();if(r===fp.returnOK||r===fp.returnReplace)return fp.file;
}
async function attach(item,path,r='dual'){
 if(!path||!/\.pdf$/i.test(path))throw Error('请选择 PDF 文件');
 let parent=item.isRegularItem()?item:item.parentItem;
 if(!parent){
  if(!isPDF(item))throw Error('请先选择论文或 PDF');
  await Z.DB.executeTransaction(async()=>{
   parent=new Z.Item('journalArticle');parent.libraryID=item.libraryID;
   parent.setField('title',label(item).replace(/\.pdf$/i,''));
   parent.setCollections(item.getCollections());await parent.save();
   item.parentID=parent.id;await item.save();
  });
 }
 const a=await Z.Attachments.importFromFile({file:path,parentItemID:parent.id,moveFile:false,title:roleList.find(v=>v[0]===r)[1]});
 markRole(a,r);
 const mate=parent.getAttachments().map(i=>Z.Items.get(i)).find(v=>v.id!==a.id&&isPDF(v)&&role(v)===(r==='dual'?'original':'dual'));
 if(mate){docInfo(mate).other=a.key;docInfo(a).other=mate.key}
 refreshTitles();
 await flush();return a;
}
async function allPDF(){
 return (await Z.Items.getAll(Z.Libraries.userLibraryID,false,false)).filter(a=>isPDF(a)&&!a.parentItem?.deleted);
}
let libraryFilter='all',query='';
async function paperList(p,fn,except,filters=false){
 const sr=row(p,'dz-tools'),search=input(sr,except?'选择第二篇 PDF':'搜索 PDF',filters?query:'');
 let filter;
 if(filters)filter=choose(sr,[['all','所有文献'],['fav','收藏'],['later','稍后阅读'],['dual','双语'],['reading','阅读中'],['done','已精读']],libraryFilter,()=>draw());
 const list=el('div',p,'dz-list');
 const papers=(await allPDF()).filter(a=>a.key!==except);
 await Z.Items.loadDataTypes([...new Set(papers.map(x=>x.parentItem||x))],['itemData']);
 papers.sort((a,b)=>(state.docs[b.key]?.last||0)-(state.docs[a.key]?.last||0));
 let count=80;
 function draw(){
  list.replaceChildren();
  let q=search.value.toLowerCase().trim(),f=filter?.value||'all';
  if(filters){query=q;libraryFilter=f}
  let n=0;
  for(let a of papers){
   let d=state.docs[a.key]||{},title=fileName(a);
   if(f==='fav'?!d.fav:f==='dual'?role(a)!=='dual':f!=='all'&&f!==d.status)continue;
   if(q&&!(title+' '+a.attachmentFilename+' '+(a.parentItem?.getField('firstCreator')||'')).toLowerCase().includes(q))continue;
   if(++n>count){button(list,'加载更多',()=>{count+=80;draw()});break}
   const b=button(list,(d.fav?'★  ':'')+label(a.parentItem||a),()=>fn(a),a.attachmentFilename,'item dz-pdf');
   el('small',b,'',[category(a),{reading:'阅读中',later:'稍后阅读',done:'已精读'}[d.status],d.total?'第 '+(d.page+1)+' / '+d.total+' 页':''].filter(Boolean).join('   ·   '));
   b.draggable=true;b.ondragstart=e=>{e.dataTransfer.setData('zotero/item',String(a.id));e.dataTransfer.setData('text/plain',title)};
  }
  if(!n)el('div',list,'dz-blank',papers.length?'没有匹配的论文':'暂无 PDF');
 }
 search.oninput=draw;draw();
}
async function library(p){
 const item=current()||ZoteroPane.getSelectedItems()[0];
 const parent=item?.isRegularItem()?item:item?.parentItem;
 if(parent?.isRegularItem())await Z.Items.loadDataTypes([parent],['itemData','childItems']);
 if(!p.isConnected)return;
 const top=el('div',p,'dz-scroll');top.style.flex='0 1 auto';top.style.maxHeight='57%';
 const line=row(top);
 const valid=item&&(isPDF(item)||parent?.isRegularItem());
 const lst=valid?(parent?parent.getAttachments().map(id=>Z.Items.get(id)).filter(isPDF):[item]):[];
 el('b',line,'dz-grow','PDF 附件');
 const more=icon(line,'options','打开偏好',()=>popupMenu(more,pop=>{
  const {add}=menuBuilder(pop);
  for(const [v,title] of [['dual','优先双语版'],['original','优先英文版'],['last','上次阅读版本']])add(title,()=>{state.preference=v;save()},state.preference===v);
 }));
 const plus=icon(line,'plus','添加 PDF',()=>popupMenu(plus,pop=>{
  const {add,line}=menuBuilder(pop);
  if(valid){
   for(const [r,title] of roleList)add('添加'+title+'…',async()=>{
    const path=await pick('选择 PDF');if(path){await attach(item,path,r);render()}
   });
   line();
  }
  add('导入本地 PDF…',importFiles);
 }));
 for(const a of lst){
  const d=docInfo(a),h=row(top,'dz-entry');
  const b=button(h,(d.fav?'★  ':'')+category(a)+(parent&&docInfo(parent).prefer===a.key?' ✓':''),()=>openPDF(a),a.attachmentFilename,'item dz-pdf');
  const options=icon(h,'options','附件选项',()=>show());
  h.oncontextmenu=e=>show(e);
  function show(event){popupMenu(options,pop=>{
   const {add,line,group}=menuBuilder(pop);
   add('打开',()=>openPDF(a));add('关联与反向引用',()=>showGraph('p'+a.key));
   if(current()&&current().key!==a.key)add('与当前文献对读',()=>{docInfo().other=a.key;render('compare')});
   if(parent)add('默认附件',()=>{docInfo(parent).prefer=docInfo(parent).prefer===a.key?null:a.key;render()},docInfo(parent).prefer===a.key);
   add('收藏',()=>{d.fav=!d.fav;render()},!!d.fav);
   group('版本',m=>{for(const [v,l] of roleList)m.add(l,()=>{markRole(a,v);render()},role(a)===v)});
   group('阅读状态',m=>{for(const [v,l] of [['','未标记'],['later','稍后阅读'],['reading','阅读中'],['done','已精读']])m.add(l,()=>{d.status=v;render()},(d.status||'')===v)});
   line();add('添加到画布',()=>{insert({text:fileName(a),src:{key:a.key,page:d.page||0}});toast('已添加到「'+board().name+'」')});
  },event)}
 }
 async function importFiles(){
  const fp=new FilePicker();fp.init(window,'导入 PDF 副本',fp.modeOpenMultiple);fp.appendFilter('PDF','*.pdf');
  if(await fp.show()!==fp.returnOK)return;
  const files=fp.files,collections=T.selectedType==='library'?ZoteroPane.getSelectedCollections(true):[];
  let count=0;
  for(const file of files){
   if(!/\.pdf$/i.test(file))continue;
   await Z.Attachments.importFromFile({libraryID:Z.Libraries.userLibraryID,file,moveFile:false,collections:collections?.length?collections:undefined});count++;
  }
  render();toast('已复制 '+count+' 份 PDF 到读者文库');
 }
 await paperList(p,openPDF,null,true);
}
