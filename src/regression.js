window.dzErrors=[];
window.addEventListener('load',async()=>{
 const root=PathUtils.join(Services.env.get("LOCALAPPDATA"),"DuzheReaderTest08");
 const put=o=>IOUtils.writeUTF8(root+'\\suite.json',JSON.stringify({...o,errors:dzErrors},null,2));
 let res={},D;
 const delay=ms=>new Promise(ok=>setTimeout(ok,ms));
 try{
 await Zotero.uiReadyPromise;await delay(1200);
 if(Zotero.DataDirectory.dir.toLowerCase()!==(root+'\\library').toLowerCase())throw Error('not test library');
 D=window.Duzhe;if(!D)throw Error('boot error');
 res.offline=Services.io.offline;
 const q=s=>document.querySelector(s);
 const layoutButton=q('#dz-layout-menu');
 function layoutVisible(){
  const r=layoutButton.getBoundingClientRect(),tabs=q('#zotero-tb-tabs-menu').getBoundingClientRect();
  return r.width>0&&r.height>0&&r.right<=tabs.left+1&&r.bottom<=tabs.bottom+4
   &&layoutButton.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
 }
 res.layoutLibrary=layoutVisible();
 const modes=['margin','editor','study','compare','space','board','shelf','sticky'];
 const startup=Zotero_Tabs.selectedID==='zotero-pane';
 if(startup){
  if(D.mode())D.render('');
  q('#dz-bar button[data-id="sticky"]').click();await delay(550);
  res.initial={tabs:Zotero_Tabs._tabs.length,type:Zotero_Tabs.selectedType,mode:D.mode(),empty:!!q('#dz-box .dz-blank'),size:sizes()};
  D.render('');res.startModes=await libraryMatrix();await put(res);
 }
 const keyfile=root+'\\item.txt';
 if(!await IOUtils.exists(keyfile)){
  const original=await Zotero.Attachments.importFromFile({libraryID:Zotero.Libraries.userLibraryID,file:root+'\\paper.pdf',title:'Multi-scale features',moveFile:false});
  await IOUtils.writeUTF8(keyfile,String(original.id));
 }
 const id=Number(await IOUtils.readUTF8(keyfile));
 let a=await Zotero.Items.getAsync(id);
 await Zotero.Reader.open(a.id);await delay(1800);
 const secondFile=root+'\\second.txt';
 let second=await IOUtils.exists(secondFile)?await Zotero.Items.getAsync(Number(await IOUtils.readUTF8(secondFile))):null;
 if(!second){
  second=await Zotero.Attachments.importFromFile({libraryID:Zotero.Libraries.userLibraryID,file:root+'\\dual.pdf',title:'Boundary preservation',moveFile:false});
  await IOUtils.writeUTF8(secondFile,String(second.id));
 }
 res.keys=[a.key,second.key];res.reopened=D.state.notes.length;
 D.state.docs[a.key]??={};delete D.state.docs[a.key].compareKey;
 D.render('shelf');await delay(450);
 res.cleanShelf=!q('#dz-box').textContent.includes('PDF 附件')&&!!q('#dz-box input');
 D.render('compare');await delay(450);
 const target=q('#dz-box [data-key="'+second.key+'"]');if(!target)throw Error('missing second PDF');
 target.click();await delay(1600);
 res.manualPair=D.state.docs[a.key].compareKey===second.key;
 D.render('');
 const pdf=r=>r?._iframeWindow?.wrappedJSObject.document.querySelector('iframe').contentWindow.PDFViewerApplication;
 const r=Zotero.Reader.getByTabID(Zotero_Tabs.selectedID);
 function bounds(sel){return rect(q(sel))}
 function sizes(){
  let obj={};
  for(const id of ['tabs-deck','zotero-collections-pane','zotero-items-pane','zotero-item-pane','zotero-items-splitter','dz-split','dz-box'])obj[id]=bounds('#'+id);
  const box=q('#dz-box').getBoundingClientRect();
  obj.overrun=Math.max(0,...['zotero-collections-pane','zotero-items-pane','zotero-item-pane','zotero-items-splitter'].map(id=>q('#'+id).getBoundingClientRect().right-box.left));
  obj.hits=[.1,.5,.9].map(x=>box.width&&q('#dz-box').contains(document.elementFromPoint(box.left+x*box.width,box.top+96)));
  obj.picker=!!q('#dz-box .dz-list .dz-pdf');
  return obj;
 };
 async function libraryMatrix(){
  D.render('');Zotero_Tabs.select('zotero-pane');await delay(720);
  const out={normal:bounds('#zotero-item-pane')};
  for(const m of modes){
   q('#dz-bar button[data-id="'+m+'"]').click();await delay(310);
   out[m]=sizes();
  }
  D.render('');await delay(250);
  out.reset=bounds('#zotero-item-pane');
  out.pass=modes.every(m=>out[m].overrun===0&&out[m].hits.every(Boolean)&&out[m]['dz-box'][2]>0)
   &&JSON.stringify(out.normal)===JSON.stringify(out.reset);
  if(!out.pass)throw Error('Library pane geometry mismatch: '+JSON.stringify(out).slice(0,250));
  return out;
 }
 res.library=await libraryMatrix();await put(res);
 D.render('sticky');await delay(550);
 q('#dz-box .dz-list button.dz-pdf')?.click();await delay(950);
 res.openFromPicker=[D.mode(),Zotero_Tabs.selectedType,bounds('#dz-box'),!!q('.dz-layer')];
 D.render('');Zotero_Tabs.select(r.tabID);await delay(850);
 if(!D.state.notes.some(n=>n.src.key===a.key)){
  let n=D.addNote();n.text="细节保留与感受野之间如何平衡？";n.src.page=0;n.src.fy=.43;
 }
 const b=D.board();
 if(!b.nodes.length){
  D.insert({text:'多尺度特征融合',src:{key:a.key,page:0}},{x:0,y:0});
  D.insert({text:'对比不同采样率',src:{key:second.key,page:0}},{x:285,y:60});
  b.edges.push({id:'edge',from:b.nodes[0].id,to:b.nodes[1].id});D.makeTree(b);
 }
 await D.flush();
 D.state.vertical=false;
 await D.jump({key:a.key,page:0});await delay(700);
 if(!a.getAnnotations().length)await Zotero.Annotations.saveFromJSON(a,{
  key:Zotero.DataObjectUtilities.generateKey(),type:'highlight',color:'#ffd400',pageLabel:'1',
  text:'Boundary detail',comment:'比较不同尺度下的边界细节。',sortIndex:'00000|000010|00060',
  position:{pageIndex:0,rects:[[48,649,131,665]]}
 });
 res.extra=await window.runDuzheChecks();await put(res);
 res.annotations=D.entries().length;
 res.index=(await D.noteIndex()).length;
 function rect(x){if(!x)return null;const {x:l,y,w,width,height}=x.getBoundingClientRect();return [l,y,width,height].map(Math.round)}
 async function run(m){
  D.render(m);await delay(m==="compare"?2600:520);
  if(m==='editor'&&!D.editor()){q('#dz-create-note')?.click();await delay(1700)}
  if(D.view())D.view().fit();
  if(m==='board'){
   res.cleanBoard=!q('.dz-legend,.dz-head,#dz-box .dz-tools')&&rect(q('.dz-stage'))[1]===rect(q('#tabs-deck'))[1];
   q('.dz-stage').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,screenX:700,screenY:400}));
   await delay(800);res.boardMenu=[q('#dz-popup')?.state,q('#dz-popup')?.querySelectorAll('menuitem').length];q('#dz-popup')?.hidePopup();
  }
  if(m==='margin')res.anchors=Array.from(document.querySelectorAll('.dz-side')).map(v=>[v.id,v.hidden,v.style.top]);
  if(m==='compare')res.noCompareHeader=!q('#dz-box .dz-head,#dz-box .dz-tools')&&!q('#dz-compare-menu');
  let r2=D.compareTarget(),active=Zotero.Reader.getByTabID(Zotero_Tabs.selectedID);
  if(m==='compare'&&active&&r2)res.reentry=[active,r2].map(reader=>{
   const v=pdf(reader)?.pdfViewer;
   return [v?.container.scrollTop,v?.getPageView(0)?.div.getBoundingClientRect().top];
  });
  res[m]={deck:rect(q('#tabs-deck')),box:rect(q('#dz-box')),page:pdf(active)?.pagesCount,note:rect(q('.dz-side,.dz-float textarea')),board:rect(q('.dz-stage')),editor:rect(q('#dz-box note-editor iframe')),second:rect(r2?._iframe),pages2:pdf(r2)?.pagesCount};
  await put(res);
 }
 for(let m of ['margin','sticky','editor','study','board','shelf','space','compare'])await run(m);
 await delay(900);
 const r2=D.compareTarget();
 const frameRect=v=>rect(v._iframeWindow.wrappedJSObject.document.querySelector('iframe'));
 const origins=v=>{const box=rect(v._iframe),fr=frameRect(v);return [box[1],box[1]+fr[1],box[2],box[3]]};
 res.origins=[origins(r),origins(r2)];
 q('#dz-bar .dz-more[data-id="compare"]').click();await delay(850);
 const menu=q('#dz-popup');res.menu=[menu?.state,menu?.querySelectorAll('menuitem').length];
 menu?.querySelector('[label="适合宽度并对齐当前页"]')?.doCommand();menu?.hidePopup();
 await delay(480);
 res.fitPair=[pdf(r).pdfViewer.currentScaleValue,pdf(r2).pdfViewer.currentScaleValue];
 await delay(320);
 const showSettings=async()=>{
  for(let attempt=0;attempt<3;attempt++){
  q('#dz-bar button[data-id="shelf"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,screenX:850,screenY:120}));
  await delay(450);if(q('#dz-popup [data-switch]'))return;
  }
 };
 const visible=()=>Array.from(document.querySelectorAll('#dz-bar button:not(.dz-more):not([hidden])'),v=>v.dataset.id);
 res.visibleStart=visible();res.viewMenu=!!q('#menu_viewPopup #dz-view');
 await showSettings();
 res.hiddenOnRestart=D.state.toolbars.reading.hidden?.includes('board')&&!visible().includes('board');
 const command=async sel=>{
  if(!q(sel))throw Error('Missing menu item '+sel);
  q(sel).doCommand();await delay(350);q('#dz-popup')?.hidePopup();await delay(260);
 };
 const boardSwitch='#dz-popup [data-switch="board"]';
 if(!visible().includes('board')){await command(boardSwitch);await showSettings()}
 await command(boardSwitch);
 res.hideBoard=!visible().includes('board')&&D.mode()==='compare';
 await D.flush();
 const saved=JSON.parse(await IOUtils.readUTF8(root+'\\Library\\workspace.json'));
 res.persist=saved.toolbars.reading.hidden.includes('board');
 await showSettings();await command(boardSwitch);res.redisplay=visible().includes('board');
 await showSettings();await command('#dz-popup [label="全部隐藏"]');
 res.hiddenAll=visible().length===0&&q('#dz-bar').hidden;
 res.layoutPinned=layoutVisible();
 layoutButton.click();await delay(550);
 res.layoutClick=q('#dz-popup')?.state==='open'&&layoutButton.getAttribute('aria-expanded')==='true'
  &&!!q('#dz-popup [label="自定义右侧按钮"]')&&!!q('#dz-popup [label="单栏阅读"]');
 await command('#dz-popup [label="全部显示"]');
 res.layoutRestore=visible().length===8&&layoutButton.getAttribute('aria-expanded')==='false';
 layoutButton.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,screenX:850,screenY:120}));
 await delay(450);
 await command('#dz-popup [label="全部隐藏"]');
 window.dispatchEvent(new KeyboardEvent('keydown',{key:'m',altKey:true,cancelable:true}));
 await delay(650);res.altMenu=q('#dz-popup')?.state;
 await command('#dz-popup [label="全部显示"]');
 res.showAll=visible().length===8&&!q('#dz-bar').hidden;
 await put(res);
 if(!res.hiddenAll||!res.layoutLibrary||!res.layoutPinned||!res.layoutClick||!res.layoutRestore||res.altMenu!=='open')throw Error('Layout dropdown regression');
 res.secondPages=pdf(r2).pagesCount;
 res.tabs=Zotero_Tabs._tabs.filter(t=>t.type.startsWith('reader')).map(t=>t.title);
 const viewer=pdf(r).pdfViewer,other=pdf(r2).pdfViewer;
 const progress=v=>v.container.scrollTop/Math.max(1,v.container.scrollHeight-v.container.clientHeight);
 D.state.link=true;await delay(350);
 viewer.container.scrollTop=.35*(viewer.container.scrollHeight-viewer.container.clientHeight);
 await delay(530);res.scrollSync=Math.abs(progress(viewer)-progress(other))<.015&&progress(other)>.1;
 D.state.docs[a.key].anchors={[second.key]:[[.45,.65]]};
 viewer.container.scrollTop=.45*(viewer.container.scrollHeight-viewer.container.clientHeight);
 await delay(530);res.manualSync=Math.abs(progress(other)-.65)<.015;
 delete D.state.docs[a.key].anchors;
 D.state.link=false;D.state.linkZoom=true;await delay(350);
 const originalZoom=viewer.currentScaleValue,otherZoom=other.currentScaleValue;
 viewer.currentScale=1.32;await delay(650);
 res.zoomSync=Math.abs(viewer.currentScale-other.currentScale)<.01;
 D.state.linkZoom=false;viewer.currentScaleValue=originalZoom;other.currentScaleValue=otherZoom;
 viewer.container.scrollTop=other.container.scrollTop=0;await delay(850);
 let popup;
 Zotero.Reader._dispatchEvent({type:'renderTextSelectionPopup',reader:r,doc:r._iframeWindow.wrappedJSObject.document,params:{annotation:{text:'Boundary detail',position:{pageIndex:0,rects:[[48,649,131,665]]}}},append:n=>popup=n});
 res.popup=popup?.children.length;
 const actions=Array.from(popup.children).slice(0,3);
 if(actions.map(b=>b.textContent).join()!=='笔记,便利贴,画布'||actions.some(b=>b.style.whiteSpace!=='nowrap'))throw Error('Selection popup labels or wrapping changed');
 let cv;
 for(let attempt=0;attempt<100;attempt++){
  const view=viewer.getPageView(0);
  cv=view?.div.querySelector('canvas')||view?.canvas;
  if(cv?.isConnected&&cv.width&&cv.getBoundingClientRect().width&&!cv.hidden&&view.renderingState!==1)break;
  if(attempt%10===0){viewer.container.scrollTop=0;viewer.update()}
  cv=null;await delay(100);
 }
 if(!cv)throw Error('PDF canvas did not become ready after zoom');
 const cr=cv.getBoundingClientRect();
 let fr=r._iframeWindow.wrappedJSObject.document.querySelector('iframe').getBoundingClientRect(),out=r._iframe.getBoundingClientRect();
 let shot=D.grab({x:cr.x+fr.x+out.x+15,y:cr.y+fr.y+out.y+15,width:125,height:100},r);
 res.shot=shot?.image?.length;
 if(shot)D.undo(b);
 const original=b.nodes.length;
 await D.dropCard({getData(t){return t==='zotero/annotation'?JSON.stringify([{attachmentItemID:a.id,text:'摘录',position:{pageIndex:1}}]):''}},{x:20,y:180});
 let drop=b.nodes.at(-1);res.drag=b.nodes.length===original+1&&drop.text==='摘录';
 await D.jump(drop.src);await delay(690);res.goto=pdf(r).page;
 D.undo(b);res.undo=b.nodes.length===original;
 await D.jump({key:a.key,page:0});await delay(500);
 await D.flush();
 for(let t of ['md','svg','canvas','png','pdf'])await D.writeExport(b,root+'\\demo.'+t,t);
 viewer.currentScaleValue=other.currentScaleValue='page-width';
 viewer.container.scrollTop=other.container.scrollTop=0;
 await delay(500);
 res.pageOrigins=[viewer,other].map(v=>{const z=v.getPageView(0).div.getBoundingClientRect();return [z.top,z.width]});
 D.render('');Zotero_Tabs.select('zotero-pane');await delay(650);
 const sampleTabs=Zotero_Tabs._tabs.filter(t=>[a.id,second.id].includes(t.data?.itemID)).map(t=>t.id);
 if(sampleTabs.length)Zotero_Tabs.close(sampleTabs);
 await delay(650);res.noReader=await libraryMatrix();for(const name of ['offline','cleanShelf','manualPair','cleanBoard','noCompareHeader','hideBoard','persist','showAll','manualSync','scrollSync','zoomSync','shot','drag','undo']){
  if(!res[name])throw Error('Regression: '+name);
 }
 if(res.origins[0].some((value,i)=>Math.abs(value-res.origins[1][i])>1))throw Error('misaligned papers');
 if(dzErrors.length)throw Error('unhandled test errors');
 res.complete=true;
 D.render('sticky');await delay(650);res.last=sizes();await put(res);
 let busy=false;
 setInterval(async()=>{
  if(busy)return;busy=true;
  try{
   const p=root+'\\request.txt';if(await IOUtils.exists(p)){
    let m=(await IOUtils.readUTF8(p)).trim();await IOUtils.remove(p);
    if(m==='grid'||m==='graph'){
     await Zotero.Reader.open(a.id);await delay(900);await window.testPanel(m);
    }
    if(m==='library'){Zotero_Tabs.select('zotero-pane');await delay(600);D.render('sticky');await delay(500);res.last=sizes();await put(res)}
    if(m==='matrix'){res.narrow=await libraryMatrix();D.render('sticky');await put(res)}
    if(m==='read'){await Zotero.Reader.open(a.id);await delay(850);await run('margin')}
    if(m==='vertical'){D.state.vertical=!D.state.vertical;m='compare'}
    if(m==='restore'){let s=D.saveSpace('test');D.render('');await D.restore(s);res.restored=D.mode();await put(res)}
    if(['margin','sticky','editor','study','board','shelf','space','compare'].includes(m))await run(m)
   }
  }catch(e){res.error=String(e)+e.stack;await put(res)}finally{busy=false}
 },240);
 }catch(e){res.error=String(e)+' '+e.stack;await put(res)}
});


