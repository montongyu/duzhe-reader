function frame(r=reader()){return r?._iframeWindow?.wrappedJSObject?.document.querySelector('iframe')}
function geometry(src,r=reader()){
 try{
  const pg=pdf(r)?.pdfViewer?.getPageView(src.page), node=pg?.div;
  if(!node)return;
  const outer=r._iframe.getBoundingClientRect(),inner=frame(r).getBoundingClientRect(),b=node.getBoundingClientRect();
  const a=src.rect?[...pg.viewport.convertToViewportPoint(src.rect[0],src.rect[1]),...pg.viewport.convertToViewportPoint(src.rect[2],src.rect[3])]:[0,0,0,0];
  const top=outer.top+inner.top+b.top,left=outer.left+inner.left+b.left;
  const spread=node.parentElement?.classList.contains('spread')?node.parentElement:null;
  const pages=spread?.querySelectorAll('.page');
  let rowLeft=left,rowRight=left+b.width;
  if(pages?.length>1)for(const other of pages){
   if(other===node)continue;
   const rect=other.getBoundingClientRect();
   rowLeft=Math.min(rowLeft,left+rect.left-b.left);
   rowRight=Math.max(rowRight,left+rect.right-b.left);
  }
  return {x:left+(src.fx??.55)*b.width,y:top+(src.fy??.12)*b.height,top,left,w:b.width,h:b.height,rowLeft,rowRight,
   anchor:src.rect?top+Math.min(a[1],a[3]):top+(src.fy??.12)*b.height};
 }catch(e){if(window.dzErrors&&dzErrors.length<5)dzErrors.push(String(e)+' '+e.stack)}
}
function selection(r=reader()){
 try{
  const fr=frame(r),sel=fr.contentWindow.getSelection(),txt=sel.toString().trim();
  if(!txt||!sel.rangeCount)return;
  const range=sel.getRangeAt(0),b=range.getClientRects()[0];
  let p=sel.anchorNode?.parentElement?.closest('.page'),idx=Number(p?.dataset.pageNumber)-1;
  if(!p||!b||idx<0)return;
  const pg=pdf(r).pdfViewer.getPageView(idx),pb=p.getBoundingClientRect();
  let q=pg.viewport.convertToPdfPoint(b.left-pb.x,b.top-pb.y),v=pg.viewport.convertToPdfPoint(b.right-pb.x,b.bottom-pb.y);
  return {text:txt,src:{key:r._item.key,page:idx,rect:[Math.min(q[0],v[0]),Math.min(q[1],v[1]),Math.max(q[0],v[0]),Math.max(q[1],v[1])],fy:(b.top-pb.top)/pb.height}};
 }catch{}
}
function hookSelection(){
 const popup=guard(({reader:r,doc,params,append})=>{
  if(r._window!==window||!r.tabID||!isPDF(r._item)||!params.annotation?.text)return;
  const a=JSON.parse(JSON.stringify(params.annotation));
  const data={text:a.text,src:{key:r._item.key,page:a.position.pageIndex,rect:a.position.rects?.[0]}};
  const line=doc.createElement('div');
  line.style.cssText='display:flex;gap:2px';
  const actions=[['笔记','margin','添加页边笔记'],['便利贴','sticky','添加便利贴'],['画布','board','放入画布']];
  const grid=box?.firstChild?.dataset.grid&&gridCitation(data);
  if(grid)actions.push(['表格','grid','加入表格']);
  const markdown=box?.querySelector('.dz-markdown');
  if(markdown)actions.push(['引用','markdown','插入笔记']);
  for(const [name,id,hint] of actions){
   const btn=doc.createElement('button');btn.textContent=name;
   btn.title=hint;
   btn.style.cssText='flex:1 0 0;min-width:max-content;height:24px;text-align:center;white-space:nowrap;border-radius:5px';
   btn.onmouseenter=()=>btn.style.background='var(--fill-quinary,rgba(128,128,128,.14))';
   btn.onmouseleave=()=>btn.style.background='transparent';
   btn.addEventListener('click',guard(async()=>{
    if(id==='markdown'){markdown?.insertCitation?.(data);return}
    if(id==='grid'){grid.chooseColumn();return}
    if(!(id==='board'&&activeBoard)&&T.selectedID!==r.tabID){T.select(r.tabID);await later(520)}
    if(id==='board'){if(!activeBoard)render('board');const n=insert(data);activeBoard?.center(n)}
    else addNote(data,id);
   }));line.append(btn);
  }
  append(line);
 });
 const context=guard(({reader:r,params,append})=>{
  if(r._window!==window||!isPDF(r._item))return;
  const ids=Array.from(params.ids||[]);
  append({label:'引用到读者画布',onCommand:guard(async()=>{
   for(const key of ids){
    const it=byKey(key);if(!it?.isAnnotation())continue;
    const a=await Z.Annotations.toJSON(it);
    let n=insert({text:a.text,note:'a-'+key,image:a.image,src:{key:r._item.key,ann:key,page:a.position.pageIndex,rect:a.position.rects?.[0]}});
    if(!activeBoard)render('board');activeBoard?.center(n);
   }
  })});
 });
 for(const [name,fn] of [['renderTextSelectionPopup',popup],['createAnnotationContextMenu',context]]){
  Z.Reader.registerEventListener(name,fn);
  window.addEventListener('unload',()=>Z.Reader.unregisterEventListener(name,fn),{once:true});
 }
}
function addNote(provided,kind){
 const a=current();if(!a)return toast('请先打开 PDF');
 const sel=provided?.src?provided:selection(),src=sel?.src||source(),g=geometry(src);
 if(!sel&&g)src.fy=clamp((window.innerHeight*.4-g.top)/g.h,.05,.92);
 const n={id:uid(),text:'',quote:sel?.text||'',src,color:'#ffce55',created:Date.now()};
 if(kind==='sticky'||mode==='sticky'){state.muteStickies=false;state.pinStickies=false}
 state.notes.push(n);render(kind||(mode==='sticky'?'sticky':'margin'));
 setTimeout(()=>$(n.id)?.querySelector('textarea')?.focus(),100);return n;
}
function entries(a=current()){
 let list=state.notes.filter(n=>n.src.key===a.key);
 const anns=a.getAnnotations().map(it=>{
  let p=JSON.parse(it.annotationPosition);
  let o=state.ann??={};let d=o[it.key]??={};
  return {id:'a-'+it.key,src:{key:a.key,page:p.pageIndex,rect:p.rects?.[0],ann:it.key},quote:['highlight','underline'].includes(it.annotationType)?it.annotationText||'':'',color:it.annotationColor,text:it.annotationComment||'',it,layout:d};
 });
 return [...list,...anns].sort((a,b)=>a.src.page-b.src.page);
}
function noteText(id){
 if(id?.startsWith('a-'))return byKey(id.slice(2))?.annotationComment;
 return state.notes.find(n=>n.id===id)?.text??state.noteTrash?.find(n=>n.id===id)?.text;
}
const annotationSaves=new Set();
function card(n,p,sticky=false){
 let d=n.layout||n;
 const x=el('div',p,sticky?'dz-float':'dz-card dz-side');x.id=n.id;
 if(!sticky&&n.src.rect){
  x.onmouseenter=()=>{const g=geometry(n.src);if(!g)return;
   let pg=pdf()?.pdfViewer?.getPageView(n.src.page);
   const [x1,y1,x2,y2]=n.src.rect;
   const [a,b]=pg.viewport.convertToViewportPoint(x1,y1),[c,d]=pg.viewport.convertToViewportPoint(x2,y2);
   let mark=el('div',document.documentElement,'dz-mark');
   mark.style.cssText='position:fixed;pointer-events:none;z-index:511;background:#6f9afb50;outline:1px solid #417ddd;left:'+(g.left+Math.min(a,c))+'px;top:'+(g.top+Math.min(b,d))+'px;width:'+Math.abs(a-c)+'px;height:'+Math.abs(b-d)+'px';
   const clear=()=>mark.remove();setTimeout(clear,1350);x.onmouseleave=clear;
  }
 }
 x.classList.toggle('folded',!!d.fold);
 const h=row(x,'dz-note-actions'),safeColor=c=>/^#[\da-f]{6}$/i.test(c)?c:'#ffce55';
 let paint=()=>{
  const c=safeColor(d.tint||n.color);
  if(sticky)x.style.background='color-mix(in srgb,'+c+' 20%,white)';
  else x.style.borderLeftColor=c;
 };paint();
 if(sticky)el('span',h,'dz-handle','⠿').title='拖动贴纸';
 let go=button(h,'第 '+(n.src.page+1)+' 页',()=>jump(n.src),'定位到论文');
 go.draggable=true;go.ondragstart=e=>{e.dataTransfer.setData('text/plain',n.text||n.quote);e.dataTransfer.setData('application/x-duzhe-note',n.id)};
 let color=button(h,'●',()=>{let colors=['#ffce55','#77ceae','#6ca8ff','#ee83a6','#ab94ec'];d.tint=colors[(colors.indexOf(d.tint||n.color)+1)%colors.length];paint();color.style.color=d.tint;save()},'更换颜色');
 color.style.color=safeColor(d.tint||n.color);
 icon(h,'related','引用到画布',async()=>{let image=n.it&&(await Z.Annotations.toJSON(n.it)).image;insert({note:n.id,src:n.src,text:n.quote,image});toast('已引用到「'+board().name+'」')});
 icon(h,d.fold?'plus':'minus','折叠或展开',()=>{d.fold=!d.fold;render()});
 if(!n.it)icon(h,'cross','移至笔记回收站',()=>{archiveNote(n);render()});
 if(!d.fold){
  if(n.quote)el('small',x,'',n.quote);
  if(n.it?.annotationType==='image')Z.Annotations.toJSON(n.it).then(a=>{if(x.isConnected&&a.image)el('img',x).src=a.image}).catch(report);
  let t=input(x,'写下想法…',n.text,true);
  t.setAttribute('aria-label','第 '+(n.src.page+1)+' 页笔记');
  if(!sticky){
   t.rows=1;
   const grow=()=>{
    if(!t.offsetWidth)return;
    t.style.height='auto';t.style.height=Math.min(260,t.scrollHeight+2)+'px';
   };
   let width=0;
   const watch=new ResizeObserver(()=>{if(t.offsetWidth!==width){width=t.offsetWidth;grow()}});
   watch.observe(t);cleanup.push(()=>watch.disconnect());t.addEventListener('input',grow);
  }
  const preview=el('div',x,'dz-preview');
  function previewText(){
   const show=!!n.text&&/[*_$|]|\x60/.test(n.text);
   t.hidden=show;preview.hidden=!show;if(show)formatted(preview,n.text);
  }
  preview.onclick=()=>{t.hidden=false;t.focus()};
  t.onfocus=()=>{preview.hidden=true;t.hidden=false};
  let stamp=0;
  t.oninput=()=>{if(Date.now()-stamp>3000)rememberNote(n);stamp=Date.now();n.text=t.value;save()};
  t.onblur=()=>{stamp=0;previewText()};previewText();
  if(d.image)el('img',x).src=d.image;
  if(d.tags)el('small',x,'dz-tags',d.tags);
  noteDisplay(null,n,t);
  const more=icon(h,'options','笔记选项',()=>popupMenu(more,pop=>noteTools(menuBuilder(pop),n,t)));
  x.oncontextmenu=e=>{
   if(e.target.closest('textarea')||window.getSelection()?.toString())return;
   popupMenu(x,pop=>noteTools(menuBuilder(pop),n,t),e);
  };
  if(sticky&&d.height)t.style.height=d.height+'px';
  if(sticky){
   const sizing=new ResizeObserver(()=>{if(t.clientHeight&&d.height!==t.offsetHeight){d.height=t.offsetHeight;save()}});
   sizing.observe(t);cleanup.push(()=>sizing.disconnect());
  }
  if(n.it){
   t.readOnly=!!n.it.annotationIsExternal;
   let dirty=false,timer,writing=Promise.resolve();
   const commit=async()=>{
    clearTimeout(timer);
    if(!dirty||t.readOnly||n.it.deleted)return writing;
    const value=t.value;dirty=false;
    writing=writing.catch(()=>{}).then(async()=>{
     if(n.it.deleted)return;
     n.it.annotationComment=value;
     try{await n.it.saveTx()}catch(e){dirty=true;throw e}
    });
    return writing;
   };
   annotationSaves.add(commit);cleanup.push(()=>annotationSaves.delete(commit));
   const persist=guard(commit);
   t.addEventListener('input',()=>{dirty=true;clearTimeout(timer);timer=setTimeout(persist,450)});
   t.onchange=persist;cleanup.push(persist);listen(window,'close',persist,true);
  }
 }
 return x;
}
function margin(p){
 const pane=el('div',p,'dz-paper'),a=current();
 const list=entries(a).filter(n=>!n.markdown),cards=list.map(n=>[card(n,pane),n]);
 pane.oncontextmenu=e=>{if(e.target===pane)popupMenu(pane,pop=>menuBuilder(pop).add('新建页边笔记',()=>addNote()),e)};
 const signature=ns=>JSON.stringify(ns.map(n=>[n.id,n.it?n.text:'',n.quote,n.color,n.src.rect]));
 let fingerprint=signature(list),highlight,hovered;
 const surface=frame()?.contentWindow;
 function mark(target){
  if(hovered===target)return;
  hovered?.classList.remove('dz-linked-hover');hovered=target;
  hovered?.classList.add('dz-linked-hover');
 }
 if(surface){
  listen(surface,'pointermove',e=>{
   const node=e.target.closest?.('.page');
   if(!node){mark(null);return}
   const index=Number(node.dataset.pageNumber)-1;
   const pg=pdf()?.pdfViewer?.getPageView(index);if(!pg)return;
   const bounds=node.getBoundingClientRect();
   const [x,y]=pg.viewport.convertToPdfPoint(e.clientX-bounds.left,e.clientY-bounds.top);
   const hit=cards.find(([card,n])=>!card.hidden&&n.src.page===index&&n.src.rect&&
    x>=n.src.rect[0]&&x<=n.src.rect[2]&&y>=n.src.rect[1]&&y<=n.src.rect[3]);
   mark(hit?.[0]);
  },true);
  listen(surface,'pointerout',e=>{if(!e.relatedTarget)mark(null)},true);
  listen(surface,'scroll',()=>mark(null),true);
 }
 const connector=el('div',document.documentElement,'dz-connector');connector.hidden=true;
 cleanup.push(()=>connector.remove());
 let i=0;
 function update(){
  if(!pane.isConnected)return;
  if(++i%12===0&&current()===a&&signature(entries(a).filter(n=>!n.markdown))!==fingerprint&&!pane.contains(document.activeElement)){render();return}
  const top=pane.getBoundingClientRect().top;
  let bottom=8;
  const selected=reader()?._internalReader?._state?.selectedAnnotationIDs?.[0];
  if(selected!==highlight){
   highlight=selected;
   const target=selected&&$('a-'+selected);
   if(target){target.classList.add('dz-linked');setTimeout(()=>target.classList.remove('dz-linked'),1600);
    setTimeout(()=>{if(target.isConnected)target.scrollIntoView({block:'nearest'})},150)}
  }
  connector.hidden=true;
  const arranged=cards.map(([x,n])=>({x,n,y:geometry(n.src)?.anchor})).sort((a,b)=>a.y-b.y);
  for(const {x,n,y} of arranged){
   let yy=y-top;
   const show=x.contains(document.activeElement)||isFinite(yy)&&yy>-100&&yy<=pane.clientHeight+80;
   x.hidden=!show;
   if(!show)continue;
   yy=Math.max(bottom,Math.min(pane.clientHeight-x.offsetHeight-8,Number.isFinite(yy)?yy:8));
   x.classList.toggle('below',yy-pane.scrollTop<31);
   x.style.top=Math.round(yy)+'px';bottom=yy+x.offsetHeight+9;
   if(n.src.rect&&(x===hovered||x.matches(':hover')||x.contains(document.activeElement)||highlight&&highlight===n.src.ann)){
    const g=geometry(n.src),b=x.getBoundingClientRect();
    const pg=pdf()?.pdfViewer.getPageView(n.src.page);if(!g||!pg)continue;
    const a=pg.viewport.convertToViewportPoint(n.src.rect[2],n.src.rect[3]);
    const other=pg.viewport.convertToViewportPoint(n.src.rect[0],n.src.rect[1]);
    const left=g.left+(isLeft()?Math.min(a[0],other[0]):Math.max(a[0],other[0])),dx=(isLeft()?b.right:b.left)-left,dy=b.top+14-y;
    if(Math.abs(dx)>0&&y>top&&y<window.innerHeight&&b.top>=top){connector.hidden=false;
     Object.assign(connector.style,{left:left+'px',top:y+'px',width:Math.hypot(dx,dy)+'px',transform:'rotate('+Math.atan2(dy,dx)+'rad)'})}
   }
  }
 }
 update();const t=setInterval(guard(update),130);cleanup.push(()=>clearInterval(t));
}
// The PDF scrollport excludes the reader toolbar, sidebars and scrollbars.
// Measure it in the same window coordinates as geometry() and pointer events.
function stickyBounds(){
 const r=reader(),f=frame(r),c=pdf(r)?.pdfViewer?.container;
 if(!f||!c?.clientWidth||!c.clientHeight)return;
 const outer=r._iframe.getBoundingClientRect(),inner=f.getBoundingClientRect(),b=c.getBoundingClientRect();
 const x=outer.left+inner.left,y=outer.top+inner.top;
 const left=x+b.left+c.clientLeft,top=y+b.top+c.clientTop;
 const area={
  left:Math.ceil(Math.max(0,outer.left,x,left))+6,
  top:Math.ceil(Math.max(0,outer.top,y,top))+6,
  right:Math.floor(Math.min(window.innerWidth,outer.right,x+inner.width,left+c.clientWidth))-6,
  bottom:Math.floor(Math.min(window.innerHeight,outer.bottom,y+inner.height,top+c.clientHeight))-6
 };
 if(area.right-area.left>=26&&area.bottom-area.top>=26)return area;
}
// Keep old on-paper coordinates. In a margin, remember the fraction of free
// travel so changing monitor, zoom or card width doesn't cover the text.
function placeSticky(d,g,area,w,h,x,y){
 const left=clamp(x,area.left,area.right-w);
 const top=clamp(y,area.top,area.bottom-h);
 d.top=clamp((top-g.top)/g.h,0,1);
 // A vertical drag on a narrow screen should preserve the wide-screen margin.
 if(d.gutter&&Math.abs(left-stickyLeft(d,g,area,w))<.51)return;
 d.left=(left-g.left)/g.w;
 if(left+w<=g.rowLeft){
  d.gutter={side:'left',ratio:(left-area.left)/Math.max(1,g.rowLeft-w-area.left)};
 }else if(left>=g.rowRight){
  d.gutter={side:'right',ratio:(area.right-w-left)/Math.max(1,area.right-w-g.rowRight)};
 }else delete d.gutter;
}
function stickyLeft(d,g,area,w){
 const min=area.left,max=area.right-w;
 const ratio=clamp(d.gutter?.ratio??0,0,1);
 if(d.gutter?.side==='left')return min+ratio*Math.max(0,Math.min(max,g.rowLeft-w)-min);
 if(d.gutter?.side==='right')return max-ratio*Math.max(0,max-Math.max(min,g.rowRight));
 return clamp(g.left+g.w*(d.left??.6),min,max);
}
function stickies(){
 box.style.display='none';split.style.display='none';
 const layer=el('div',document.documentElement,'dz-layer');
 const notes=entries().filter(n=>!n.markdown),item=current();
 if(state.muteStickies){cleanup.push(()=>layer.remove());return}
 const cards=notes.filter(n=>!(n.layout||n).hidden).map(n=>{
  let d=n.layout||n,x=card(n,layer,true);
  const pin=state.pinStickies?icon(layer,'annotate-note','展开贴纸',()=>{x.classList.remove('pinned');x.querySelector('textarea')?.focus()}):null;
  if(pin){
   pin.classList.add('dz-pin');pin.hidden=true;
   pin.title=n.text||n.quote||'展开贴纸';pin.style.background=x.style.background;
   x.classList.add('pinned');
   pin.onmouseenter=()=>x.classList.remove('pinned');
   const collapse=()=>setTimeout(()=>{if(!x.matches(':hover,:focus-within')&&!pin.matches(':hover'))x.classList.add('pinned')},190);
   x.onmouseleave=collapse;pin.onmouseleave=collapse;x.addEventListener('focusout',collapse);
  }
  x.style.width=(d.width||246)+'px';
  x.style.opacity=(d.opacity||100)/100;
  let origin;
  x.firstChild.style.minHeight='28px';
  drag(x.firstChild,(dx,dy)=>{
   const g=geometry(n.src),area=stickyBounds();
   if(!area||!g?.w||!g.h)return;
   placeSticky(d,g,area,x.offsetWidth,x.offsetHeight,origin.left+dx,origin.top+dy);
   position(area,[]);
  },()=>{origin=null;x.classList.remove('dragging');save()},e=>{
   if(pin||d.locked||e.target.closest('button')||!geometry(n.src))return false;
   origin=x.getBoundingClientRect();x.classList.add('dragging');
  });
  const observer=new ResizeObserver(()=>{
   // Temporary viewport constraints must not replace a user-resized width.
   const w=parseFloat(x.style.width);
   if(x.isConnected&&x.offsetWidth&&Number.isFinite(w)&&(d.width||246)!==w){d.width=w;save()}
  });
  observer.observe(x);cleanup.push(()=>observer.disconnect());
  function position(area,used){
   const g=geometry(n.src);
   if(!g?.w||!g.h){x.hidden=true;if(pin)pin.hidden=true;return}
   let y=d.top===undefined?g.anchor:g.top+g.h*d.top;
   x.hidden=!origin&&!x.contains(document.activeElement)&&(y<area.top-6||y>area.bottom+6);
   if(x.hidden){if(pin)pin.hidden=true;return}
   let pinLeft;
   if(pin){
    pin.hidden=!x.classList.contains('pinned');
    const edge=d.gutter?.side==='left'?g.rowLeft-26:g.rowRight;
    [pinLeft,y]=avoidOverlap(clamp(edge,area.left,area.right-26),y,26,26,used,area);
    if(!pin.hidden){
     pin.style.left=pinLeft+'px';pin.style.top=y+'px';used.push(pin.getBoundingClientRect());return;
    }
   }
   const w=x.offsetWidth,h=x.offsetHeight;
   let left=stickyLeft(d,g,area,w);
   y=clamp(y,area.top,area.bottom-h);
   if(pin){
    left=clamp(d.gutter?.side==='left'?pinLeft+26-w:pinLeft,area.left,area.right-w);
   }else if(d.top===undefined){
    const margins=[Math.min(g.rowRight+8,area.right-w),Math.max(g.rowLeft-w-8,area.left)]
     .filter(pos=>pos>=g.rowRight||pos+w<=g.rowLeft);
    [left,y]=avoidOverlap(left,y,w,h,used,area,margins);
   }
   x.style.left=Math.round(left)+'px';x.style.top=Math.round(y)+'px';
   used.push(x.getBoundingClientRect());
  }
  return {d,position};
 });
 let rounds=0,raf=0;
 const update=guard(()=>{
  const area=current()===item&&stickyBounds();
  layer.hidden=!area;
  if(!area)return;
  layer.style.setProperty('--sticky-width',area.right-area.left+'px');
  layer.style.setProperty('--sticky-height',area.bottom-area.top+'px');
  const used=[];
  // A newly dragged card immediately takes priority over automatic placement.
  for(const manual of [true,false])for(const {d,position} of cards){
   if((d.top!==undefined)===manual)position(area,used);
  }
 });
 const schedule=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;update()})};
 const container=pdf()?.pdfViewer?.container;
 if(container)listen(container,'scroll',schedule);
 listen(window,'resize',schedule);
 update();
 const t=setInterval(guard(()=>{
  if(++rounds%12===0&&current()===item&&!layer.contains(document.activeElement)&&!layer.querySelector('.dragging')&&entries(item).filter(n=>!n.markdown).map(n=>n.id).join()!==notes.map(n=>n.id).join()){render();return}
  update();
 }),120);
 cleanup.push(()=>{clearInterval(t);cancelAnimationFrame(raf);layer.remove()});
}
let editorMenu=null;
function noteZoom(list,d){
 const percent=()=>Number.isFinite(d.noteZoom)?clamp(d.noteZoom,60,250):100;
 function apply(){
  const scale=percent();
  for(const pane of list.querySelectorAll('.dz-markdown,.dz-mdview')){
   pane.style.setProperty('--dz-note-scale',scale/100);
   pane.mdView?.requestMeasure();
  }
 }
 function change(step){
  d.noteZoom=step?clamp(percent()+step,60,250):100;
  apply();save();
 }
 function key(e){
  const step=zoomStep(e);
  if(step===undefined)return;
  e.preventDefault();e.stopPropagation();
  change(step);
 }
 list.addEventListener('keydown',key,true);
 return {apply,menu:m=>zoomMenu(m,change),percent};
}
// Old library notes remain intact. Import each one at most once per PDF.
async function legacyMarkdown(note){
 await Z.Translators.init();
 const tr=new Z.Translate.Export();
 tr.setItems([note]);
 tr.setTranslator('1412e9e2-51e1-42ec-aa35-e036a895534b');
 tr.setDisplayOptions({includeAppLinks:false});
 await tr.translate();
 if(!tr.string?.trim()&&note.getNote().trim())throw Error('无法转换这篇笔记，请查看原始富文本');
 return tr.string||'';
}
async function editNote(p){
 const a=current(),d=docInfo(a),parent=a.parentItem;
 const list=el('div',p,'dz-stack dz-note-editor'),zoom=noteZoom(list,d);
 const active=()=>list.isConnected&&current()===a;
 const belongs=n=>n.markdown&&n.src.key===a.key;
 const all=()=>state.notes.filter(belongs);
 const byOrigin=key=>all().find(n=>n.richKey===key);
 const archived=new Set(state.noteTrash?.filter(belongs).map(n=>n.richKey));
 let md=all().find(n=>n.id===d.markdown),choices,notes=[],loading=false;
 function show(n){
  md=n;d.markdown=n.id;
  choices=markdownEditor(list,n);
  zoom.apply();save();
 }
 function original(note){ZoteroPane.openNoteWindow(note.id)}
 async function importNote(note){
  if(!active()||loading)return;
  const known=byOrigin(note.key);
  if(known){d.markdown=known.id;render();return}
  if(archived.has(note.key))return toast('这篇笔记已移入回收站，可在笔记库恢复');
  loading=true;
  try{
   const text=await legacyMarkdown(note);
   if(!active()||note.deleted)return;
   const n=createMarkdown(a,text);
   n.richKey=note.key;
   if(md)render();
   else{list.replaceChildren();show(n)}
  }catch(e){
   if(!active())return;
   if(!md)empty();
   toast('转换未完成，原笔记已保留。请从笔记菜单查看原始富文本。',true);
   Z.logError(e);
  }finally{loading=false}
 }
 function create(){
  if(!active())return;
  createMarkdown(a,'# '+fileName(a)+'\n\n');render();
 }
 function empty(){
  const add=button(list,'新建阅读笔记',create,'新建阅读笔记','item');add.id='dz-create-note';
 }
 editorMenu=m=>{
  if(choices)choices(m);
  markdownMenu(m,a);
  if(md)m.group('笔记缩放 · '+zoom.percent()+'%',zoom.menu);
  const sourceNote=md?.richKey&&notes.find(note=>note.key===md.richKey);
  if(sourceNote)m.add('查看原始富文本',()=>original(sourceNote));
  if(notes.length){
   const imported=new Set(all().map(n=>n.richKey));
   const names=noteMenuLabels(notes,n=>n.getNoteTitle());
   const available=notes.map((note,i)=>[note,names[i]]).filter(([note])=>!imported.has(note.key)&&!archived.has(note.key));
   if(available.length)m.group('导入旧版笔记',sub=>{
    for(const [note,name] of available)sub.add(name,()=>importNote(note));
   });
   m.group('原始富文本',sub=>{
    notes.forEach((note,i)=>sub.add(names[i],()=>original(note)));
   });
  }
 };
 if(md)show(md);
 // Load legacy choices separately so the current note is immediately editable.
 const items=(await Z.Items.getAll(a.libraryID,false,false)).filter(x=>x.isNote()&&!x.deleted);
 if(!active())return;
 await Z.Items.loadDataTypes(items,['itemData','note']);
 if(!active())return;
 notes=items;
 if(md)return;
 const note=notes.find(n=>n.key===d.note)||notes.find(n=>parent&&n.parentID===parent.id);
 const previous=all().find(n=>n.id===d.lastMarkdown)||all().at(-1);
 if(!d.markdown&&note&&!archived.has(note.key)){
  const known=byOrigin(note.key);
  if(known)show(known);
  else await importNote(note);
 }else if(previous)show(previous);
 else empty();
}

function copyToPage(n,num){
 if(!Number.isInteger(num)||num<1||num>pdf().pagesCount)return toast('请输入有效页码');
 const d=n.layout||n;
 const copy={id:uid(),src:{key:n.src.key,page:num-1,fy:.3},created:Date.now(),quote:n.quote,text:n.text,color:d.tint||n.color,tags:d.tags,image:d.image};
 state.notes.push(copy);save();return copy;
}
function noteDisplay(m,n,t){
 const d=n.layout||n;
 if(m){
 m.add('锁定贴纸位置',()=>{d.locked=!d.locked;render()},!!d.locked);
 m.group('贴纸不透明度',sub=>{for(const p of [100,85,70,50])sub.add(p+'%',()=>{d.opacity=p;render()},(d.opacity||100)===p)});
 m.add('隐藏这张贴纸',()=>{d.hidden=true;render()});
 m.add('复制到其他页…',async()=>{
  const v=prompt('复制到第几页？',page()+1);if(v===null)return;
  const copy=copyToPage(n,Number(v));if(copy){await jump(copy.src);render()}
 });
 return;
 }
 if(!n.it?.annotationIsExternal)t.onpaste=guard(async e=>{
  const f=Array.from(e.clipboardData.files).find(x=>/^image\/(png|jpeg|webp)$/.test(x.type));
  if(!f)return;
  e.preventDefault();
  if(f.size>6000000)return toast('请选择小于 6 MB 的图片');
  const img=new FileReader();
  const data=await new Promise((ok,fail)=>{img.onload=()=>ok(img.result);img.onerror=()=>fail(img.error);img.readAsDataURL(f)});
  if(!validImage(data))return;
  rememberNote(n);d.image=data;save();if(t.isConnected)render();
 });
}
function stickyChoices(m){
 const all=entries();
 m.add('折叠为页边图标',()=>{state.pinStickies=!state.pinStickies;render()},!!state.pinStickies);
 m.add('暂时隐藏贴纸',()=>{state.muteStickies=!state.muteStickies;render()},!!state.muteStickies);
 m.add('显示全部贴纸',()=>{state.muteStickies=false;state.pinStickies=false;for(const n of all)delete (n.layout||n).hidden;render()});
 m.add('自动整理位置',()=>{for(const n of all){const d=n.layout||n;if(!d.locked){delete d.top;delete d.left;delete d.gutter}}render()});
}
function avoidOverlap(x,y,w,h,used,area,margins=[]){
 const limit=area.bottom-h,top=area.top;
 const start=clamp(y,top,limit);
 const rows=[start,...used.map(r=>r.bottom+6),...used.map(r=>r.top-h-6)];
 for(const left of [...margins,x,x-w-8,x+w+8,area.left]){
  if(left<area.left||left+w>area.right)continue;
  for(const pos of rows){
   if(pos<top||pos>limit)continue;
   if(used.every(r=>left+w<=r.left||left>=r.right||pos+h<=r.top||pos>=r.bottom))return [left,pos];
  }
 }
 return [x,start];
}
