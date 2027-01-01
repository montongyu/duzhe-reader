let secondary=null;
const opening=new Map();
async function openSecondary(right){
 let r=Z.Reader._readers.find(t=>t.itemID===right.id&&t.tabID&&$(t.tabID));
 if(r)return r;
 if(opening.has(right.id))return opening.get(right.id);
 const action=(async()=>{
  const t=T._tabs.find(t=>t.type==='reader-unloaded'&&t.data?.itemID===right.id);
  if(t)t.type='reader-loading';
  try{
   const opened=await Z.Reader.open(right.id,null,{openInBackground:true,allowDuplicate:true,tabID:t?.id,title:fileName(right)});
   if(t)T.markAsLoaded(t.id);
   return opened;
  }catch(e){if(t)t.type='reader-unloaded';throw e}
 })();
 opening.set(right.id,action);
 try{return await action}finally{opening.delete(right.id)}
}
function study(p){
 const top=el('div',p,'dz-stack'),grip=el('div',p,'dz-rule'),bottom=el('div',p,'dz-stack');
 p.style.flexDirection=(state.across?'row':'column')+(state.flip?'-reverse':'');
 grip.classList.toggle('across',!!state.across);
 const update=()=>top.style.flex='0 0 '+state.ratio+'%';update();
 let start;drag(grip,(x,y)=>{state.ratio=clamp(start+(state.flip?-1:1)*(state.across?x/p.clientWidth:y/p.clientHeight)*100,20,73);update()},save,()=>{start=state.ratio});
 grip.ondblclick=()=>{state.ratio=42;update();save()};
 canvas(bottom);return editNote(top);
}
function fitPair(align=false){
 const views=[pdf(reader())?.pdfViewer,pdf(secondary)?.pdfViewer];
 if(!views.every(v=>v?.pagesCount&&v.container.clientWidth))return false;
 for(const v of views){
  const first=v.currentPageNumber===1&&v.container.scrollTop<24;
  v.currentScaleValue='page-width';
  if(align||first){
   const pg=v.getPageView(v.currentPageNumber-1)?.div;
   if(pg)v.container.scrollTop=Math.max(0,pg.offsetTop-v.getPageView(0).div.offsetTop);
  }
 }
 return true;
}
function compareChoices({add,line,group}){
 const a=current(),d=docInfo(a),right=secondary?._item;
 if(!a||!right||mode!=='compare')return;
 add('更换第二篇文献…',()=>{delete d.compareKey;render()});
 add('交换位置',async()=>{
  const dest=docInfo(right);dest.compareKey=a.key;
  if(d.anchors?.[right.key])(dest.anchors??={})[a.key]=d.anchors[right.key].map(([x,y])=>[y,x]);
  else if(dest.anchors)delete dest.anchors[a.key];
  await openPDF(right);
 });
 add(state.vertical?'左右排列':'上下排列',()=>{state.vertical=!state.vertical;render()});
 add('均分窗口',()=>{delete state.width.compare;delete state.compareHeight;render()});
 add('适合宽度并对齐当前页',()=>fitPair(true));
 add('在新窗口打开第二篇',()=>Z.Reader.open(right.id,null,{openInWindow:true}));
 line();
 anchorsMenu({add,group},d,right);
 add('同步滚动',()=>{state.link=!state.link;save()},!!state.link);
 add('同步缩放',()=>{state.linkZoom=!state.linkZoom;save()},!!state.linkZoom);
}
async function compare(p){
 const a=current(),d=docInfo(a),right=byKey(d.compareKey);
 let well;
 if(!isPDF(right)||right.parentItem?.deleted||right.key===a.key){
  return paperList(p,v=>{d.compareKey=v.key;render()},a.key);
 }
 well=pairedPane(p);
 const r=await openSecondary(right);
 if(!well.isConnected||!r||current()!==a||r.tabID===T.selectedID)return;
 secondary=r;
 r._iframe.docShellIsActive=true;
 const pane=$(r.tabID);
 if(!pane)throw Error('请先在标签页打开第二篇文献');
 const old=pane.style.cssText,prev=deck.parentElement.style.flexDirection;
 const vertical=!!state.vertical;
 if(vertical){
  split.classList.add('horizontal');deck.parentElement.style.flexDirection='column';
  box.style.height=state.compareHeight?state.compareHeight+'%':'calc(50% - 3px)';box.style.width='100%';
  let height;
  drag(split,(_,dy)=>{state.compareHeight=clamp((height-dy)/box.parentElement.clientHeight*100,22,76);box.style.height=state.compareHeight+'%'},save,()=>{height=box.clientHeight});
 }
 const position=()=>{
  const b=well.getBoundingClientRect();
  pane.style.cssText=old+';display:flex!important;position:fixed!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;z-index:50!important;inset:auto!important;left:'+b.left+'px!important;top:'+b.top+'px!important;width:'+b.width+'px!important;height:'+b.height+'px!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important';
 };
 let resizeObs=new ResizeObserver(position);resizeObs.observe(well);position();
 cleanup.push(()=>{
  $('dz-popup')?.hidePopup();
  secondary=null;resizeObs.disconnect();pane.style.cssText=old;
  if(pane.isConnected)r._updateDocShellActivity();
  if(vertical){deck.parentElement.style.flexDirection=prev;box.style.height='';split.classList.remove('horizontal');widthDrag()}
 });
 await r._initPromise;
 const a1=reader();
 let prior=null,zval=null,busy=0;
 if(!well.isConnected)return;
 if(d.fitPartner!==right.key){
  for(let i=0;i<32&&well.isConnected;i++){
   await later(100);
   if(!well.isConnected)return;
   if(fitPair()){d.fitPartner=right.key;save();break}
  }
 }
 if(!well.isConnected)return;
 // Reader restores a small PDF margin as scroll offset when a tab reopens.
 // Correct only near the very top and leave intended reading positions alone.
 let touched=false;
 const stopAlign=()=>{touched=true};
 for(const view of [a1,r]){
  const win=pdf(view)?.pdfViewer?.container;
  if(win)for(const type of ['wheel','pointerdown','keydown'])listen(win,type,stopAlign,true);
 }
 for(const delay of [180,600,1200]){
  const timeout=setTimeout(()=>{
   if(touched||!well.isConnected||a1!==reader())return;
   const views=[pdf(a1)?.pdfViewer,pdf(r)?.pdfViewer];
   if(views.every(v=>v?.currentPageNumber===1&&v.container.scrollTop<26))
    for(const v of views)v.container.scrollTop=0;
  },delay);
  cleanup.push(()=>clearTimeout(timeout));
 }
 const timer=setInterval(()=>{
  if(!pane.isConnected){delete d.compareKey;render();return}
  if(a1!==reader())return;
  if(!state.link&&!state.linkZoom){prior=null;return}
  try{
   let views=[pdf(a1).pdfViewer,pdf(r).pdfViewer];
   let pos=views.map(v=>v.container.scrollTop/Math.max(1,v.container.scrollHeight-v.container.clientHeight)),scales=views.map(v=>v.currentScale);
   if(!prior){prior=pos;zval=scales;return}
   if(busy)busy--;
   else for(let i=0;i<2;i++){
    let other=views[1-i],c=other.container;
    if(state.linkZoom&&Math.abs(scales[i]-zval[i])>.002){other.currentScale=scales[i];busy=2;break}
    if(state.link&&Math.abs(pos[i]-prior[i])>.00001){c.scrollTop=remap(pos[i],d.anchors?.[right.key]||[],i===1)*(c.scrollHeight-c.clientHeight);busy=1;break}
   }
   prior=pos;zval=scales;
  }catch{}
 },90);
 cleanup.push(()=>clearInterval(timer));
}
function widthDrag(){
 let w;drag(split,dx=>{state.width[widthKey()]=clamp((w+(isLeft()?dx:-dx))/Math.max(1,deck.parentElement.clientWidth-split.offsetWidth)*100,8,85);resize()},save,()=>{w=box.clientWidth});
}
function saveSpace(name){
 if(!name?.trim())return;
 const prev=state.previous;
 let entry={name:name.trim(),id:uid(),src:source(),layout:mode==='space'?prev:mode,board:board().id,ratio:state.ratio,width:{...state.width},vertical:state.vertical,compareKey:docInfo().compareKey,note:docInfo().note,
  tabs:Z.Reader._readers.filter(r=>r.tabID&&r._item&&isPDF(r._item)).map(r=>({key:r._item.key,page:Math.max(0,(pdf(r)?.page||1)-1),zoom:pdf(r)?.pdfViewer?.currentScaleValue})),
  docks:{...state.docks},flip:state.flip,across:state.across,companion:state.companion,flipPair:state.flipPair,pairRatio:state.pairRatio,
  viewport:{x:board().x,y:board().y,zoom:board().zoom},full:state.full,compareHeight:state.compareHeight,link:state.link,linkZoom:state.linkZoom};
 state.spaces.unshift(entry);save();return entry;
}
async function restore(entry){
 render('');
 let missing=0;
 for(const t of entry.tabs){
  if(!isPDF(byKey(t.key))){missing++;continue}
  await jump(t);
  let r=reader();if(r){await r._initPromise;if(t.zoom&&pdf(r))pdf(r).pdfViewer.currentScaleValue=t.zoom}
 }
 if(entry.src.key&&isPDF(byKey(entry.src.key))){
  await jump(entry.src);
  const d=docInfo(byKey(entry.src.key));d.compareKey=entry.compareKey||entry.other;d.note=entry.note;
 }else T.select('zotero-pane');
 Object.assign(state,{docks:{...entry.docks},flip:entry.flip,across:entry.across,companion:entry.companion,flipPair:entry.flipPair,pairRatio:entry.pairRatio,board:entry.board,width:{...entry.width},ratio:entry.ratio,vertical:entry.vertical,full:entry.full,compareHeight:entry.compareHeight,link:entry.link,linkZoom:entry.linkZoom});
 if(board().id===entry.board)Object.assign(board(),entry.viewport);else{state.board=board().id;missing++}
 render(entry.layout||'');toast('已恢复「'+entry.name+'」'+(missing?'，有 '+missing+' 份附件不可用':''));
}
function spaces(p){
 const s=el('div',p,'dz-scroll');let h=row(s);
 el('b',h,'dz-grow','工作区');
 icon(h,'input-dual','论文对比表',openGrid);
 icon(h,'related','关联与反向引用',()=>showGraph());
 icon(h,'plus','保存当前布局',()=>{let name=prompt('工作区名称',modeLabels[state.previous]||'文献精读');if(name){saveSpace(name);render()}});
 for(const a of state.spaces){
  let t=row(s,'dz-entry');
  button(t,a.name,()=>restore(a),'恢复工作区 · '+(modeLabels[a.layout]||'单栏'),'item');
  icon(t,'trash','删除工作区',()=>{if(confirm('仅移除此布局？文献和笔记都会保留。')){state.spaces=state.spaces.filter(t=>t!==a);render()}});
 }
 const tools=row(s,'dz-index');el('b',tools,'dz-grow','笔记库');
 const trash=icon(tools,'trash','恢复已删除笔记',()=>popupMenu(trash,pop=>{
  const m=menuBuilder(pop);
  if(!state.noteTrash?.length)m.add('回收站为空',()=>{}).disabled=true;
  for(const n of state.noteTrash||[])m.add('恢复 · '+(n.text||n.quote||citation(n.src)).slice(0,48),()=>{recoverNote(n);render()});
 }));
 const field=input(s,'按笔记内容或标签筛选');field.style.width='100%';
 const section=el('div',s);let limit=100,indexed=state.notes;noteIndex().then(a=>{indexed=a;if(s.isConnected)draw()}).catch(report);
 function draw(){
  section.replaceChildren();
  let count=0;
  for(const n of indexed.slice().reverse()){
   const t=[(n.layout||n).tags,n.text,n.quote,citation(n.src)].filter(Boolean).join(' · ');
   if(!t.toLowerCase().includes(field.value.toLowerCase()))continue;
   if(++count>limit){button(section,'加载更多',()=>{limit+=100;draw()});break}
   button(section,t.slice(0,140),async()=>{await jump(n.src);if(n.markdown){docInfo(byKey(n.src.key)).markdown=n.id;render('editor')}else render('margin')},t,'item');
  }
 }
 field.oninput=draw;draw();
 icon(tools,'export','导出页边笔记',async()=>{
  const path=await pick('保存笔记','md','读者笔记.md');if(!path)return;
  const list=await noteIndex();await IOUtils.writeUTF8(path,list.map(n=>'## '+citation(n.src)+'\n\n> '+n.quote+'\n\n'+n.text).join('\n\n'));toast('笔记已导出');
 });
 icon(h,'folder','从 Zotero 文库副本导入',importPanel);
 icon(h,'folder-open','打开文库目录',()=>Z.File.reveal(PathUtils.join(rootPath,'zotero.sqlite')));
}

