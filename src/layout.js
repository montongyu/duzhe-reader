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
 const update=()=>top.style.flex='0 0 calc('+state.ratio+'% - 3px)';update();
 let start;drag(grip,(x,y)=>{state.ratio=clamp(start+(state.flip?-1:1)*(state.across?x/p.clientWidth:y/p.clientHeight)*100,20,73);update()},save,()=>{start=state.ratio});
 grip.title='拖动调整比例，双击均分';grip.ondblclick=()=>{state.ratio=50;update();save()};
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
 if(well.isConnected){fitTools(a1);fitTools(r)}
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
 let entry={name:name.trim(),id:uid(),src:source(),layout:mode==='space'?prev:mode,board:board().id,ratio:state.ratio,width:{...state.width},vertical:state.vertical,compareKey:docInfo().compareKey,note:docInfo().note,markdown:docInfo().markdown||null,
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
  if('markdown' in entry)d.markdown=entry.markdown;
 }else T.select('zotero-pane');
 Object.assign(state,{docks:{...entry.docks},flip:entry.flip,across:entry.across,companion:entry.companion,flipPair:entry.flipPair,pairRatio:entry.pairRatio,board:entry.board,width:{...entry.width},ratio:entry.ratio,vertical:entry.vertical,full:entry.full,compareHeight:entry.compareHeight,link:entry.link,linkZoom:entry.linkZoom});
 if(board().id===entry.board)Object.assign(board(),entry.viewport);else{state.board=board().id;missing++}
 render(entry.layout||'');toast('已恢复「'+entry.name+'」'+(missing?'，有 '+missing+' 份附件不可用':''));
}
function spaceNoteTitle(n){
 const line=n.text?.trim().split(/\r?\n/,1)[0].replace(/^#{1,6}\s+/,'').trim();
 return line||n.quote?.trim()||citation(n.src)||'未命名笔记';
}
function spaces(p){
 const pane=el('div',el('div',p,'dz-ws-host'),'dz-workspace');
 const separator=el('div',pane,'dz-ws-divider');
 separator.title='拖动调整分类宽度，双击恢复';
 function setWidth(w){
  if(w)pane.style.setProperty('--tree-width','clamp(130px,'+w+'px,100% - 164px)');
  else pane.style.removeProperty('--tree-width');
 }
 setWidth(state.treeSize);
 let base;
 drag(separator,x=>setWidth(state.treeSize=clamp(base+x,130,pane.clientWidth-164)),save,()=>{base=tree.offsetWidth});
 separator.ondblclick=()=>{delete state.treeSize;setWidth();save()};
 const nav=el('div',pane,'dz-ws-nav'),main=el('div',pane,'dz-ws-main');
 const left=row(nav,'dz-ws-tools'),right=row(main,'dz-ws-tools');
 function tool(parent,id,title,action,size=20){
  const b=icon(parent,id,title,action);
  b.style.setProperty('--glyph','url("chrome://zotero/skin/'+size+'/universal/'+id+'.svg")');
  return b;
 }
 tool(left,'add-collection','保存当前布局',()=>{
  const a=saveSpace(prompt('工作区名称',modeLabels[state.previous]||'文献精读'));
  if(a){expand(true);showLayouts();tree.scrollTop=0}
 });
 const search=tool(left,'magnifier','搜索笔记',()=>toggleSearch(true));
 tool(right,'input-dual','论文对比表',openGrid,16);
 tool(right,'related','关联与反向引用',()=>showGraph(),16);
 const folders=tool(right,'folder-open','文库操作',()=>popupMenu(folders,pop=>{
  const m=menuBuilder(pop);
  m.add('从 Zotero 文库副本导入…',importPanel);
  m.add('打开文库目录',()=>Z.File.reveal(PathUtils.join(rootPath,'zotero.sqlite')));
 }));
 folders.setAttribute('aria-haspopup','menu');
 const chosen=new Set();
 let anchor=null;
 function updateSelection(){
  for(const b of list.querySelectorAll('[data-note]'))b.setAttribute('aria-pressed',String(chosen.has(b.dataset.note)));
  exp.title=chosen.size?'导出所选笔记为 Markdown（'+chosen.size+'）':'导出全部笔记为 Markdown';
  exp.setAttribute('aria-label',exp.title);
 }
 const exp=tool(right,'export','导出全部笔记为 Markdown',async()=>{
  const selected=chosen.size?notes.filter(n=>chosen.has(String(n.id))):null;
  const path=await pick('保存笔记','md','读者笔记.md');if(!path)return;
  const items=selected||await noteIndex();
  await IOUtils.writeUTF8(path,items.map(n=>'## '+citation(n.src)+'\n\n'+(n.quote?'> '+n.quote.replaceAll('\n','\n> ')+'\n\n':'')+(n.text||'')).join('\n\n'));toast('笔记已导出');
 });
 const find=row(pane,'dz-ws-find'),field=searchBox(find,'搜索笔记、标签或来源');
 field.setAttribute('aria-label',field.placeholder);
 icon(find,'minus','关闭搜索',()=>toggleSearch(false));
 find.hidden=true;
 function toggleSearch(on){
  find.hidden=!on;pane.classList.toggle('searching',on);
  if(on)field.focus();
  else{field.value='';search.focus();filter()}
 }
 field.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();toggleSearch(false)}});
 const tree=el('div',nav,'dz-ws-tree');
 tree.setAttribute('role','navigation');tree.setAttribute('aria-label','工作区');
 function entry(parent,text,glyph,action,title=text){
  const b=button(parent,'',action,title,'dz-ws-row');
  itemGlyph(b,glyph);
  el('span',b,'dz-ws-name',text);
  return b;
 }
 const home=entry(tree,'工作区','library',()=>expand(branch.hidden));
 const branch=el('div',tree),layouts=el('div',branch);
 function expand(open){branch.hidden=!open;home.setAttribute('aria-expanded',String(open))}
 expand(true);
 function showLayouts(){
  layouts.replaceChildren();
  for(const a of state.spaces){
   const line=row(layouts,'dz-ws-layout');
   const b=entry(line,a.name,'collection',()=>restore(a),a.name+' · 恢复'+(modeLabels[a.layout]||'单栏')+'布局');
   function remove(){
    if(!confirm('移除工作区「'+a.name+'」？文献和笔记都会保留。'))return;
    state.spaces=state.spaces.filter(t=>t!==a);save();showLayouts();
   }
   function rename(){
    line.replaceChildren();const t=input(line,'工作区名称',a.name);
    let done=false;
    const finish=apply=>{
     if(done)return;done=true;
     if(apply&&t.value.trim()){a.name=t.value.trim();save()}
     showLayouts();
    };
    t.onblur=()=>finish(true);
    t.onkeydown=e=>{if(!e.isComposing&&['Enter','Escape'].includes(e.key)){e.preventDefault();finish(e.key==='Enter')}};
    t.focus();t.select();
   }
   b.onkeydown=e=>{if(e.key==='F2'){e.preventDefault();rename()}};
   icon(line,'trash','删除工作区',remove);
   b.oncontextmenu=e=>popupMenu(b,pop=>{
    const m=menuBuilder(pop);m.add('恢复工作区',()=>restore(a));m.add('重命名',rename).setAttribute('acceltext','F2');m.add('删除工作区…',remove);
   },e);
  }
 }
 showLayouts();
 let group='all',limit=100,notes=[],sort=0;
 const filters=new Map();
 const book=row(branch,'dz-ws-book'),kinds=el('div',branch,'dz-ws-kinds');
 const toggle=button(book,'',()=>{
  kinds.hidden=!kinds.hidden;
  toggle.setAttribute('aria-expanded',String(!kinds.hidden));
  toggle.title=kinds.hidden?'展开笔记库':'折叠笔记库';
 },'折叠笔记库','dz-ws-toggle');
 toggle.setAttribute('aria-expanded','true');
 for(const [id,label,glyph,parent] of [
  ['all','笔记库','item-type/note',book],
  ...(current()?[['current','当前文献','item-type/attachment-pdf',kinds]]:[]),
  ['markdown','Markdown','collection',kinds],
  ['margin','页边笔记','collection',kinds],
  ['annotation','PDF 批注','collection',kinds],
  ['trash','回收站',state.noteTrash?.length?'trash-full':'trash',branch]
 ]){
  const b=entry(parent,label,glyph,()=>{group=id;filter()});
  b.dataset.filter=id;filters.set(id,b);
 }
 const header=button(main,'标题',()=>{sort=sort===1?-1:1;header.dataset.sort=sort;filter()},'按标题排序','dz-ws-header');
 header.oncontextmenu=e=>popupMenu(header,pop=>{
  const m=menuBuilder(pop);
  for(const [key,label] of [['page','显示页码'],['source','显示来源']])
   m.add(label,()=>{const cols=state.noteColumns??={};cols[key]=!cols[key];draw();save()},!!state.noteColumns?.[key]);
 },e);
 const list=el('div',main,'dz-ws-list');
 list.setAttribute('aria-label','笔记列表');
 function filter(){
  for(const [id,b] of filters)b.setAttribute('aria-pressed',String(id===group));
  exp.disabled=group==='trash';chosen.clear();anchor=null;updateSelection();
  limit=100;list.scrollTop=0;draw();
 }
 async function open(n){
  if(group==='trash'){
   if(confirm('恢复笔记「'+spaceNoteTitle(n).slice(0,60)+'」？')){recoverNote(n);render('space')}
   return;
  }
  await jump(n.src);
  if(current()?.key!==n.src.key)return;
  if(n.markdown){docInfo().markdown=n.id;render('editor')}else render('margin');
 }
 function draw(){
  list.replaceChildren();
  const query=field.value.trim().toLowerCase();
  const items=group==='trash'?[...(state.noteTrash||[])]:notes.filter(n=>group==='all'||group==='current'&&n.src.key===current()?.key||group===(n.markdown?'markdown':n.it?'annotation':'margin'));
  if(sort)items.sort((a,b)=>sort*spaceNoteTitle(a).localeCompare(spaceNoteTitle(b),'zh',{numeric:true}));
  let count=0;
  for(const n of items){
   const text=[(n.layout||n).tags,n.text,n.quote,citation(n.src)].filter(Boolean).join(' · ');
   if(query&&!text.toLowerCase().includes(query))continue;
   if(++count>limit){button(list,'加载更多',()=>{limit+=100;draw()});break}
   const b=entry(list,spaceNoteTitle(n),n.it?'item-type/attachment-pdf':'item-type/note',()=>open(n),(group==='trash'?'恢复 · ':'')+text);
   b.dataset.note=String(n.id);
   if(state.noteColumns?.source)el('span',b,'dz-ws-origin',citation(n.src).split(' · 第 ')[0]);
   if(state.noteColumns?.page)el('span',b,'dz-ws-page',String((n.src.page||0)+1));
   if(group==='trash')continue;
   b.onclick=guard(e=>{
    if(!e.ctrlKey&&!e.shiftKey)return open(n);
    const id=b.dataset.note;
    const ids=[...list.querySelectorAll('[data-note]')].map(el=>el.dataset.note);
    if(e.shiftKey&&ids.includes(anchor)){
     const a=ids.indexOf(anchor),z=ids.indexOf(id);if(!e.ctrlKey)chosen.clear();
     ids.slice(Math.min(a,z),Math.max(a,z)+1).forEach(k=>chosen.add(k));
    }else{
     if(chosen.has(id))chosen.delete(id);else chosen.add(id);anchor=id;
    }
    updateSelection();
   });
   b.oncontextmenu=e=>popupMenu(b,pop=>{
    if(!chosen.has(b.dataset.note)){chosen.clear();chosen.add(b.dataset.note);anchor=b.dataset.note;updateSelection()}
    const m=menuBuilder(pop);
    m.add('打开笔记',()=>open(n));m.add(exp.title,()=>exp.click());
    m.add('取消选择',()=>{chosen.clear();anchor=null;updateSelection()});
   },e);
  }
  updateSelection();
  if(!count&&!list.hasAttribute('aria-busy'))el('div',list,'dz-blank',query?'没有匹配的笔记':group==='trash'?'回收站为空':'暂无笔记');
 }
 for(const area of [tree,list])area.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  const rows=Array.from(area.querySelectorAll('.dz-ws-row')).filter(b=>b.offsetHeight);
  const i=rows.indexOf(e.target);if(i<0)return;
  e.preventDefault();e.stopPropagation();
  rows[e.key==='Home'?0:e.key==='End'?rows.length-1:clamp(i+(e.key==='ArrowUp'?-1:1),0,rows.length-1)].focus();
 };
 field.oninput=filter;
 list.setAttribute('aria-busy','true');filter();
 noteIndex().then(a=>{
  if(!pane.isConnected)return;
  notes=a.reverse();list.removeAttribute('aria-busy');draw();
 }).catch(e=>{
  if(!pane.isConnected)return;
  notes=[...state.notes].reverse();list.removeAttribute('aria-busy');draw();report(e);
 });
}
