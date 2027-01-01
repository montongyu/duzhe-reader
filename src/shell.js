const H='http://www.w3.org/1999/xhtml',Z=Zotero,T=Zotero_Tabs,$=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b)), uid=()=>Services.uuid.generateUUID().toString().slice(1,-1);
const later=ms=>new Promise(ok=>setTimeout(ok,ms));
const modeLabels={shelf:'文献',margin:'页边',sticky:'贴纸',editor:'笔记',board:'画布',compare:'对读',study:'研读',space:'工作区'};
let state,box,bar,deck,split,rootPath,mode='',generation=0,cleanup=[],lastTab,toastTimer,saveTimer,pending=Promise.resolve(),loaded=false,activeBoard,editor;
function el(tag,parent,cls='',text){
 const x=document.createElementNS(H,tag);
 if(cls)x.className=cls;
 if(text!==undefined)x.textContent=text;
 if(parent)parent.append(x);
 return x;
}
function guard(fn){return (...args)=>{try{Promise.resolve(fn(...args)).catch(report)}catch(e){report(e)}}}
function button(p,label,fn,title='',cls=''){
 const x=el('button',p,cls,label);
 x.type='button';x.title=title||label;x.onclick=guard(fn);return x;
}
const row=(p,c='')=>el('div',p,'dz-row '+c);
function icon(p,id,title,fn){
 const b=button(p,'',fn,title,'dz-icon');
 b.setAttribute('aria-label',title);
 b.style.setProperty('--glyph','url("chrome://zotero/skin/16/universal/'+id+'.svg")');
 return b;
}
function toolbar(p){
 const h=row(p,'dz-tools');h.setAttribute('role','toolbar');return h;
}
function searchBox(p,hint,value=''){
 const wrap=row(p,'dz-search'),field=input(wrap,hint,value);
 field.setAttribute('aria-label',hint);
 const clear=icon(wrap,'cross','清空搜索',()=>{
  field.value='';field.dispatchEvent(new Event('input'));field.focus();
 });
 const sync=()=>clear.hidden=!field.value;
 field.addEventListener('input',sync);sync();
 field.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.isComposing&&field.value){e.preventDefault();clear.click()}
 });
 return field;
}
function itemGlyph(parent,glyph){
 const img=el('span',parent,'dz-ws-icon');
 const [folder,name]=glyph.includes('/')?glyph.split('/'):['collection-tree',glyph];
 for(const theme of ['light','dark','white'])img.style.setProperty('--'+theme,'url("chrome://zotero/skin/'+folder+'/16/'+theme+'/'+name+'.svg")');
 return img;
}
function menuBuilder(pop){
 const add=(name,action,check)=>{
  const node=document.createXULElement('menuitem');
  node.setAttribute('label',name);
  if(check!==undefined){node.setAttribute('type','checkbox');if(check)node.setAttribute('checked','true')}
  node.addEventListener('command',guard(action));pop.append(node);return node;
 };
 const line=()=>pop.append(document.createXULElement('menuseparator'));
 const group=(label,fill)=>{
  const menu=document.createXULElement('menu'),sub=document.createXULElement('menupopup');
  menu.setAttribute('label',label);menu.append(sub);pop.append(menu);fill(menuBuilder(sub));
 };
 return {add,line,group};
}
function popupMenu(anchor,fill,event){
 const old=$('dz-popup');if(old){old.hidePopup();old.remove()}
 const pop=document.createXULElement('menupopup');pop.id='dz-popup';
 (document.querySelector('popupset')||document.documentElement).append(pop);
 fill(pop);
 pop.addEventListener('popuphidden',e=>{if(e.target===pop)pop.remove()});
 if(event){event.preventDefault();pop.openPopupAtScreen(event.screenX,event.screenY,true)}
 else pop.openPopup(anchor,'after_end',0,0,false,false);
}
const glyphs={shelf:'library',margin:'attachment-annotations',sticky:'annotate-note',editor:'note',board:'group',compare:'input-dual',study:'book',space:'folder-open'};
function toolbarPrefs(){
 const key=T.selectedID==='zotero-pane'?'library':'reading';
 state.toolbars??={};
 return state.toolbars[key]??={hidden:[...(state.hiddenButtons||[])],order:Object.keys(modeLabels),style:'text'};
}
function toolbarSettings({add,line,group}){
 const prefs=toolbarPrefs();
 group(T.selectedID==='zotero-pane'?'文库页外观':'阅读页外观',m=>{
  for(const [v,title] of [['text','文字'],['icon','图标'],['both','图标和文字']])m.add(title,()=>{prefs.style=v;updateToolbar();save()},prefs.style===v);
  m.add('空间不足时只显示图标',()=>{prefs.compact=!prefs.compact;updateToolbar();save()},!!prefs.compact);
  m.add('恢复默认顺序',()=>{prefs.order=Object.keys(modeLabels);updateToolbar();save()});
 });
 line();
 const items=[];
 function update(keys){
  prefs.hidden=keys;
  for(const [id,node] of items){
   if(keys.includes(id))node.removeAttribute('checked');else node.setAttribute('checked','true');
  }
  updateToolbar();flush();
 }
 for(const [id,name] of Object.entries(modeLabels)){
  const entry=add(name,()=>{
   const hidden=prefs.hidden;
   update(hidden.includes(id)?hidden.filter(x=>x!==id):[...hidden,id]);
  },!prefs.hidden.includes(id));
  entry.setAttribute('closemenu','none');entry.setAttribute('autocheck','false');
  entry.setAttribute('data-switch',id);items.push([id,entry]);
 }
 line();add('全部显示',()=>update([]));add('全部隐藏',()=>update(Object.keys(modeLabels)));
}
function updateToolbar(){
 const prefs=toolbarPrefs();
 const order=[...new Set([...prefs.order,...Object.keys(modeLabels)])].filter(id=>Object.hasOwn(modeLabels,id));
 const nodes=Array.from(bar.children).sort((a,b)=>order.indexOf(a.dataset.id)-order.indexOf(b.dataset.id));
 for(let i=0;i<nodes.length;i++)if(bar.children[i]!==nodes[i])bar.insertBefore(nodes[i],bar.children[i]);
 for(const b of nodes){
  const id=b.dataset.id,active=mode===id,extra=b.classList.contains('dz-more');
  b.removeAttribute('data-overflow');b.hidden=!!prefs.hidden.includes(id)||(extra&&!active);
  if(!extra){
   b.setAttribute('aria-pressed',String(active));
   b.title=[b.getAttribute('aria-label'),keys(id)].filter(Boolean).join('  ');
   b.textContent=prefs.style==='icon'?'':modeLabels[id];b.classList.toggle('has-icon',prefs.style!=='text');
  }
 }
 bar.hidden=!bar.querySelector('button:not([hidden])');
 const more=$('dz-overflow');more.hidden=true;
 if(bar.hidden)return;
 if(prefs.compact&&bar.scrollWidth>bar.clientWidth){
  for(const b of nodes)if(!b.classList.contains('dz-more')){b.textContent='';b.classList.add('has-icon')}
 }
 if(bar.scrollWidth<=bar.clientWidth)return;
 more.hidden=false;
 const limit=bar.clientWidth-more.offsetWidth;
 const end=bar.getBoundingClientRect().left+limit;
 const cut=nodes.filter(b=>!b.hidden&&b.getBoundingClientRect().right>end);
 for(const b of cut)for(const x of nodes)if(!x.hidden&&x.dataset.id===b.dataset.id)x.dataset.overflow='true';

}
function setupToolbar(){
 bar=el('div',null,'dz');bar.id='dz-bar';bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','阅读布局');
 // Keep the layout menu outside the hideable, horizontally scrolling buttons.
 const slot=el('div',null,'dz');slot.id='dz-layout-slot';
 const more=icon(slot,'options','更多阅读工具',()=>popupMenu(more,pop=>{
  const m=menuBuilder(pop);
  for(const b of bar.querySelectorAll('[data-overflow]:not(.dz-more)')){
   const id=b.dataset.id;m.add(b.getAttribute('aria-label'),()=>b.click(),mode===id);
  }
 }));
 more.id='dz-overflow';more.hidden=true;more.setAttribute('aria-haspopup','menu');
 const layout=button(slot,'布局',layoutMenu,'阅读布局');
 layout.id='dz-layout-menu';
 layout.setAttribute('aria-label','阅读布局');
 layout.setAttribute('aria-haspopup','menu');
 layout.setAttribute('aria-expanded','false');
 layout.onkeydown=e=>{
  if(e.key==='ArrowDown'&&!e.defaultPrevented){e.preventDefault();layout.click()}
 };
 layout.oncontextmenu=e=>{
  e.stopPropagation();popupMenu(layout,pop=>toolbarSettings(menuBuilder(pop)),e);
 };
 $('zotero-tabs-toolbar').before(bar,slot);
 const hints={shelf:'文献',margin:'页边笔记',sticky:'便利贴',editor:'阅读笔记',board:'画布',compare:'双文献对读',study:'笔记与画布',space:'工作区'};
 for(const [id,name] of Object.entries(modeLabels)){
  const b=button(bar,name,()=>render(mode===id?'':id),hints[id]);b.dataset.id=id;
  b.setAttribute('aria-label',hints[id]);b.draggable=true;enablePanelDrag(b,id);
  b.style.setProperty('--glyph','url("chrome://zotero/skin/16/universal/'+glyphs[id]+'.svg")');
  b.ondragstart=e=>e.dataTransfer.setData('application/x-duzhe-toolbar',id);
  b.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-duzhe-toolbar'))e.preventDefault()};
  b.ondrop=e=>{
   const from=e.dataTransfer.getData('application/x-duzhe-toolbar'),prefs=toolbarPrefs();
   if(!prefs.order.includes(from)||from===id)return;
   e.preventDefault();const target=prefs.order.indexOf(id);
   prefs.order.splice(prefs.order.indexOf(from),1);prefs.order.splice(target,0,from);updateToolbar();save();
  };
  if(['board','editor','study','compare','sticky','margin'].includes(id)){
   const more=button(bar,'',()=>popupMenu(more,pop=>{
    const menu=menuBuilder(pop);
    if(id==='compare'&&secondary)compareChoices(menu);
    else if(id==='board'&&activeBoard)activeBoard.choices(menu);
    else if(id==='editor'&&editorMenu)editorMenu(menu);
    else if(['margin','sticky'].includes(id)&&current())menu.add(id==='sticky'?'新建便利贴':'新建页边笔记',()=>addNote()).setAttribute('acceltext',keys('note'));
    else {layoutChoices(pop);return}
    if(id==='sticky'&&current())stickyChoices(menu);
    dockMenu(menu);
    if(id==='compare'&&activeBoard)menu.group('画布操作',activeBoard.choices);
    if(id==='compare'&&editorMenu)menu.group('阅读笔记',editorMenu);
   }),name+'选项','dz-more');
   more.dataset.id=id;more.setAttribute('aria-label',more.title);more.setAttribute('aria-haspopup','menu');
  }
 }
 bar.oncontextmenu=e=>{e.stopPropagation();popupMenu(bar,pop=>toolbarSettings(menuBuilder(pop)),e)};
}
function layoutChoices(pop){
 const menu=menuBuilder(pop),{add,line,group}=menu;
 if(mode==='compare'&&secondary){compareChoices(menu);line()}
 dockMenu(menu);
 if(activeBoard){group('画布操作',activeBoard.choices);line()}
 if(editorMenu){group('阅读笔记',editorMenu);line()}
 if(current())add(mode==='sticky'?'新建便利贴':'新建页边笔记',()=>addNote()).setAttribute('acceltext',keys('note'));
 add('单栏阅读',()=>render(''),!mode).setAttribute('acceltext',keys('single'));
 for(const [key,name] of Object.entries({shelf:'文献',margin:'页边笔记',sticky:'便利贴',editor:'阅读笔记',board:'画布',compare:'双文献对读',study:'笔记与画布',space:'工作区'})){
  if(key==='shelf'||key==='space')line();
  add(name,()=>render(mode===key?'':key),mode===key);
 }
 line();add('立即保存工作区',saveNow);add('检查文库与 PDF…',integrityReport);
 readingChoices(menu);group('自定义右侧按钮',toolbarSettings);
}
function layoutMenu(){
 const layout=$('dz-layout-menu');
 if(layout.getAttribute('aria-expanded')==='true'&&$('dz-popup')){
  $('dz-popup').hidePopup();return;
 }
 popupMenu(layout.getClientRects().length?layout:bar,pop=>{
  layoutChoices(pop);
  pop.addEventListener('popupshown',e=>{
   if(e.target===pop)layout.setAttribute('aria-expanded','true');
  });
  pop.addEventListener('popuphidden',e=>{
   if(e.target===pop)layout.setAttribute('aria-expanded','false');
  });
 });
}
function input(p,placeholder,value='',multi=false){
 let x=el(multi?'textarea':'input',p);x.value=value;x.placeholder=placeholder;
 x.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation()});
 return x;
}
function choose(p,options,value,fn){
 const x=el('select',p);
 for(let [v,l] of options){let o=el('option',x,'',l);o.value=v}
 x.value=value;x.onchange=guard(()=>fn(x.value));return x;
}
function toast(msg,err=false){
 let n=$('dz-toast')||el('div',document.documentElement);n.id='dz-toast';
 n.textContent=msg;n.className=err?'error':'';clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>n.remove(),err?10000:2600);
}
function report(e){Z.logError(e);toast('读者 · '+(e.message||e),true);if(window.dzErrors)window.dzErrors.push(String(e)+' '+e.stack)}
function listen(target,type,fn,capture=false){
 target.addEventListener(type,fn,capture);cleanup.push(()=>target.removeEventListener(type,fn,capture));
}
function drag(grip,move,done=()=>{},start=()=>true){
 grip.onpointerdown=e=>{
  if(e.button!==0||start(e)===false)return;
  e.preventDefault();e.stopPropagation();
  const x=e.clientX,y=e.clientY;grip.setPointerCapture(e.pointerId);
  grip.onpointermove=ev=>move(ev.clientX-x,ev.clientY-y,ev);
  grip.onlostpointercapture=()=>{grip.onpointermove=grip.onlostpointercapture=null;done()};
 };
}
function flush(){
 clearTimeout(saveTimer);if(!loaded)return pending;
 const file=PathUtils.join(rootPath,'workspace.json');
 pending=pending.catch(()=>{}).then(()=>storeWorkspace(state,file));
 pending.catch(report);return pending;
}
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(flush,200)}
function newBoard(name){return {id:uid(),name,nodes:[],edges:[],x:28,y:36,zoom:1}}
function board(){return state.boards.find(b=>b.id===state.board)||state.boards[0]}
function reader(){return Z.Reader.getByTabID(T.selectedID)}
function pdf(r=reader()){try{return r?._iframeWindow?.wrappedJSObject?.document.querySelector('iframe')?.contentWindow.PDFViewerApplication}catch{return null}}
function byKey(k){
 if(typeof k!=='string'||!k)return null;
 try{return Z.Items.getByLibraryAndKey(Z.Libraries.userLibraryID,k)}catch{return null}
}
const current=()=>{let a=reader()?._item;return isPDF(a)?a:null};
const page=()=>Math.max(0,(pdf()?.page||1)-1);
function label(item){
 try{return item?.getField('title')||(item?.isAttachment()&&item.attachmentFilename)||'未命名文献'}
 catch{return '文献 '+(item?.key||'')}
}
function docInfo(item=current()){return item?(state.docs[item.key]??={}):{}}
async function jump(src){
 const item=byKey(src.key);
 if(!isPDF(item)||item.parentItem?.deleted)return toast('未找到来源附件，请检查回收站',true);
 const loc=src.ann&&byKey(src.ann)&&!byKey(src.ann).deleted?{annotationID:src.ann}:src.rect?{position:{pageIndex:src.page||0,rects:[src.rect]}}:{pageIndex:src.page||0};
 const opened=await Z.Reader.open(item.id,loc);
 if(!opened){
  for(let i=0;i<60&&reader()?.itemID!==item.id;i++)await later(50);
  const r=reader();if(r?.itemID===item.id)await r._initPromise;
 }
}
function source(){return current()?{key:current().key,page:page()}:{}}
function pickingPaper(){
 return ['margin','sticky','editor','study','compare'].includes(mode)&&!current();
}
function widthKey(){return pickingPaper()?'picker':mode}
function width(){
 const available=Math.max(0,deck.parentElement.clientWidth-split.offsetWidth);
 const library=T.selectedID==='zotero-pane';
 const key=widthKey();
 const preferred=state.width[key];
 if(key==='compare'&&!preferred)return Math.floor(available/2);
 const pct=preferred||({shelf:31,picker:31,margin:27,editor:34,space:30}[key]||48);
 const min=Math.min(255,Math.floor(available*.45));
 const keep=library&&available>=575+min&&!preferred?575:library?375:350;
 if(key==='space'&&!preferred&&available-keep>=370){
  return Math.min(available-keep,Math.max(410,Math.round(available*pct/100)));
 }
 return clamp(Math.round(available*pct/100),min,Math.max(min,available-keep));
}
function resize(){
 if(!mode)return;if(mode==='compare'&&state.vertical&&secondary){box.style.width='100%';return}
 box.style.width=expandedPanel||state.full&&mode==='board'?'100%':width()+'px';
}
function render(m=mode){
 if(m&&focusMode)immersive(false);
 if(m!==mode||!current())expandedPanel=false;
 generation++;
 if(editor?.isConnected)editor.saveSync();
 activeBoard?.finishCard();
 editor=null;editorMenu=null;activeBoard=null;cleanup.splice(0).forEach(f=>{try{f()}catch(e){Z.logError(e)}});
 if(m==='space'&&mode!=='space'&&generation>1)state.previous=mode;mode=m;state.mode=m;box.replaceChildren();
 box.dataset.mode=m;
 box.style.order=isLeft()?'-2':'';
 split.style.order=isLeft()?'-1':'';
 const full=expandedPanel||m==='board'&&state.full,overlay=m==='sticky'&&!!current();
 document.documentElement.classList.toggle('dz-open',!!m);
 box.style.display=m&&!overlay?'flex':'none';
 split.style.display=m&&!full&&!overlay?'block':'none';
 deck.style.setProperty('display',full?'none':'','important');
 resize();
 updateToolbar();
 if(!m){save();return}
 const panel=el('div',box,'dz-panel');
 if(pickingPaper()){
  guard(paperList)(panel,openPDF);
 }else{
  const fn=({shelf:library,margin:margin,sticky:stickies,editor:editNote,board:canvas,study:study,compare:compare,space:spaces})[m];
  if(m==='margin'||m==='sticky'){
   const a=current();
   guard(async()=>{
    await Z.Items.loadDataTypes([a],['childItems']);
    const list=a.getAnnotations();
    if(list.length)await Z.Items.loadDataTypes(list,['annotation','annotationDeferred']);
    if(panel.isConnected&&a===current())fn(panel);
   })();
  }else guard(fn)(panel);
 }
 save();
}
async function boot(){
 await Z.initializationPromise;await Z.uiReadyPromise;
 if(!document.getElementById('tabs-deck')||$('dz-bar'))return;
 deck=T.deck;rootPath=Z.DataDirectory.dir;
 let path=PathUtils.join(rootPath,'workspace.json');
 let first=newBoard('研究画布');
 state={version:1,docs:{},notes:[],boards:[first],board:first.id,spaces:[],width:{},mode:'',ratio:42};
 if(await IOUtils.exists(path)||await IOUtils.exists(path+'.bak')||await IOUtils.exists(path+'.tmp')){
  const saved=await recoverWorkspace(path);
  Object.assign(state,saved);
 }
 loaded=true;
 let style=el('style',document.documentElement,'',css);
 await Z.Libraries.get(Z.Libraries.userLibraryID).waitForDataLoad('item');
 hookSelection();
 setupToolbar();
 const view=$('menu_viewPopup');
 if(view){
  const menu=document.createXULElement('menu'),pop=document.createXULElement('menupopup');
  menu.setAttribute('label','阅读布局');menu.id='dz-view';menu.append(pop);
  pop.addEventListener('popupshowing',e=>{if(e.target===pop){pop.replaceChildren();layoutChoices(pop)}});
  view.append(document.createXULElement('menuseparator'),menu);
 }
 split=el('div');split.id='dz-split';box=el('div',null,'dz');box.id='dz-box';deck.after(split,box);
 widthDrag();
 split.ondblclick=()=>{if(mode==='compare'&&state.vertical&&secondary){delete state.compareHeight;box.style.height='calc(50% - 3px)'}else{delete state.width[widthKey()];resize()}save()};
 let pendingResize=0;
 window.addEventListener('resize',()=>{cancelAnimationFrame(pendingResize);pendingResize=requestAnimationFrame(updateToolbar)});
 window.addEventListener('resize',resize);
 startReading();
 lastTab=T.selectedID;
 let prevItem=current()?.key,prevPage=-1;
 const refresh=guard(()=>{
  const key=current()?.key;
  if(lastTab!==T.selectedID||key!==prevItem){
   const swapped=key&&prevItem!==key&&(!mode||prevItem&&mode!=='space'&&mode!=='compare');
   lastTab=T.selectedID;prevItem=key;prevPage=-1;
   if(key){let a=current();docInfo(a).last=Date.now();save()}
   expandedPanel=false;
   if(swapped&&applyPaperLayout(docInfo().layout))return;
   if(mode==='space'&&box.firstChild?.dataset.grid)openGrid();
   else if(mode&&!(mode==='board'&&state.full))render();else updateToolbar();
  }
  if(key&&pdf()?.pagesCount&&page()!==prevPage){
   prevPage=page();Object.assign(docInfo(),{page:prevPage,total:pdf().pagesCount});save();
  }
 });
 // Tab changes must remove overlays before the next paint. The timer
 // still tracks late reader initialization, scrolling and item selection.
 const tabWatch=Z.Notifier.registerObserver({notify(action){
  if(action==='select')queueMicrotask(refresh);
 }},['tab'],'duzhe-layout');
 const tick=setInterval(refresh,450);
 window.addEventListener('close',()=>{activeBoard?.finishCard();if(editor?.isConnected)editor.saveSync();flush()},true);
 window.addEventListener('unload',()=>{clearInterval(tick);Z.Notifier.unregisterObserver(tabWatch);if(saveTimer)flush()},{once:true});

 window.Duzhe={render,state,flush,addNote,board,insert,jump,save,mode:()=>mode,view:()=>activeBoard,saveSpace,restore,editor:()=>editor,compareTarget:()=>secondary,writeExport,makeTree,grab,selection,undo,dropCard,entries,isPDF,noteIndex};

 render(Object.hasOwn(modeLabels,state.mode)?state.mode:'');
}


