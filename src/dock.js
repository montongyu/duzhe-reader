function dockMenu({add,group}){
 if(!current()||!['study','editor','board','compare','margin'].includes(mode))return;
 group('面板位置',m=>{
  const key=mode;panelMenu(m);m.line();
  if(!(key==='compare'&&state.vertical))for(const [pos,text] of [['left','左侧'],['right','右侧']]){
   m.add(text,()=>{(state.docks??={})[key]=pos;render()},(state.docks?.[key]||'right')===pos);
  }
  if(key==='study'||key==='compare'&&state.companion==='study'){
   m.add('交换笔记与画布',()=>{state.flip=!state.flip;render()});
   m.add('笔记与画布左右排列',()=>{state.across=!state.across;render()},!!state.across);
  }
  if(key==='compare'){
   for(const [id,label] of [['','仅对读'],['board','加入画布'],['editor','加入笔记'],['study','加入笔记与画布']]){
    m.add(label,()=>{state.companion=id;render()},(state.companion||'')===id);
   }
   if(state.companion)m.add('交换第二篇与附加面板',()=>{state.flipPair=!state.flipPair;render()});
  }
 });
}
function isLeft(){
 return state.docks?.[mode]==='left'&&current()&&!(mode==='compare'&&state.vertical);
}
function pairedPane(p){
 if(!state.companion)return el('div',p,'dz-stack');
 const well=el('div',p,'dz-stack'),handle=el('div',p,'dz-rule'),side=el('div',p,'dz-stack');
 const row=!!state.vertical;
 p.style.flexDirection=(row?'row':'column')+(state.flipPair?'-reverse':'');
 handle.classList.toggle('across',row);
 function set(n){state.pairRatio=clamp(n,25,75);well.style.flex='0 0 calc('+state.pairRatio+'% - 3px)'}
 set(state.pairRatio||60);let base;
 drag(handle,(x,y)=>set(base+(state.flipPair?-1:1)*100*(row?x/p.clientWidth:y/p.clientHeight)),save,()=>{base=state.pairRatio});
 handle.title='拖动调整比例，双击均分';handle.ondblclick=()=>{set(50);save()};
 guard(({board:canvas,editor:editNote,study:study})[state.companion])(side);
 return well;
}
function remap(value,pairs,rev){
 const i=rev?1:0,j=1-i;
 let last=[0,0];
 for(const next of [...pairs,[1,1]]){
  if(value<=next[i])return last[j]+(next[j]-last[j])*clamp((value-last[i])/Math.max(.000001,next[i]-last[i]),0,1);
  last=next;
 }
 return 1;
}
const fraction=v=>v.container.scrollTop/Math.max(1,v.container.scrollHeight-v.container.clientHeight);
function anchorsMenu(m,d,right){
 const positions=()=>[pdf()?.pdfViewer,pdf(secondary)?.pdfViewer].map(fraction);
 const list=()=>d.anchors?.[right.key]||[];
 m.add('将当前两处设为同步点',()=>{
  const pair=positions(),points=[...list(),pair].sort((a,b)=>a[0]-b[0]);
  if(points.some(([a,b],i)=>a<=0||b<=0||a>=1||b>=1||i&&(a<=points[i-1][0]||b<=points[i-1][1])))return toast('请在文档中间按顺序设置同步点，起止点已自动对齐');
  (d.anchors??={})[right.key]=points;state.link=true;save();
 });
 if(list().length)m.group('同步点',g=>{
  for(const pair of list())g.add(pair.map(v=>Math.round(100*v)+'%').join(' ↔ '),()=>{
   [pdf().pdfViewer,pdf(secondary).pdfViewer].forEach((v,i)=>v.container.scrollTop=pair[i]*(v.container.scrollHeight-v.container.clientHeight));
  });
  g.add('清除本组同步点',()=>{delete d.anchors[right.key];save()});
 });
}

let expandedPanel=false;
function paperLayout(){
 return {mode,width:{...state.width},docks:{...state.docks},ratio:state.ratio,across:state.across,flip:state.flip,vertical:state.vertical,compareHeight:state.compareHeight,pairRatio:state.pairRatio,companion:state.companion,flipPair:state.flipPair,board:board().id};
}
function applyPaperLayout(v){
 if(!v||!Object.hasOwn(modeLabels,v.mode))return false;
 const {mode:m,board:id,...options}=v;
 Object.assign(state,options,{docks:{...v.docks},width:{...v.width}});
 if(state.boards.some(b=>b.id===id))state.board=id;
 state.full=false;render(m);return true;
}
function panelMenu(m){
 const d=docInfo();
 if(mode!=='compare'&&mode!=='board')m.add(expandedPanel?'还原面板':'最大化面板',()=>{expandedPanel=!expandedPanel;render()});
 m.add('为本篇记住当前布局',()=>{d.layout=paperLayout();save();toast('下次打开本篇时恢复此布局')});
 if(d.layout)m.add('取消本篇布局记忆',()=>{delete d.layout;save()});
 m.add('在新窗口打开当前 PDF',()=>Z.Reader.open(current().id,{pageIndex:page()},{openInWindow:true}));
}
function dropPanel(id,x,y){
 const left=x<window.innerWidth/2;
 let key=id;
 if((id==='board'||id==='editor')&&['editor','board','study'].includes(mode)&&mode!==id){
  key='study';state.across=Math.abs(x/window.innerWidth-.5)>Math.abs(y/window.innerHeight-.5);
  state.flip=(id==='board')===(state.across?left:y<window.innerHeight/2);
 }
 if(id==='compare')state.vertical=false;
 (state.docks??={})[key]=left?'left':'right';state.full=false;expandedPanel=false;render(key);
}
function enablePanelDrag(b,id){
 if(!['margin','board','editor','study','compare'].includes(id))return;
 let over;
 b.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.shiftKey||!current())return;
  e.preventDefault();b.setPointerCapture(e.pointerId);
  over=el('div',document.documentElement,'dz-placement');
  b.onpointermove=ev=>{over.style.left=ev.clientX<window.innerWidth/2?'0':'50vw'};
  b.onpointermove(e);
  b.onlostpointercapture=()=>{over?.remove();over=null;b.onpointermove=null};
  b.onpointerup=ev=>{
   b.onpointerup=null;
   if(over&&ev.clientY>bar.getBoundingClientRect().bottom)dropPanel(id,ev.clientX,ev.clientY);
  };
 });
 b.addEventListener('click',e=>{if(e.shiftKey)e.stopImmediatePropagation()},true);
}
