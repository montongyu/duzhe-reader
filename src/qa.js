// Loaded only in isolated test builds.
window.runDuzheChecks=async()=>{
 const checks=[];
 function check(value,name){if(!value)throw Error('Failed check: '+name);checks.push(name)}
 const orig=state.board;
 const temp=newBoard('QA');state.boards.push(temp);state.board=temp.id;
 try{
  const tab=T.selectedID,prior=state.libraryZoom,context=window.browsingContext;
  const press=(id,key,opts={})=>$(id).dispatchEvent(new KeyboardEvent('keydown',{key,ctrlKey:true,bubbles:true,cancelable:true,...opts}));
  const at=p=>Math.abs(context.fullZoom-p/100)<.001;
  try{
   render('');T.select('zotero-pane');await later(200);
   const items='zotero-items-tree',tree='zotero-collections-tree',search='zotero-tb-search-textbox';
   check(!press(tree,'0')&&at(100),'libraryReset');
   check(!press(items,'+',{shiftKey:true})&&!press(search,'=')&&at(120),'libraryZoomIn');
   check(!press(tree,'-')&&at(110),'libraryZoomOut');
   check(!press(items,'+',{code:'NumpadAdd'})&&at(120)&&!press(items,'-',{code:'NumpadSubtract'})&&at(110),'libraryNumpad');
   check(press(tree,'+',{ctrlKey:false})&&press(items,'=',{altKey:true})&&at(110),'libraryOtherKeys');
   const pop=document.createXULElement('menupopup');readingChoices(menuBuilder(pop));
   pop.querySelector('[label="界面缩放 · 110%"] [label="放大"]').dispatchEvent(new Event('command'));
   check(at(120)&&state.libraryZoom===120,'interfaceZoomMenu');
   const titleHeight=$('zotero-title-bar').getBoundingClientRect().height,ratio=window.devicePixelRatio;
   T.select(tab);await later(300);
   check(at(120)&&state.libraryZoom===120&&window.devicePixelRatio===ratio&&
    Math.abs($('zotero-title-bar').getBoundingClientRect().height-titleHeight)<1,'readerInterfaceZoom');
   check(reader()._iframe.browsingContext.fullZoom===context.fullZoom,'pdfToolbarScale');
   const reading=document.createXULElement('menupopup');readingChoices(menuBuilder(reading));
   reading.querySelector('[label="界面缩放 · 120%"] [label="缩小"]').dispatchEvent(new Event('command'));
   check(at(110)&&state.libraryZoom===110,'readerZoomMenu');
   check(!press('dz-layout-menu','+')&&at(120),'readerToolbarZoom');
   render('space');await later(150);
   check(!press('dz-box','-')&&at(110),'workspaceZoom');
   render('');
   T.select('zotero-pane');await later(260);
   check(at(110)&&$('dz-layout-menu').getBoundingClientRect().right<=window.innerWidth+1,'libraryScaleRestored');
  }finally{
   state.libraryZoom=prior;T.select(tab);applyInterfaceZoom();await later(360);
  }
  render('board');await later(120);
  const first=insert({text:'draft'});
  const el=activeBoard.node(first);
  el.querySelector('[aria-label="编辑"]').click();
  const input=el.querySelector('textarea');
  input.value='saved';input.dispatchEvent(new Event('input'));
  render('margin');check(first.text==='saved','finishCardOnSwitch');
  render('board');undo(temp);check(temp.nodes[0].text==='draft','undoDraft');
  const note=addNote();rememberNote(note);note.text='QA';archiveNote(note);recoverNote(note);
  check(state.notes.includes(note)&&note.versions[0].text==='','noteRecovery');
  state.notes=state.notes.filter(n=>n!==note);
  const preview=document.createElementNS(H,'div');formatted(preview,'**test** $x^2$');
  check(preview.querySelector('strong')&&preview.querySelector('math'),'offlineMath');
  render('board');const card=temp.nodes[0];Object.assign(card,{w:321,h:160,text:'**title**'});temp.map=true;activeBoard.draw();
  check(activeBoard.node(card).offsetWidth===321&&activeBoard.node(card).querySelector('strong')&&!activeBoard.stage.querySelector('.dz-map').hidden,'canvasSize');
  check(copyBoard(temp).nodes[0].id!==card.id,'duplicate');
  const child=insert({text:'child'});check(changeParent(temp,child,card)&&!changeParent(temp,card,child),'parentCycle');
  arrange(temp,'down');check(child.y>card.y&&outline(temp).includes('  - child'),'mindOutline');
  temp.simple=true;temp.edges[0].style='elbow';activeBoard.draw();
  check(activeBoard.node(child).classList.contains('simple')&&activeBoard.stage.querySelector('path').getAttribute('d').includes(' V'),'mindWire');
  state.companion='study';state.docks={compare:'left'};render('compare');
  try{
   for(let i=0;i<80&&(!secondary||!activeBoard);i++)await later(60);
   await later(350);
   check(secondary&&activeBoard&&box.getBoundingClientRect().left<deck.getBoundingClientRect().left,'companionLeft');
   changeInterfaceZoom(10);await later(200);
   check([reader(),secondary].every(r=>r._iframe.browsingContext.fullZoom===context.fullZoom),'bothReaderToolbars');
   const snapshot=saveSpace('temp');check(snapshot.companion==='study'&&snapshot.docks.compare==='left','dockSave');state.spaces.shift();
  }finally{state.libraryZoom=prior;applyInterfaceZoom();state.companion='';state.docks={};render('board')}
  const prev=state.links;state.links=[];
  try{
   linkPair('p'+current().key,'c'+card.id);linkPair('p'+current().key,'c'+card.id);
   await showGraph('c'+card.id);
   check(state.links.length===1&&box.querySelector('.dz-graph')&&box.textContent.includes('← 文献'),'backlink');
   const plot=box.querySelector('.dz-graph'),rel=plot.querySelectorAll('.dz-rel');
   check(rel.length>1&&plot.querySelector('path'),'graphEdges');
   rel[1].click();check(rel[1].getAttribute('aria-pressed')==='true','graphSelect');
   box.querySelector('.dz-disclose').click();check(!box.querySelector('[aria-label="取消关联"]'),'graphFold');
   box.querySelector('.dz-disclose').click();
   const u=box.querySelector('[aria-label="取消关联"]');u.click();check(!state.links.length,'unlink');
  }finally{state.links=prev;render('board')}
  const path=PathUtils.join(PathUtils.parent(rootPath),'qa-workspace.json');
  const payload={version:1,boards:[temp],notes:[{image:'data:image/png;base64,'+'A'.repeat(4096)}]};
  await storeWorkspace(payload,path);
  check((await IOUtils.readUTF8(path)).includes('dz-image:')&&(await readWorkspace(path)).notes[0].image===payload.notes[0].image,'imageFile');
  const snap=await snapshotData(PathUtils.join(PathUtils.parent(rootPath),'SampleImport','zotero.sqlite'));
  const s=selectedSnapshot(snap,'1'),result=await copySnapshot(s);
  try{
   if(result.failed.length)throw Error(result.failed.join(' | '));
   check(result.created.size===4&&result.created.get('1').hasTag('paper-test')&&result.created.get('4').annotationComment==='note','snapshotCopy');
  }finally{
   await result.root.eraseTx({deleteItems:true});
  }
  const oldGrids=state.grids,grid=newGrid();
  try{
   state.grids=[grid];
   const r=await addPaper(grid,current());
   const cell=r.cells[grid.columns[0].id]={value:'=1+1'};
   await cellDrop(cell,{getData(t){return t==='zotero/annotation'?JSON.stringify([{attachmentItemID:current().id,text:'abc',position:{pageIndex:1}}]):''}});
   openGrid();const csv=gridCSV(grid);
   const cells=box.querySelectorAll('tbody .dz-cell');
   check(cells.length===6&&!box.querySelector('tbody textarea')&&cells[0].textContent===cell.value&&csv.includes("'=1+1")&&csv.includes('第 2 页')&&cell.refs.length===1,'gridCSV');
   cells[0].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
   const edit=box.querySelector('tbody textarea');edit.value='中文编辑';edit.dispatchEvent(new Event('input'));
   check(cell.value==='中文编辑','gridInput');
   // Gecko tracks activeElement in inactive windows but skips native blur events.
   if(document.hasFocus()&&document.activeElement===edit)edit.blur();
   else edit.dispatchEvent(new FocusEvent('blur'));
   check(cell.value==='中文编辑'&&cells[0].textContent===cell.value&&!cells[0].hidden,'gridEdit');
   grid.columns[0].hidden=true;openGrid();
   check(box.querySelectorAll('.dz-cell').length===5&&gridCSV(grid).includes('中文编辑'),'gridHiddenExport');
  }finally{state.grids=oldGrids;render('board')}
  await storeWorkspace(payload,path);
  await IOUtils.writeUTF8(path,'{corrupt');
  check((await recoverWorkspace(path)).version===1,'fallback');
  await storeWorkspace(payload,path);
  const placeholder='dz-image:'+uid()+'.data';
  await IOUtils.writeUTF8(path,JSON.stringify({version:1,boards:[temp],notes:[{text:'retained',image:placeholder}]}));
  const safe=await readWorkspace(path);
  check(safe.notes[0].text==='retained'&&safe.notes[0].missingImage===placeholder&&!safe.notes[0].image,'missingAsset');
  await storeWorkspace(payload,path);
  const oldTone=state.tone;
  state.tone='warm';paintPaper();check(pdf().pdfViewer.viewer.style.filter.includes('sepia'),'warm');
  state.tone=oldTone;paintPaper();trackPage();check(cursor>=0,'recentPages');
  const priorHD=state.hdPDF,viewer=pdf().pdfViewer;
  try{
   delete state.hdPDF;paintPaper();
   const display=document.createXULElement('menupopup');
   readingChoices(menuBuilder(display));
   const hd=display.querySelector('[label="高清 PDF 渲染"]');
   check(hd&&!hd.hasAttribute('checked')&&viewer.viewer.ownerDocument.documentElement.dataset.dzHd!=='on','pdfDefault');
   hd.dispatchEvent(new Event('command'));
   check(state.hdPDF===true,'pdfEnable');
   hd.dispatchEvent(new Event('command'));
   check(viewer.viewer.ownerDocument.documentElement.dataset.dzHd==='off','pdfNative');
   state.hdPDF=true;paintPaper();
   check(viewer.viewer.ownerDocument.documentElement.dataset.dzHd==='on','pdfHD');
  }finally{state.hdPDF=priorHD;paintPaper()}
  const priorMode=mode;immersive(true);check(mode===priorMode&&focusMode&&$('titlebar').getBoundingClientRect().height===0,'focus');immersive(false);
  const c=document.createElementNS(H,'canvas');c.width=c.height=8;
  check(screenshotTransfer(c.toDataURL('image/png')),'nativeImage');
  const occupied=[{top:80,bottom:160,left:200,right:400}];
  check(avoidOverlap(200,80,200,80,occupied,{left:6,top:76,right:654,bottom:594})[1]>=160,'avoid');
  const oldScale=viewer.currentScaleValue,container=viewer.container,scroll=container.scrollTop;
  const oldPins=state.pinStickies,oldMute=state.muteStickies;
  const sticky={id:uid(),src:{key:current().key,page:0,fy:.4},text:'QA',top:.4,left:.35};
  state.notes.push(sticky);
  try{
   state.pinStickies=state.muteStickies=false;
   viewer.currentScale=.45;container.scrollTop=0;
   render('sticky');await later(530);
   const x=$(sticky.id),area=stickyBounds();
   const move=async(toX,toY)=>{
    const handle=x.querySelector('.dz-handle').getBoundingClientRect();
    const send=(type,x,y)=>window.windowUtils.sendMouseEvent(type,x,y,0,1,0);
    const sx=handle.left+6,sy=handle.top+10;
    send('mousemove',sx,sy);await later(90);
    send('mousedown',sx,sy);await later(30);
    send('mousemove',toX,toY);await later(50);
    send('mouseup',toX,toY);await later(170);
   };
   await move(area.left+2,area.top+165);
   check(x.offsetLeft===area.left&&sticky.gutter?.side==='left','stickyLeftMargin');
   await move(area.right-2,area.top+130);
   check(x.offsetLeft+x.offsetWidth===area.right&&sticky.gutter?.side==='right','stickyRightMargin');
   sticky.locked=true;
   await move(area.left+2,area.top+165);
   check(x.offsetLeft+x.offsetWidth===area.right,'stickyLocked');
   viewer.currentScale=1.6;container.scrollTop=0;await later(350);
   check(x.offsetLeft+x.offsetWidth===area.right,'stickyScale');
   sticky.locked=false;
   await move(area.right-2,area.bottom-2);
   check(!x.hidden&&x.offsetTop+x.offsetHeight<=area.bottom+1,'stickyBottom');
   render('sticky');await later(360);
   const reopened=$(sticky.id);
   check(!reopened.hidden&&reopened.offsetLeft+reopened.offsetWidth===area.right,'stickyReopen');
  }finally{
   render('');state.notes=state.notes.filter(n=>n!==sticky);
   state.pinStickies=oldPins;state.muteStickies=oldMute;
   viewer.currentScaleValue=oldScale;container.scrollTop=scroll;await later(320);
  }
  formatted(preview,'|a|b|\n|---|---|\n|1|2|');check(preview.querySelectorAll('td').length===2,'table');
  const dup=copyToPage({src:source(),text:'copy'},2);check(dup.src.page===1,'pageCopy');state.notes.pop();
  const originalLive=state.liveMarkdown;state.liveMarkdown=false;
  const title='QA '+uid();
  const body='# '+title+'\n\n**中文** $x^2$\n> 原文\n- 实验\n\n| 标题 | 值 |\n| --- | --- |\n| 数据 | 15 |\n\n记录';
  const md=createMarkdown(current(),body);
  const noteCfg=docInfo(),savedCfg={...noteCfg};
  const richNote=new Z.Item('note');richNote.libraryID=current().libraryID;
  richNote.setNote('<h2>读者</h2><p>同一份<strong>笔记</strong></p>');await richNote.saveTx();
  const oldText=richNote.getNote(),count=state.notes.length;
  try{
   delete noteCfg.markdown;noteCfg.note=richNote.key;noteCfg.lastMarkdown=md.id;noteCfg.noteZoom=100;
   render('editor');
   for(let i=0;i<100&&!box.querySelector('.dz-markdown');i++)await later(60);
   const active=state.notes.find(n=>n.id===noteCfg.markdown);
   const pane=box.querySelector('.dz-markdown'),v=pane?.mdView;
   const btn=box.querySelector('.dz-md-toggle'),tools=box.querySelector('.dz-md-tools');
   check(active?.richKey===richNote.key&&active.text==='## 读者\n\n同一份**笔记**'&&v?.state.doc.toString()===active.text,'legacyImport');
   check(pane.dataset.style==='inline'&&btn?.offsetWidth&&btn.getAttribute('aria-pressed')==='false'&&!$('dz-md-toggle'),'oneMDButton');
   const height=tools.offsetHeight,initial=active.text;
   v.dispatch({changes:{from:initial.length,insert:'甲'},selection:{anchor:initial.length+1}});
   btn.click();await later(200);
   check(pane.dataset.style==='source'&&tools.offsetHeight===height&&btn.isConnected&&active.text===initial+'甲','noteInlineEdit');
   v.dispatch({changes:{from:v.state.doc.length,insert:'乙'},annotations:dzCM.isolateHistory.of('full')});
   btn.click();await later(200);
   check(pane.dataset.style==='inline'&&pane.mdView===v&&pane.textContent.includes('甲乙')&&active.text===initial+'甲乙','noteSourceEdit');
   dzCM.undo(v);check(active.text===initial+'甲','noteUndoAcrossModes');
   dzCM.redo(v);check(active.text===initial+'甲乙','noteRedoAcrossModes');
   check(state.notes.length===count+1&&noteCfg.markdown===active.id&&md.text===body&&richNote.getNote()===oldText,'noteIdentity');
   await flush();render('');render('editor');
   check(box.querySelector('.dz-markdown').mdView.state.doc.toString()===initial+'甲乙'&&state.notes.length===count+1,'noteReopen');
   const menu=document.createXULElement('menupopup');editorMenu(menuBuilder(menu));
   menu.querySelector('[label="切换笔记"] [label="'+title+'"]').dispatchEvent(new Event('command'));
   check(noteCfg.markdown===md.id&&md.text===body,'noteExplicitSwitch');
  }finally{
   render('');state.notes=state.notes.filter(n=>n.richKey!==richNote.key);
   state.docs[current().key]=savedCfg;await richNote.eraseTx();
  }
  render('editor');await later(200);
  const mdInput=box.querySelector('.dz-markdown'),cm=mdInput.mdView;
  const mdTools=box.querySelector('.dz-md-tools'),tool=label=>mdTools.querySelector('[title="'+label+'"]');
  const hasToolbar=()=>mdTools.offsetHeight&&mdTools.querySelectorAll('svg').length===8&&mdTools.scrollWidth<=mdTools.clientWidth+1;
  check(hasToolbar(),'mdToolbar');
  const findMD=s=>mdInput.querySelector(s);
  const ctrl=key=>cm.contentDOM.dispatchEvent(new KeyboardEvent('keydown',{key,ctrlKey:true,bubbles:true,cancelable:true}));
  const dZoom=docInfo(),priorZoom=dZoom.noteZoom,pdfScale=pdf().pdfViewer.currentScale,uiScale=context.fullZoom;
  const fontSize=()=>parseFloat(getComputedStyle(cm.contentDOM).fontSize);
  try{
   ctrl('0');const base=fontSize();
   check(base>=16,'mdLegibility');
   check(!ctrl('+')&&!ctrl('=')&&Math.abs(fontSize()-base*1.2)<.1,'mdZoomIn');
   check(context.fullZoom===uiScale,'noteZoomIndependent');
   check(!ctrl('-')&&Math.abs(fontSize()-base*1.1)<.1,'mdZoomOut');
   check(!ctrl('0')&&fontSize()===base&&pdf().pdfViewer.currentScale===pdfScale&&md.text===body,'mdZoomReset');
  }finally{dZoom.noteZoom=priorZoom}
  check(cm.state.doc.toString()===md.text&&findMD('.dz-line-h1')&&findMD('.dz-token-bold')&&findMD('math'),'mdOpen');
  check(findMD('.dz-line-quote')&&findMD('.dz-line-bullet')&&findMD('.dz-table-render td'),'mdInline');
  findMD('.dz-table-render td').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true}));
  cm.dispatch({selection:{anchor:0},userEvent:'select'});
  await later(100);
  check(findMD('.dz-line-raw')&&cm.state.selection.main.from===body.indexOf(' 数据'),'mdCell');
  const offset=body.indexOf('实验');
  cm.dispatch({selection:{anchor:offset,head:offset+2}});
  tool('高亮文本').click();check(md.text.includes('==实验=='),'mdToolbarHighlight');
  tool('清除格式').click();check(md.text===body,'mdToolbarClear');
  for(const [label,hex] of [['蓝色','#2875d0'],['红色','#d64040'],['默认','']]){
   tool('文字颜色').click();await later(100);
   const popup=$('dz-popup');
   popup.querySelector('[label="'+label+'"]').dispatchEvent(new Event('command',{bubbles:true}));
   popup.hidePopup();await later(180);
   const colored=hex?body.replace('实验','<span style="color:'+hex+'">实验</span>'):body;
   check(md.text===colored&&cm.state.selection.main.from===offset,'mdColor-'+label);
  }
  tool('查找笔记').click();
  const search=mdTools.querySelector('input');
  search.value='记录';tool('下一个').click();
  check(cm.state.selection.main.from===body.indexOf('记录'),'mdFind');
  tool('关闭查找').click();check(hasToolbar()&&tool('高亮文本').offsetWidth,'mdFindClose');
  cm.dispatch({selection:{anchor:offset,head:offset+2}});
  ctrl('b');check(md.text.includes('**实验**')&&findMD('.dz-token-syntax'),'mdFormat');
  ctrl('z');check(md.text===body&&cm.state.selection.main.from===offset,'mdUndo');
  ctrl('y');check(md.text.includes('**实验**'),'mdRedo');ctrl('z');
  async function setMode(label){
   const menu=document.createXULElement('menupopup');editorMenu(menuBuilder(menu));
   menu.querySelector('[label="'+label+'"]').dispatchEvent(new Event('command'));await later(200);
   check(hasToolbar()&&cm.state.selection.main.from===offset&&cm.state.selection.main.to===offset+2&&md.text===body,'mdMode-'+label);
  }
  await setMode('纯源码');check(!findMD('.dz-line-h1'),'mdPlain');
  await setMode('分屏实时预览');check(!box.querySelector('.dz-mdview').hidden,'mdSplit');
  await setMode('原位实时预览');check(!!findMD('.dz-table-render'),'mdInlineAgain');
  const switcher=mdTools.querySelector('.dz-md-toggle');
  check(switcher.offsetWidth>0&&switcher.getAttribute('aria-pressed')==='false','mdSwitchVisible');
  switcher.click();
  check(!findMD('.dz-line-h1')&&switcher.getAttribute('aria-pressed')==='true'&&cm.state.selection.main.from===offset,'mdSwitchSource');
  cm.dispatch({selection:{anchor:0},userEvent:'select'});
  check(cm.state.selection.main.from===offset&&cm.state.selection.main.to===offset+2,'mdIgnoreFocusReset');
  await later(100);
  cm.contentDOM.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  cm.dispatch({selection:{anchor:0},userEvent:'select.pointer'});
  check(cm.state.selection.main.head===0,'mdAllowPointer');
  cm.dispatch({selection:{anchor:offset,head:offset+2}});
  switcher.click();await later(200);
  check(findMD('.dz-line-h1')&&switcher.getAttribute('aria-pressed')==='false'&&cm.state.selection.main.to===offset+2&&md.text===body,'mdSwitchInline');
  cm.dispatch({selection:{anchor:body.length}});
  cm.contentDOM.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
  cm.dispatch({changes:{from:body.length,insert:'输入'},selection:{anchor:body.length+2},userEvent:'input.type.compose'});
  cm.contentDOM.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'输入'}));await later(130);
  check(md.text===body+'输入'&&cm.state.selection.main.head===body.length+2,'mdComposition');
  cm.dispatch({changes:{from:0,to:cm.state.doc.length,insert:'changed'},selection:{anchor:7}});
  check(md.versions[0].text===body&&cardBody({note:md.id})==='changed','mdLink');
  mdInput.insertCitation({text:'original quote',src:source()});
  check(md.refs.length===1&&md.text.includes('original quote')&&findMD('.dz-token-cite'),'mdCitation');
  ctrl('e');
  const view=box.querySelector('.dz-mdview');
  check(hasToolbar()&&mdInput.hidden&&view.querySelector('.dz-cite')&&view.querySelector('blockquote'),'mdPreview');
  formatted(preview,'<span style="color:#2875d0">文本</span> [来源](https://example.org) <iframe></iframe>');
  check(preview.querySelector('span')?.style.color&&preview.querySelector('.dz-token-link')?.dataset.url==='https://example.org'&&!preview.querySelector('iframe'),'mdSafeFormatting');
  view.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  check(!mdInput.hidden&&cm.state.doc.toString()===md.text,'mdSource');
  const priorText=md.text;
  const sample='## 结果\n- [ ] 实验\n$$\nF_1=x^2\n$$\n==重点== ~~删除~~ *强调*\n3. 记录';
  cm.dispatch({changes:{from:0,to:cm.state.doc.length,insert:sample},selection:{anchor:sample.length}});
  check(findMD('.dz-equation math')&&findMD('.dz-token-highlight')&&findMD('.dz-token-strike')&&findMD('.dz-token-italic'),'mdRich');
  findMD('.dz-task-render input').click();
  check(md.text.includes('- [x] 实验')&&findMD('.dz-token-done'),'mdTask');
  dzCM.undo(cm);check(md.text===sample,'mdTaskUndo');
  const enter=()=>cm.contentDOM.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  cm.focus();enter();check(md.text===sample+'\n4. ','mdNumbering');
  enter();check(md.text===sample+'\n','mdListExit');
  ctrl('e');check(view.querySelector('mark')&&view.querySelector('del')&&view.querySelector('ol')&&view.querySelector('.dz-equation math'),'mdPreviewRich');
  view.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  cm.dispatch({changes:{from:0,to:cm.state.doc.length,insert:priorText}});
  state.liveMarkdown=originalLive;
  render('space');
  check(!box.querySelector('.dz-md-toggle'),'mdSwitchCleanup');
  const ws=box.querySelector('.dz-workspace'),get=s=>ws.querySelector(s);
  for(let i=0;i<60&&get('[aria-busy]');i++)await later(50);
  check(!!get('[data-note="'+md.id+'"]')&&get('.dz-ws-find').hidden,'workspaceIndex');
  const host=ws.parentElement;
  for(const w of [255,578]){
   host.style.cssText='width:'+w+'px;flex:none;height:400px';
   const tree=get('.dz-ws-tree').getBoundingClientRect(),list=get('.dz-ws-list').getBoundingClientRect();
   check((w<370?tree.bottom<=list.top:tree.right<=list.left)&&list.height>60&&list.width>150&&
    Array.from(ws.querySelectorAll('.dz-ws-tools')).every(t=>t.scrollWidth<=t.clientWidth),'workspaceWidth'+w);
  }
  host.removeAttribute('style');
  const toggle=get('.dz-ws-toggle');
  toggle.click();check(get('.dz-ws-kinds').hidden&&get('[data-filter="all"]').offsetHeight,'workspaceFilterCollapse');
  toggle.click();
  get('[data-filter="current"]').click();check(!!get('[data-note="'+md.id+'"]'),'currentNotes');
  get('[data-note="'+md.id+'"]').dispatchEvent(new MouseEvent('click',{ctrlKey:true}));
  check(!!get('[data-note][aria-pressed="true"]')&&!!get('[aria-label*="所选笔记"]'),'noteSelect');
  get('[data-filter="annotation"]').click();
  check(!get('[data-note="'+md.id+'"]')&&!!get('[data-note^="a-"]'),'workspaceAnnotations');
  get('[data-filter="markdown"]').click();
  get('[aria-label="搜索笔记"]').click();
  const find=get('input');
  find.value='no-such-phrase-46715';find.dispatchEvent(new Event('input'));
  check(!get('[data-note]')&&!!get('.dz-blank'),'workspaceEmpty');
  find.value='original quote';find.dispatchEvent(new Event('input'));
  check(!!get('[data-note="'+md.id+'"]'),'workspaceSearch');
  get('[aria-label="关闭搜索"]').click();
  get('.dz-ws-header').click();check(get('.dz-ws-header').dataset.sort==='1','workspaceSort');
  get('[aria-expanded]').click();check(!!get('[aria-expanded="false"]'),'workspaceCollapse');
  get('[aria-expanded]').click();
  get('[data-note="'+md.id+'"]').click();
  for(let i=0;i<60&&!box.querySelector('.dz-markdown');i++)await later(50);
  check(box.querySelector('.dz-markdown')?.mdView.state.doc.toString()===md.text,'workspaceJump');
  state.notes.pop();delete docInfo().markdown;render('');
  const previous=paperLayout();
  dropPanel('editor',10,220);dropPanel('board',10,220);
  check(mode==='study'&&isLeft(),'dropLayout');
  const cfg=paperLayout();render('');applyPaperLayout(cfg);check(mode==='study'&&isLeft(),'paperMemory');
  state.docks=previous.docks;state.across=previous.across;state.flip=previous.flip;render('');
  const clip=collectCards(temp,new Set(temp.nodes.map(n=>n.id)));
  const copies=pasteCards(temp,clip,{x:580,y:100});
  check(copies.length===2&&temp.edges.some(e=>e.from===copies[0].id&&e.to===copies[1].id),'pasteGraph');
  alignCards(copies,'x');check(copies[0].x===copies[1].x,'batchAlign');
  render('board');temp.direction='fish';arrange(temp,'fish');activeBoard.draw();
  check(activeBoard.stage.querySelector('path')?.getAttribute('d').includes(' H'),'fishbone');
  const book=newGrid(),r=await addPaper(book,current());
  r.cells[book.columns[0].id]={value:'=1+1',refs:[{...source(),page:1}]};
  r.cells[book.columns[1].id]={value:'12.5'};
  const bytes=gridWorkbook(book);await IOUtils.write(PathUtils.join(PathUtils.parent(rootPath),'qa.xlsx'),bytes);
  check(compareValues('2','12')<0&&bytes[0]===80&&bytes[1]===75,'excel');
  const health=await verifyLibrary();
  check(health.result==='ok'&&health.count>=2&&!health.missing.length&&!health.broken.length,'libraryHealth');
  const tempPath=path+'-partial';await storeWorkspace(payload,tempPath+'.tmp');
  check((await recoverWorkspace(tempPath)).version===1,'partialRecovery');
  // TESTS
 }finally{
  render('');state.board=orig;state.boards=state.boards.filter(b=>b!==temp);
  historyMap.delete(temp.id);await flush();
 }
 return checks;
};

window.testPanel=async m=>{
 if(m==='graph')return showGraph('p'+current().key);
 const g=newGrid();
 state.grids=[g];state.grid=g.id;
 const row=await addPaper(g,current());
 row.cells[g.columns[0].id]={value:'如何保留边界细节？',refs:[source()]};
 row.cells[g.columns[1].id]={value:'多尺度特征融合'};
 render('space');state.width.space=58;resize();openGrid();
};
