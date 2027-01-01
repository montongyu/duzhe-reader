const isPDF=a=>a?.isAttachment()&&a.attachmentContentType==='application/pdf'&&!a.deleted;
function fileName(a){
 const title=label(a);
 return !title||/^(PDF|全文|英文原版|中英双语|中文版|补充材料)$/i.test(title)?a.attachmentFilename||title:title;
}
function paperSearchText(a,author,year){
 return [fileName(a),a.attachmentFilename,label(a.parentItem||a),author,year].join(' ').toLowerCase();
}
async function openPDF(a){await Z.Reader.open(a.id)}
async function pick(title,ext='pdf',name){
 let fp=new FilePicker();fp.init(window,title,name?fp.modeSave:fp.modeOpen);fp.appendFilter(ext.toUpperCase(),'*.'+ext);
 if(name)fp.defaultString=name;
 let r=await fp.show();if(r===fp.returnOK||r===fp.returnReplace)return fp.file;
}
async function allPDF(){
 return (await Z.Items.getAll(Z.Libraries.userLibraryID,false,false)).filter(a=>isPDF(a)&&!a.parentItem?.deleted);
}
function statuses(){return [['later','稍后阅读'],['reading','阅读中'],['done','已精读'],...(state.statuses||[])]}
let libraryFilter='all',query='',shelfFolder=null;
async function paperList(p,fn,except,filters=false){
 const sr=toolbar(p),opts=state.shelf??={};
 let tree,folderButton;
 if(filters){
  folderButton=icon(sr,'folder','文献分类',()=>{
   tree.hidden=!tree.hidden;syncFolder();
  });
 }
 function syncFolder(){
  const folder=shelfFolder&&Z.Collections.get(shelfFolder);
  folderButton.setAttribute('aria-pressed',String(!tree.hidden||!!folder));
  folderButton.setAttribute('aria-expanded',String(!tree.hidden));
  folderButton.title=folder?'文献分类 · '+folder.name:'文献分类';
 }
 const search=searchBox(sr,except?'选择第二篇 PDF':'搜索 PDF',filters?query:'');
 const filter=icon(sr,'filter','筛选与排序',()=>popupMenu(filter,pop=>{
  const m=menuBuilder(pop);
  if(filters){
   for(const [id,name] of [['all','所有文献'],['fav','收藏'],...statuses()])
    m.add(name,()=>{libraryFilter=id;reset()},libraryFilter===id);
   m.line();
  }
  m.group('排序方式',g=>{
   for(const [key,text] of [['last','最近阅读'],['title','标题'],['author','作者'],['year','年份']])
    g.add(text,()=>{opts.order=key;reset()},(opts.order||'last')===key);
   g.line();g.add('反向排序',()=>{opts.reverse=!opts.reverse;reset()},!!opts.reverse);
  });
  m.add('显示阅读进度',()=>{opts.progress=!opts.progress;reset()},!!opts.progress);
 }));
 filter.setAttribute('aria-haspopup','menu');
 if(filters){
  tree=el('div',p,'dz-folder-list');tree.hidden=!shelfFolder;
  const folders=Z.Collections.getByLibrary(Z.Libraries.userLibraryID,true);
  if(!folders.some(c=>c.id===shelfFolder))shelfFolder=null;
  syncFolder();
  const folded=new Set(),byParent=new Map();
  for(const c of folders){
   const id=c.parentID||null;
   if(!byParent.has(id))byParent.set(id,[]);
   byParent.get(id).push(c);
  }
  function branches(){
   tree.replaceChildren();
   function add(c,depth){
    const id=c?.id||null;
    const h=row(tree,'dz-folder');
    h.style.paddingInlineStart=depth*16+'px';
    const children=byParent.get(id)||[];
    if(children.length){
     const b=icon(h,'chevron-12',folded.has(id)?'展开':'折叠',()=>{
      if(folded.has(id))folded.delete(id);else folded.add(id);branches();
     });
     b.setAttribute('aria-expanded',String(!folded.has(id)));
    }else h.style.paddingInlineStart=(depth*16+22)+'px';
    const name=c?.name||'我的文库';
    const b=button(h,'',()=>{shelfFolder=id;syncFolder();branches();reset()},name,'dz-file');
    itemGlyph(b,c?'collection':'library');el('span',b,'dz-ws-name',name);
    b.setAttribute('aria-pressed',String(id===shelfFolder));
    if(!folded.has(id))for(const v of children)add(v,depth+1);
   }
   add(null,0);
  }
  branches();
 }
 const list=el('div',p,'dz-list dz-papers');
 let count=80,rows=[];
 function reset(){count=80;list.scrollTop=0;draw();save()}
 search.oninput=reset;
 const papers=(await allPDF()).filter(a=>a.key!==except);
 if(papers.length)await Z.Items.loadDataTypes([...new Set(papers.flatMap(x=>[x,x.parentItem||x]))],['itemData','creators','collections']);
 if(!p.isConnected)return;
 rows=papers.map(a=>{
  const parent=a.parentItem||a,author=parent.getCreators().map(c=>c.lastName).join(', '),year=parent.getField('date')?.match(/\d{4}/)?.[0]||'';
  const title=fileName(a),d=state.docs[a.key]||{};
  return {a,title,d,author,year,folders:parent.getCollections(),last:d.last||0,search:paperSearchText(a,author,year)};
 });
 function draw(){
  list.replaceChildren();
  const q=search.value.toLowerCase().trim(),f=filters?libraryFilter:'all',key=opts.order||'last';
  if(filters)query=search.value;
  filter.setAttribute('aria-pressed',String(f!=='all'||key!=='last'||!!opts.reverse));
  const hits=rows.filter(r=>(!filters||!shelfFolder||r.folders.includes(shelfFolder))&&(!q||r.search.includes(q))&&
   (f==='fav'?r.d.fav:f==='all'||f===r.d.status));
  hits.sort((x,y)=>(opts.reverse?-1:1)*(key==='last'?y.last-x.last:key==='year'?compareValues(y.year,x.year):compareValues(x[key],y[key])));
  let active;
  for(const {a,title,d,author,year} of hits.slice(0,count)){
   const progress=d.total?((d.page||0)+1)+' / '+d.total:'';
   const hint=[title,author,year,statuses().find(([id])=>id===d.status)?.[1],progress,a.attachmentFilename].filter(Boolean).join('\n');
   const b=button(list,'',()=>fn(a),hint,'dz-file dz-pdf');
   itemGlyph(b,'item-type/attachment-pdf');
   el('span',b,'dz-ws-name',(d.fav?'★  ':'')+title);
   if(opts.progress&&progress)el('span',b,'dz-progress',progress);
   b.dataset.key=a.key;
   if(current()?.key===a.key){active=b;b.setAttribute('aria-current','true')}
   if(filters)b.oncontextmenu=e=>{e.stopPropagation();paperMenu(a,b,e)};
   b.draggable=true;b.ondragstart=e=>{e.dataTransfer.setData('zotero/item',String(a.id));e.dataTransfer.setData('text/plain',title)};
  }
  if(hits.length>count)button(list,'加载更多',()=>{count+=80;draw()});
  if(!hits.length)el('div',list,'dz-blank',papers.length?'没有匹配的论文':'暂无 PDF');
  if(active&&!q&&count===80)active.scrollIntoView({block:'nearest'});
 }
 draw();
}
function paperMenu(a,b,e){
 popupMenu(b,pop=>{
  const {add,group,line}=menuBuilder(pop),d=docInfo(a);
  add('打开',()=>openPDF(a));
  if(current()&&current().key!==a.key)add('与当前文献对读',()=>{docInfo().compareKey=a.key;render('compare')});
  add('收藏',()=>{d.fav=!d.fav;render()},!!d.fav);
  group('阅读状态',m=>{for(const [v,l] of [['','未标记'],...statuses()])m.add(l,()=>{d.status=v;render()},(d.status||'')===v);
   m.add('新增状态…',()=>{const name=prompt('阅读状态')?.trim();if(!name||statuses().some(x=>x[1]===name))return;
    d.status=uid();(state.statuses??=[]).push([d.status,name]);libraryFilter='all';render()});
   if(state.statuses?.length)m.group('移除自定义状态',sub=>{for(const [id,name] of state.statuses)sub.add(name,()=>{
    if(!confirm('移除状态「'+name+'」并清空此标记？'))return;
    for(const doc of Object.values(state.docs))if(doc.status===id)delete doc.status;
    state.statuses=state.statuses.filter(x=>x[0]!==id);libraryFilter='all';render();
   })});
  });
  add('添加到画布',()=>{insert({text:fileName(a),src:{key:a.key,page:d.page||0}});toast('已添加到「'+board().name+'」')});
  add('关联与反向引用',()=>showGraph('p'+a.key));line();
  add('修改显示标题…',async()=>{const t=window.prompt('显示标题',fileName(a))?.trim();if(t){a.setField('title',t);await a.saveTx();render()}});
  add('移入回收站…',async()=>{if(window.confirm('将「'+fileName(a)+'」移入读者回收站？可在文库恢复。')){await Z.Items.trashTx([a.id]);render()}});
  line();add('导入本地 PDF…',importFiles);
 },e);
}
async function library(p){
 p.oncontextmenu=e=>{if(e.target.closest('input,select'))return;popupMenu(p,pop=>menuBuilder(pop).add('导入本地 PDF…',importFiles),e)};
 p.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy'}};
 p.ondrop=guard(async e=>{
  if(!e.dataTransfer.files.length)return;
  e.preventDefault();e.stopPropagation();await importFiles(Array.from(e.dataTransfer.files,f=>f.mozFullPath));
 });
 await paperList(p,openPDF,null,true);
}
async function importFiles(paths){
  if(!Array.isArray(paths)){
  const fp=new FilePicker();fp.init(window,'导入 PDF 副本',fp.modeOpenMultiple);fp.appendFilter('PDF','*.pdf');
  if(await fp.show()!==fp.returnOK)return;
  paths=fp.files;
  }
  const collections=T.selectedType==='library'?ZoteroPane.getSelectedCollections(true):[];
  let count=0;
  for(const file of paths){
   if(!/\.pdf$/i.test(file))continue;
   await Z.Attachments.importFromFile({libraryID:Z.Libraries.userLibraryID,file,moveFile:false,collections:collections?.length?collections:undefined});count++;
  }
  render();toast('已复制 '+count+' 份 PDF 到读者文库');
 }
