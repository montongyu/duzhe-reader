let focusMode=false,lastActivity=Date.now(),recentPages=[],cursor=-1,travelling=false;
const tones={normal:['原色',''],warm:['暖纸','sepia(.21) brightness(.96)'],green:['浅绿','sepia(.19) hue-rotate(73deg) brightness(.94)'],night:['夜间','invert(.91) hue-rotate(180deg)']};
function paintPaper(r=reader()){
 const viewer=pdf(r)?.pdfViewer,v=viewer?.viewer;if(!v)return;
 const root=v.ownerDocument.documentElement,hd=state.hdPDF===true?'on':'off';
 if((root.dataset.dzHd||'off')!==hd){
  root.dataset.dzHd=hd;
  viewer.refresh();
 }
 const filter=tones[state.tone]?.[1]||'';
 if(v.style.filter!==filter)v.style.filter=filter;
}
function applyTheme(id){
 const pref='ui.systemUsesDarkTheme';
 if(id==='auto')Services.prefs.clearUserPref(pref);
 else Services.prefs.setIntPref(pref,id==='dark'?1:0);
 state.theme=id;
}
let revealTimer;
function revealTitle(show){
 clearTimeout(revealTimer);
 document.documentElement.classList.toggle('dz-reveal',show&&focusMode);
 if(!show||!focusMode)return;
 revealTimer=setTimeout(()=>{
  if($('titlebar')?.matches(':hover')||$('dz-popup'))revealTitle(true);
  else revealTitle(false);
 },1400);
}
function immersive(on){
 focusMode=!!on&&!!current();
 document.documentElement.classList.toggle('dz-focus',focusMode);
 revealTitle(false);
 window.dispatchEvent(new Event('resize'));
}
async function travel(delta){
 const pos=cursor+delta,src=recentPages[pos];if(!src||travelling)return;
 travelling=true;
 try{await jump(src);cursor=pos;await later(600)}finally{travelling=false}
}
function trackPage(){
 if(!current()||travelling)return;
 const src=source(),old=recentPages[cursor];
 if(old?.key===src.key&&old.page===src.page)return;
 recentPages.splice(cursor+1);recentPages.push(src);
 if(recentPages.length>150)recentPages.shift();cursor=recentPages.length-1;
}
const actions={
 menu:['阅读布局','M',layoutMenu],single:['单栏阅读','0',()=>render('')],
 note:['新建笔记','N',()=>{if(current())addNote()}],
 focus:['沉浸阅读','I',()=>immersive(!focusMode)],full:['全屏','F11',()=>{window.fullScreen=!window.fullScreen}],
 back:['上一阅读位置','ArrowLeft',()=>travel(-1)],forward:['下一阅读位置','ArrowRight',()=>travel(1)],
 copy:['复制 PDF 区域','J',()=>capture(true)],
 ...Object.fromEntries(Object.entries(modeLabels).map(([k,n])=>[k,[n,'',()=>render(mode===k?'':k)]]))
};
function binding(k){return state.shortcuts?.[k]??actions[k][1]}
function keys(k){const key=binding(k);return !key?'':key==='F11'?key:'Alt+'+key}
function zoomStep(e){
 if(!e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.defaultPrevented)return;
 if(e.key==='+'||e.key==='='||e.code==='NumpadAdd')return 10;
 if(e.key==='-'||e.code==='NumpadSubtract')return -10;
 if(e.key==='0'&&!e.shiftKey)return 0;
}
function zoomMenu(m,change){
 for(const [label,step,shortcut] of [['放大',10,'Ctrl++'],['缩小',-10,'Ctrl+-'],['恢复默认',0,'Ctrl+0']])
  m.add(label,()=>change(step)).setAttribute('acceltext',shortcut);
}
// Keep the 4.1.5 workspace key so existing zoom preferences carry over.
function interfacePercent(){
 return Number.isFinite(state.libraryZoom)?clamp(state.libraryZoom,80,160):100;
}
// Each reader is a separate content browser. Scale its toolbar with the main
// window and let the document viewer manage its own page fit and zoom controls.
function syncReaderZoom(browser){
 const context=browser.browsingContext,scale=interfacePercent()/100;
 if(context&&Math.abs(context.fullZoom-scale)>.001)context.fullZoom=scale;
}
function applyInterfaceZoom(){
 const scale=interfacePercent();
 const context=window.browsingContext;
 const root=document.documentElement;
 if(scale>100)root.classList.add('dz-library-zoom');
 if(Math.abs(context.fullZoom-scale/100)>.001)context.fullZoom=scale/100;
 if(scale<=100)root.classList.remove('dz-library-zoom');
 for(const browser of deck.querySelectorAll('browser.reader'))syncReaderZoom(browser);
}
function changeInterfaceZoom(step){
 state.libraryZoom=step?clamp(interfacePercent()+step,80,160):100;
 applyInterfaceZoom();save();
}
function readingChoices(m){
 m.group('阅读与显示',sub=>{
  sub.group('界面缩放 · '+interfacePercent()+'%',t=>zoomMenu(t,changeInterfaceZoom));
  for(const k of ['focus','full','back','forward','copy']){
   const [label,,action]=actions[k];sub.add(label,action,k==='focus'?focusMode:k==='full'?window.fullScreen:undefined).setAttribute('acceltext',keys(k));
  }
  sub.add('高清 PDF 渲染',()=>{
   state.hdPDF=state.hdPDF!==true;
   paintPaper();paintPaper(secondary);save();
  },state.hdPDF===true);
  sub.group('界面外观',t=>{
   for(const [value,label] of [['auto','跟随系统'],['light','浅色'],['dark','深色']])
    t.add(label,()=>{applyTheme(value);save()},state.theme===value);
  });
  sub.group('纸张颜色',t=>{for(const [id,[label]] of Object.entries(tones))t.add(label,()=>{state.tone=id;paintPaper();paintPaper(secondary);save()},(state.tone||'normal')===id)});
  if(current()){
   const d=docInfo();sub.line();
   sub.add('阅读统计…',()=>alert('当前文献  '+(page()+1)+' / '+(pdf()?.pagesCount||'?')+' 页\n活跃阅读约 '+Math.round((d.seconds||0)/60)+' 分钟\n所有文献约 '+Math.round(Object.values(state.docs).reduce((s,r)=>s+(r.seconds||0),0)/60)+' 分钟'));
  }
 });
 m.group('快捷键',sub=>{
  for(const [id,[title]] of Object.entries(actions))sub.add(title,()=>{
   let v=prompt('输入 Alt 组合键的字母或数字，也可填 ArrowLeft、ArrowRight 或 F11。留空禁用。',binding(id));
   if(v===null)return;v=v.trim().toUpperCase();
   if(!/^(?:[A-Z0-9]|ARROWLEFT|ARROWRIGHT|F11)?$/.test(v))return toast('不支持这个快捷键');
   if(v&&Object.keys(actions).some(k=>k!==id&&binding(k).toUpperCase()===v))return toast('快捷键已使用');
   (state.shortcuts??={})[id]=v;save();
  }).setAttribute('acceltext',keys(id));
  sub.line();sub.add('恢复默认快捷键',()=>{delete state.shortcuts;save()});
 });
}
// Each PDF keeps its own controls and event targets, even in narrow panes.
const toolbars=new WeakSet();
function fitTools(r){
 const doc=r?._iframeWindow?.wrappedJSObject?.document;
 const strip=doc?.querySelector('.toolbar');
 if(!strip||toolbars.has(strip))return;
 toolbars.add(strip);
 const scroll=delta=>strip.scrollLeft+=delta;
 function arrow(dir,title){
  const btn=doc.createElement('button');
  btn.type='button';btn.className='dz-pan dz-'+(dir<0?'prev':'next');
  btn.textContent=dir<0?'‹':'›';btn.title=title;btn.setAttribute('aria-label',title);
  btn.addEventListener('click',()=>scroll(dir*Math.max(70,strip.clientWidth-65)));
  if(dir<0)strip.prepend(btn);else strip.append(btn);
  return btn;
 }
 const left=arrow(-1,'向左查看更多工具'),right=arrow(1,'向右查看更多工具');
 const ends=()=>{
  left.disabled=strip.scrollLeft<=1;
  right.disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1;
  left.style.color=left.disabled?'var(--fill-tertiary)':'';right.style.color=right.disabled?'var(--fill-tertiary)':'';
 };
 function adjust(){
  const pos=strip.scrollLeft;
  left.hidden=right.hidden=true;
  left.hidden=right.hidden=strip.scrollWidth<=strip.clientWidth+1;
  strip.scrollLeft=pos;ends();
 }
 strip.addEventListener('wheel',e=>{
  if(!e.ctrlKey&&!e.shiftKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&!left.hidden){
   e.preventDefault();scroll(e.deltaY*(e.deltaMode?28:1));
  }
 },{passive:false});
 strip.addEventListener('scroll',ends);
 const obs=new ResizeObserver(adjust);
 obs.observe(strip);
 for(const child of strip.querySelectorAll('.start,.center,.end'))obs.observe(child);
 doc.defaultView.addEventListener('pagehide',()=>obs.disconnect(),{once:true});
 adjust();
}
function startReading(){
 window.addEventListener('DOMContentLoaded',e=>{
  const host=e.target.defaultView?.browsingContext?.embedderElement;
  if(host?.matches('browser.reader')&&deck.contains(host))syncReaderZoom(host);
 },true);
 const seen=new WeakSet();
 const activity=()=>{lastActivity=Date.now()};
 function keydown(e){
  activity();
  if(e.isComposing)return;
  if(e.currentTarget===window&&(!e.target?.ownerDocument||e.target.ownerDocument===document)
     &&!e.target?.closest?.('.dz-note-editor, browser, iframe')){
   const step=zoomStep(e);
   if(step!==undefined){
    e.preventDefault();e.stopPropagation();changeInterfaceZoom(step);return;
   }
  }
  if(e.key==='Escape'&&focusMode&&!e.target?.closest?.('textarea,input,[contenteditable=true]')){immersive(false);e.preventDefault();return}
  if(e.key==='Escape'&&expandedPanel&&!e.target?.closest?.('textarea,input,[contenteditable=true]')){expandedPanel=false;render();e.preventDefault();return}
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.isComposing||e.defaultPrevented||!e.key)return;
  const name=e.key.toUpperCase();
  if(name==='F11'?e.altKey:!e.altKey)return;
  const id=Object.keys(actions).find(k=>binding(k).toUpperCase()===name);
  if(!id)return;
  e.preventDefault();e.stopPropagation();guard(actions[id][2])();
 }
 function watch(w){
  if(!w||seen.has(w))return;seen.add(w);
  for(const name of ['pointerdown','wheel','pointermove'])w.addEventListener(name,activity,true);
  w.addEventListener('keydown',keydown,true);
 }
 window.addEventListener('pointermove',e=>{if(focusMode&&e.clientY<6)revealTitle(true)},true);
 watch(window);
 let elapsed=0;
 const timer=setInterval(()=>{
  if(!current()){if(focusMode)immersive(false);return}
  for(const r of [reader(),secondary].filter(Boolean)){paintPaper(r);watch(frame(r)?.contentWindow);fitTools(r)}
  if(!pdf()?.pagesCount||expandedPanel||mode==='board'&&state.full)return;
  trackPage();
  if(!document.hasFocus()||Date.now()-lastActivity>120000)return;
  const d=docInfo();d.seconds=(d.seconds||0)+1;
  if(++elapsed%30===0)save();
 },1000);
 window.addEventListener('unload',()=>clearInterval(timer),{once:true});
}
function screenshotTransfer(image){
 const ci=Components.interfaces,cc=Components.classes;
 const pixels=Uint8Array.from(atob(image.split(',')[1]),c=>c.charCodeAt(0));
 const img=cc['@mozilla.org/image/tools;1'].getService(ci.imgITools).decodeImageFromArrayBuffer(pixels.buffer,'image/png');
 const data=cc['@mozilla.org/widget/transferable;1'].createInstance(ci.nsITransferable);
 data.init(null);data.addDataFlavor('application/x-moz-nativeimage');data.setTransferData('application/x-moz-nativeimage',img);return data;
}
function copyScreenshot(img){
 const ci=Components.interfaces;
 Components.classes['@mozilla.org/widget/clipboard;1'].getService(ci.nsIClipboard).setData(screenshotTransfer(img),null,ci.nsIClipboard.kGlobalClipboard);
}
