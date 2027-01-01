const isPDF=a=>a?.isAttachment()&&a.attachmentContentType==='application/pdf'&&!a.deleted;
function fileName(a){
 const title=label(a);
 return !title||/^(PDF|全文|英文原版|中英双语|中文版|补充材料)$/i.test(title)?a.attachmentFilename||title:title;
}
function paperMatch(a,q){
 return !q||[fileName(a),a.attachmentFilename,a.parentItem&&label(a.parentItem),a.parentItem?.getField('firstCreator')].join(' ').toLowerCase().includes(q);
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
let libraryFilter='all',query='';
async function paperList(p,fn,except,filters=false){
 const sr=row(p,'dz-tools'),search=input(sr,except?'选择第二篇 PDF':'搜索 PDF',filters?query:'');
 let filter;
 if(filters)filter=choose(sr,[['all','所有文献'],['fav','收藏'],...statuses()],libraryFilter,()=>draw());
 const list=el('div',p,'dz-list');
 const papers=(await allPDF()).filter(a=>a.key!==except);
 if(papers.length)await Z.Items.loadDataTypes([...new Set(papers.flatMap(x=>[x,x.parentItem||x]))],['itemData']);
 if(!p.isConnected)return;
 papers.sort((a,b)=>(state.docs[b.key]?.last||0)-(state.docs[a.key]?.last||0));
 let count=80;
 function draw(){
  list.replaceChildren();
  let q=search.value.toLowerCase().trim(),f=filter?.value||'all';
  if(filters){query=q;libraryFilter=f}
  let n=0;
  for(let a of papers){
   let d=state.docs[a.key]||{},title=fileName(a);
   if(f==='fav'?!d.fav:f!=='all'&&f!==d.status)continue;
   if(!paperMatch(a,q))continue;
   if(++n>count){button(list,'加载更多',()=>{count+=80;draw()});break}
   const b=button(list,(d.fav?'★  ':'')+title,()=>fn(a),a.attachmentFilename,'item dz-pdf');
   b.dataset.key=a.key;
   if(filters)b.oncontextmenu=e=>{e.stopPropagation();paperMenu(a,b,e)};
   const detail=[statuses().find(([id])=>id===d.status)?.[1],d.total?'第 '+(d.page+1)+' / '+d.total+' 页':''].filter(Boolean).join('   ·   ');
   if(detail)el('small',b,'',detail);
   b.draggable=true;b.ondragstart=e=>{e.dataTransfer.setData('zotero/item',String(a.id));e.dataTransfer.setData('text/plain',title)};
  }
  if(!n)el('div',list,'dz-blank',papers.length?'没有匹配的论文':'暂无 PDF');
 }
 search.oninput=draw;draw();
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
