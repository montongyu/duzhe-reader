const historyMap=new Map();
function history(b){if(!historyMap.has(b.id))historyMap.set(b.id,{past:[],future:[]});return historyMap.get(b.id)}
const snapshot=b=>JSON.stringify({nodes:b.nodes,edges:b.edges,direction:b.direction||'right'},(k,v)=>k==='draft'?undefined:v);
function checkpoint(b){
 let h=history(b);h.past.push(snapshot(b));h.future=[];
 while(h.past.length>24||h.past.length>1&&h.past.reduce((n,s)=>n+s.length,0)>12000000)h.past.shift();
}
function undo(b,redo=false){
 activeBoard?.finishCard();
 const h=history(b),[from,to]=redo?[h.future,h.past]:[h.past,h.future];
 if(!from.length)return toast(redo?'没有可重做的操作':'没有可撤销的操作');
 to.push(snapshot(b));Object.assign(b,JSON.parse(from.pop()));activeBoard?.draw();save();
}
function insert(data,point){
 let b=board();activeBoard?.finishCard();checkpoint(b);
 let n={id:uid(),x:point?.x??(36-b.x)/b.zoom,y:point?.y??(36-b.y)/b.zoom,text:data.text||'',src:data.src,note:data.note};
 if(data.image&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(data.image))n.image=data.image;
 if(!point)for(const a of [...b.nodes].sort((l,r)=>l.y-r.y)){
  if(n.x<a.x+(a.w||220)&&a.x<n.x+220&&n.y<a.y+(a.h||120)&&a.y<n.y+120)
   n.y=a.y+(a.h||120)+12;
 }
 b.nodes.push(n);activeBoard?.draw();save();return n;
}
function makeTree(b){checkpoint(b);arrange(b,b.direction);save()}
const cardBody=n=>[n.text,n.note&&noteText(n.note)].filter(Boolean).join('\n');
function citation(s){
 if(!s?.key)return '';
 const item=byKey(s.key);return (item?fileName(item):'附件已移除')+' · 第 '+((s.page||0)+1)+' 页';
}
function wirePath(style,x,y,u,v,horizontal=false){
 const m=(x+u)/2,k=(y+v)/2;
 const start='M'+x+','+y;
 if(style==='fish')return start+' H'+(u-42)+' L'+u+','+v;
 if(style==='line')return start+' L'+u+','+v;
 if(style==='elbow')return start+(!horizontal&&Math.abs(u-x)<180?' V'+k+' H'+u+' V'+v:' H'+m+' V'+v+' H'+u);
 return start+' C'+m+','+y+' '+m+','+v+' '+u+','+v;
}
async function writeExport(b,path,kind){
 let s;
 if(kind==='canvas'){
  s=JSON.stringify({nodes:b.nodes.map(n=>({id:n.id,type:'text',text:[cardBody(n),n.image?'![]('+n.image+')':'',citation(n.src)].filter(Boolean).join('\n\n'),x:Math.round(n.x),y:Math.round(n.y),width:n.w||220,height:n.h||200})),edges:b.edges.map(e=>({id:e.id,fromNode:e.from,toNode:e.to,label:e.text||''}))},null,2)
 }else if(kind==='svg'||kind==='png'||kind==='pdf'){
  const esc=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const cards=b.nodes.map(n=>({...n,lines:(cardBody(n)+'\n'+citation(n.src)).split('\n').flatMap(l=>l.match(/.{1,14}/gu)||[''])}));
  for(let n of cards)n.h=30+n.lines.length*21+(n.image?134:0);
  const x=Math.min(0,...cards.map(n=>n.x))-25,y=Math.min(0,...cards.map(n=>n.y))-25;
  const w=Math.ceil(Math.max(240,...cards.map(n=>n.x+(n.w||220)+35))-x),h=Math.ceil(Math.max(160,...cards.map(n=>n.y+n.h+25))-y);
  s='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="'+[x,y,w,h].join(' ')+'"><rect x="'+x+'" y="'+y+'" width="100%" height="100%" fill="#f1f1f1"/>';
  const lookup=new Map(cards.map(n=>[n.id,n]));
  for(const e of b.edges){
   let l=lookup.get(e.from),r=lookup.get(e.to);
   if(l&&r)s+='<path stroke="#909090" stroke-width="2" '+(e.style==='dash'?'stroke-dasharray="6 5"':'')+' fill="none" d="'+wirePath(e.style,l.x+(l.w||220)/2,l.y+30,r.x+(r.w||220)/2,r.y+30)+'"/><text x="'+((l.x+r.x)/2+((l.w||220)+(r.w||220))/4)+'" y="'+((l.y+r.y)/2+30)+'">'+esc(e.text||'')+'</text>';
  }
  for(const n of cards){
   s+='<g transform="translate('+n.x+' '+n.y+')"><rect width="'+(n.w||220)+'" height="'+n.h+'" rx="5" fill="white" stroke="'+(/^#[a-f0-9]{6}$/i.test(n.color)?n.color:'#cdcdcd')+'"/>';
   if(n.image&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(n.image))s+='<image x="8" y="6" width="206" height="130" href="'+n.image+'"/>';
   s+=n.lines.map((l,i)=>'<text font-size="14" font-family="Microsoft YaHei" x="11" y="'+(25+i*21+(n.image?134:0))+'">'+esc(l)+'</text>').join('')+'</g>';
  }
  s+='</svg>';
  if(kind==='png'||kind==='pdf'){
   if(w*h>24000000||Math.max(w,h)>12000)throw Error('画布过大，请改用 SVG');
   let img=el('img');img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);await img.decode();
   let c=el('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0);
   if(kind==='pdf')return IOUtils.write(path,imagePDF(c));
   return IOUtils.write(path,Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0)));
  }
 }else{
  s='# '+b.name+'\n\n'+b.nodes.map((n,i)=>'## '+(i+1)+' · '+citation(n.src)+'\n\n'+cardBody(n)+(n.image?'\n\n![]('+n.image+')':'')).join('\n\n');
 }
 await IOUtils.writeUTF8(path,s);
}
async function dropCard(dt,pt){
 const read=t=>dt.getData(t);
 let note=read('application/x-duzhe-note'),anns=read('zotero/annotation'),items=read('zotero/item'),text=read('text/plain');
 if(note){
  const n=entries().find(n=>n.id===note);if(n)return insert({text:n.quote,note,src:n.src},pt);
 }
 if(anns){
  for(const a of JSON.parse(anns)){
   const att=Z.Items.get(+a.attachmentItemID)||current();if(!att)continue;
   let ann=a.id||a.key,original=ann&&byKey(ann);
   let image=a.image;
   if(!image&&original?.annotationType==='image')image=(await Z.Annotations.toJSON(original)).image;
   insert({text:[a.text,a.comment].filter(Boolean).join('\n'),image,src:{key:att.key,ann,page:a.position?.pageIndex??page(),rect:a.position?.rects?.[0]}},pt);
   pt={x:pt.x,y:pt.y+165};
  }return;
 }
 if(items){
  for(let id of items.split(',')){
   let a=Z.Items.get(+id);if(!a)continue;
   const file=a.isRegularItem()?await a.getBestAttachment():a;
   insert({text:label(a),src:isPDF(file)?{key:file.key,page:0}:null},pt);pt.y+=130;
  }return;
 }
 const f=dt.files?.[0];
 if(f&&/image\/(png|jpeg|webp)/.test(f.type)){
  if(f.size>6e6)throw Error('单张图片请控制在 6 MB 以内');
  const r=new FileReader();r.onload=()=>insert({image:r.result},pt);r.readAsDataURL(f);return;
 }
 if(text)insert({text},pt);
}
function capture(copy=false){
 const r=reader(),fr=frame(r);if(!fr)return toast('请先打开 PDF');
 const over=el('div',document.documentElement,'dz-layer');
 over.style.cssText='pointer-events:auto;cursor:crosshair;background:#1231;z-index:6000';
 const rect=el('div',over);rect.style.cssText='position:absolute;border:2px solid #4085ea;background:#428afa24';
 function stop(){over.remove();window.removeEventListener('keydown',exit,true)}
 function exit(e){if(e.key==='Escape')stop()}
 window.addEventListener('keydown',exit,true);cleanup.push(stop);
 let x,y;
 drag(over,(u,v)=>Object.assign(rect.style,{left:Math.min(x,x+u)+'px',top:Math.min(y,y+v)+'px',width:Math.abs(u)+'px',height:Math.abs(v)+'px'}),guard(async()=>{
  if(!over.isConnected)return;let b=rect.getBoundingClientRect();stop();if(b.width<8||b.height<8)return;
  const viewer=pdf(r)?.pdfViewer,seq=generation;
  if(!viewer)return;
  const start=()=>[viewer.container.scrollLeft,viewer.container.scrollTop,viewer.currentScale,viewer.container.clientWidth,viewer.container.clientHeight,r._iframe.getBoundingClientRect().x].join(',');
  const before=start();let found;
  for(let tries=0;tries<20;tries++){
   if(seq!==generation||r!==reader()||before!==start())return toast('页面已移动，请重新框选');
   found=grab(b,r,fr,copy===true);if(found)break;
   await later(75);
  }
  if(copy===true&&found){copyScreenshot(found.image);toast("已复制截图");return}
  if(found)activeBoard?.center(found);
  toast(found?'截图已添加':'请在同一页内框选',!found);
 }),e=>{x=e.clientX;y=e.clientY});
}
function canvas(p){
 const b=board();
 for(const n of b.nodes)if(typeof n.draft==='string'){n.text=n.draft;delete n.draft}
 let first=null,selected=new Set(),hidden=new Set(),draft;
 function finishCard(){
  if(!draft)return;
  const {n,field}=draft;draft=null;delete n.draft;
  if(b.nodes.includes(n)&&n.text!==field.value){checkpoint(b);n.text=field.value;save()}
 }
 cleanup.push(finishCard);
 function tree(direction){
  checkpoint(b);b.direction=direction;
  arrange(b,direction,n=>node(n)?.offsetHeight||n.h||135);draw();fit();
 }
 function focusNode(n){
  selected=new Set([n.id]);draw();center(n);stage.focus();
 }
 function branch(n,sibling){
  const text=prompt(sibling?'同级主题':'子主题');if(!text?.trim())return;
  const p=sibling?forest(b).parents.get(n.id):n;
  const child=insert({text:text.trim()});
  if(p){p.fold=false;b.edges.push({from:p.id,to:child.id,id:uid()})}
  arrange(b,b.direction);focusNode(child);
 }
 function topics(m,n){
  if(n){
   m.add('新建子主题…',()=>branch(n,false)).setAttribute('acceltext','Tab');
   m.add('新建同级主题…',()=>branch(n,true)).setAttribute('acceltext','Enter');
   m.group('主题图标',g=>{for(const symbol of ['','★','✓','?','!','◆','⚑'])g.add(symbol||'无',()=>{checkpoint(b);n.symbol=symbol;draw()},(n.symbol||'')===symbol)});
  }
  m.group('思维导图',g=>{
   for(const [dir,l] of [['right','向右展开'],['left','向左展开'],['down','向下展开'],['up','向上展开'],['both','双侧展开'],['fish','鱼骨图']])g.add(l,()=>tree(dir));
   g.add('简洁文字分支',()=>{b.simple=!b.simple;draw()},!!b.simple);
   g.group('按层级着色',sub=>{for(const [code,name] of [['ocean','海蓝'],['autumn','秋日'],['','清除颜色']])sub.add(name,()=>{themeTree(b,code);draw()})});
   g.add('展开所有分支',()=>{checkpoint(b);b.nodes.forEach(n=>n.fold=false);draw();fit()});
   g.add('大纲视图',()=>{
    const pane=el('div',stage,'dz-outline dz-scroll');
    const close=()=>{pane.remove();stage.focus()};
    icon(pane,'cross','关闭大纲',close).focus();
    pane.onkeydown=e=>{if(e.key==='Escape')close()};
    for(const v of forest(b).list){
     const a=v.node,name=[a.symbol,cardBody(a),citation(a.src)].filter(Boolean).join(' · ')||'图片';
     const item=button(pane,name,()=>{close();if(hidden.has(a.id))b.nodes.forEach(n=>n.fold=false);focusNode(a)},name,'item');
     item.style.paddingLeft=(Math.min(v.depth,12)*15+8)+'px';
    }
   });
   g.add('导出大纲…',async()=>{const path=await pick('导出大纲','md',b.name+'.md');if(path)await IOUtils.writeUTF8(path,outline(b))});
  });
 }
 function batch(op,point,target,destination){
  finishCard();const ids=target&&!selected.has(target.id)?new Set([target.id]):selected;
  const nodes=b.nodes.filter(n=>ids.has(n.id)&&!hidden.has(n.id));
  const chosen=new Set(nodes.map(n=>n.id));
  if(op==='paste'){
   const fresh=pasteCards(b,boardClipboard,point);
   if(!fresh.length)return;selected=new Set(fresh.map(n=>n.id));draw();if(!point)center(fresh[0]);return;
  }
  if(!nodes.length)return;
  if(op==='copy'){boardClipboard=collectCards(b,chosen);toast('已复制 '+nodes.length+' 张卡片');return}
  if(op==='move'){
   const fresh=pasteCards(destination,collectCards(b,chosen),{x:20,y:Math.max(0,...destination.nodes.map(n=>n.y+(n.h||120)+40))});
   if(!fresh.length)return;
   for(let i=0;i<nodes.length;i++)linkPair('c'+nodes[i].id,'c'+fresh[i].id);
   toast('已在目标画布创建关联副本');return;
  }
  checkpoint(b);
  if(op==='remove'){
   b.nodes=b.nodes.filter(n=>!chosen.has(n.id));b.edges=b.edges.filter(e=>!chosen.has(e.from)&&!chosen.has(e.to));selected.clear();
  }else alignCards(nodes,op[0],op.length>1,n=>node(n)?.offsetHeight||120);
  draw();save();
 }
 function batchChoices(m,point,target){
  m.group('卡片与绘图',g=>{
   for(const [key,name] of [['copy','复制所选'],['paste','粘贴卡片'],['remove','移除所选'],['x','左对齐'],['y','顶对齐'],['xe','水平等距'],['ye','垂直等距']])g.add(name,()=>batch(key,point,target));
   if(state.boards.length>1)g.group('关联复制到',sub=>{for(const v of state.boards)if(v!==b)sub.add(v.name,()=>batch('move',point,target,v))});
   g.line();
   g.add('手绘一笔',()=>sketch(stage,point));
   for(const [shape,label] of [['round','圆角主题'],['section','虚线分区'],['arrow','箭头']])g.add(label,()=>{
    const n=insert({text:shape==='arrow'?'➜':label},point);
    n.shape=shape;if(shape==='section'){n.w=480;n.h=320;b.nodes.unshift(b.nodes.pop())}draw();
   });
   g.add('对齐辅助线',()=>{b.guides=!b.guides;save()},!!b.guides);
  });
 }
 function choices({add,line,group},point,target){
  batchChoices({group},point,target);
  add('新建卡片…',()=>{const text=prompt('卡片内容');if(text){const n=insert({text},point);if(!point)center(n)}});
  if(current()&&!(mode==='board'&&state.full)){
   add('摘录选中文字',()=>{const s=selection();if(s)center(insert(s));else toast('未选择文字')});
   add('区域截图',capture);
  }
  add('查找卡片…',()=>{
   const term=prompt('内容、分组或来源',b.query||'');if(!term)return;
   const hits=b.nodes.filter(n=>[cardBody(n),citation(n.src),n.group].join(' ').toLowerCase().includes(term.toLowerCase()));
   if(!hits.length)return toast('没有匹配的卡片');
   b.hit=b.query===term?(b.hit+1)%hits.length:0;b.query=term;
   const n=hits[b.hit];if(hidden.has(n.id))b.nodes.forEach(a=>a.fold=false);
   selected=new Set([n.id]);draw();center(n);toast((b.hit+1)+' / '+hits.length);
  });
  add('对齐到网格',()=>{b.snap=!b.snap;save()},!!b.snap);
  add('显示点阵',()=>{b.dots=!b.dots;update()},!!b.dots);
  add('显示完整来源',()=>{b.sources=!b.sources;draw()},!!b.sources);
  group('缩略图',g=>{
   for(const [v,label] of [[false,'隐藏'],[true,'始终显示'],['auto','超出窗口时显示']])
    g.add(label,()=>{b.map=v;update()},(b.map||false)===v);
  });
  topics({add,line,group},target);
  add('分组…',()=>{
   let nodes=b.nodes.filter(n=>selected.has(n.id));
   if(nodes.length<2)return toast('请先选中至少两张卡片');
   const name=prompt('分组名称',nodes[0].group||'研究分组');
   if(name===null)return;checkpoint(b);nodes.forEach(n=>n.group=name.trim());selected.clear();draw();
  });
  line();
  add('撤销',()=>undo(b)).disabled=!history(b).past.length;
  add('重做',()=>undo(b,true)).disabled=!history(b).future.length;
  add('适合窗口',fit);
  group('缩放 · '+Math.round(b.zoom*100)+'%',m=>{
   m.add('放大',()=>zoom(1.2));m.add('缩小',()=>zoom(.84));m.add('实际大小',()=>zoom(1/b.zoom));
  });
  if(mode==='board')add(state.full?'还原分屏':'展开画布',()=>{state.full=!state.full;render()});
  line();
  group(b.name,m=>{
   for(const v of state.boards)m.add(v.name,()=>{state.board=v.id;render()},v.id===b.id);
   m.line();
   m.add('新建画布…',()=>{const name=prompt('新画布名称','研究画布 '+(state.boards.length+1));if(name?.trim()){const v=newBoard(name.trim());state.boards.push(v);state.board=v.id;render()}});
   boardManager(m,b);
   m.add('重命名…',()=>{const name=prompt('画布名称',b.name);if(name?.trim()){b.name=name.trim();render()}});
  });
  group('导出画布',m=>{
   for(const [kind,label] of [['md','Markdown'],['canvas','JSON Canvas'],['svg','SVG'],['png','PNG'],['pdf','PDF']]){
    m.add(label+'…',async()=>{const path=await pick('导出画布',kind,b.name+'.'+kind);
     if(path){await writeExport(b,path,kind);toast('画布已导出')}});
   }
  });
 }
 const stage=el('div',p,'dz-stage'),world=el('div',stage,'dz-world');
 stage.oncontextmenu=e=>{
  if(e.target.closest('textarea,input')||e.target.closest('.body')&&window.getSelection()?.toString())return;
  const point=pt(e),card=e.target.closest('.dz-node'),n=b.nodes.find(n=>node(n)===card);
  popupMenu(stage,pop=>{const m=menuBuilder(pop);if(n)cardStyle(m,b,n,draw);choices(m,point,n)},e);
 };
 stage.tabIndex=0;stage.setAttribute('aria-label',b.name);
 stage.onkeydown=e=>{
  if(e.target!==stage||window.getSelection()?.toString())return;
  const op=e.key==='Delete'?'remove':e.ctrlKey?({c:'copy',v:'paste'})[e.key.toLowerCase()]:null;
  if(op){e.preventDefault();e.stopPropagation();batch(op);return}
  const sel=selected.size===1&&b.nodes.find(n=>selected.has(n.id));
  if(sel&&['Tab','Enter'].includes(e.key)&&!e.shiftKey){
   e.preventDefault();e.stopPropagation();branch(sel,e.key==='Enter');return;
  }
  if(e.ctrlKey&&['z','y'].includes(e.key.toLowerCase())){e.stopPropagation();e.preventDefault();undo(b,e.shiftKey||e.key.toLowerCase()==='y')}
  if(e.key==='Escape'){first=null;selected.clear();draw()}
 };
 const map=new Map(),node=n=>map.get(n.id);
 let frameID;
 function redrawLines(){
  if(frameID)return;
  frameID=requestAnimationFrame(()=>{frameID=null;if(stage.isConnected){wires();paint()}});
 }
 cleanup.push(()=>{if(frameID)cancelAnimationFrame(frameID)});
 const paint=overview(stage,b,n=>!hidden.has(n.id));
 function update(){
  stage.classList.toggle('dots',!!b.dots);
  if(b.dots){
   const step=24*b.zoom*2**Math.max(0,Math.ceil(Math.log2(.55/b.zoom)));
   stage.style.backgroundSize=step+'px '+step+'px';
   stage.style.backgroundPosition=b.x+'px '+b.y+'px';
  }
  paint();
  world.style.transform='translate('+b.x+'px,'+b.y+'px) scale('+b.zoom+')';
  
  save();
 }
 function center(n){b.x=stage.clientWidth/2-(n.x+(n.w||220)/2)*b.zoom;b.y=stage.clientHeight/2-(n.y+(node(n)?.offsetHeight||140)/2)*b.zoom;update()}
 function fit(){
  if(!stage.clientWidth||!stage.clientHeight)return;
  if(!b.nodes.length){Object.assign(b,{x:24,y:24,zoom:1});update();return}
  const visible=b.nodes.filter(n=>!hidden.has(n.id));if(!visible.length)return;
  const left=Math.min(...visible.map(n=>n.x)),top=Math.min(...visible.map(n=>n.y));
  const right=Math.max(...visible.map(n=>n.x+(n.w||220))),bottom=Math.max(...visible.map(n=>n.y+(node(n)?.offsetHeight||170)));
  b.zoom=clamp(Math.min((stage.clientWidth-42)/(right-left),(stage.clientHeight-64)/(bottom-top)),.08,1.15);
  b.x=20-left*b.zoom;b.y=22-top*b.zoom;update();
 }
 function zoom(f,x=stage.clientWidth/2,y=stage.clientHeight/2){
  const v=clamp(b.zoom*f,.08,3.5),r=v/b.zoom;b.x=x-(x-b.x)*r;b.y=y-(y-b.y)*r;b.zoom=v;update();
 }
 function pt(e){const r=stage.getBoundingClientRect();return {x:(e.clientX-r.x-b.x)/b.zoom,y:(e.clientY-r.y-b.y)/b.zoom}}
 stage.onwheel=e=>{const sc=e.target.closest('.body,textarea,.dz-outline,.dz-node.fixed');if(sc&&sc.scrollHeight>sc.clientHeight&&!e.ctrlKey)return;e.preventDefault();let r=stage.getBoundingClientRect();zoom(e.deltaY>0?.9:1.11,e.clientX-r.x,e.clientY-r.y)};
 let bx,by,rect;
 drag(stage,(x,y,e)=>{
  if(!rect){b.x=bx+x;b.y=by+y;update();return}
  const q=pt(e),left=Math.min(bx,q.x),top=Math.min(by,q.y),right=Math.max(bx,q.x),bottom=Math.max(by,q.y);
  Object.assign(rect.style,{left:(b.x+left*b.zoom)+'px',top:(b.y+top*b.zoom)+'px',width:Math.abs(x)+'px',height:Math.abs(y)+'px'});
  selected.clear();
  for(const n of b.nodes){
   const c=node(n);if(!c)continue;
   const hit=n.x<=right&&n.y<=bottom&&n.x+c.offsetWidth>=left&&n.y+c.offsetHeight>=top;
   if(hit)selected.add(n.id);c.classList.toggle('focused',hit);
  }
  redrawLines();
 },()=>{if(rect)redrawLines();rect?.remove();rect=null;save()},e=>{
  if(e.target!==stage)return false;stage.focus();bx=b.x;by=b.y;
  if(!e.shiftKey&&selected.size){selected.clear();for(const c of map.values())c.classList.remove('focused');redrawLines()}
  if(e.shiftKey){const q=pt(e);bx=q.x;by=q.y;rect=el('div',stage,'dz-marquee')}
 });
 stage.ondblclick=e=>{if(e.target===stage){let text=prompt('卡片内容');if(text)insert({text},pt(e))}};
 stage.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'};
 stage.ondrop=guard(e=>{e.preventDefault();e.stopPropagation();return dropCard(e.dataTransfer,pt(e))});
 function wires(){
  const svg=world.firstChild;svg.replaceChildren();
  const lookup=new Map(b.nodes.map(n=>[n.id,n])),heights=new Map(b.nodes.map(n=>[n.id,node(n)?.offsetHeight||70]));
  const roots=b.direction==='fish'?new Set(forest(b).list.filter(v=>!v.parent).map(v=>v.node.id)):null;
  for(const edge of b.edges){
   if(hidden.has(edge.from)||hidden.has(edge.to))continue;
   const a=lookup.get(edge.from),d=lookup.get(edge.to);if(!a||!d)continue;
   const left=a.x+(a.w||220)/2,right=d.x+(d.w||220)/2;
   const horizontal=b.simple&&Math.abs(right-left)>=((a.w||220)+(d.w||220))/2;
   const side=Math.sign(right-left);
   const x=horizontal?left+side*(a.w||220)/2:left,u=horizontal?right-side*(d.w||220)/2:right,m=(x+u)/2;
   const anchor=n=>n.y+heights.get(n.id)*(horizontal&&node(n)?.classList.contains('simple')?1:.5);
   const y=anchor(a),v=anchor(d);
   const path=document.createElementNS('http://www.w3.org/2000/svg','path');
   path.setAttribute('d',wirePath(roots?.has(a.id)?'fish':edge.style,x,y,u,v,horizontal));svg.append(path);
   const focus=selected.size||first;
   const near=selected.has(a.id)||selected.has(d.id)||first===a.id||first===d.id;
   if(focus)path.classList.add(near?'near':'far');
   if(edge.style==='dash')path.style.strokeDasharray='6 5';
   path.oncontextmenu=e=>{e.stopPropagation();popupMenu(stage,pop=>{
    for(const [v,label] of [['curve','曲线'],['line','直线'],['elbow','直角折线'],['dash','虚线']])menuBuilder(pop).add(label,()=>{checkpoint(b);edge.style=v;wires();save()},(edge.style||'curve')===v);
   },e)};
   const txt=document.createElementNS(path.namespaceURI,'text');txt.setAttribute('x',m);txt.setAttribute('y',(y+v)/2-4);txt.setAttribute('fill','var(--fill-secondary)');txt.setAttribute('text-anchor','middle');txt.textContent=(u<x?'◀ ':'')+(edge.text||'')+(u>=x?' ▶':'');svg.append(txt);
   if(focus&&!near)txt.style.opacity='.35';
   if(b.simple)txt.textContent=edge.text||'';
   path.onclick=txt.onclick=()=>{let l=prompt('连线说明，输入 - 删除连线',edge.text||'');if(l!==null){checkpoint(b);if(l==='-')b.edges=b.edges.filter(t=>t!==edge);else edge.text=l;wires();save()}};
  }
 }
 function draw(){
  finishCard();hidden.clear();
  const children=new Map();
  const branches=new Set(b.edges.map(e=>e.to));
  for(const e of b.edges){if(!children.has(e.from))children.set(e.from,[]);children.get(e.from).push(e.to)}
  for(const root of b.nodes.filter(t=>t.fold)){
   if(hidden.has(root.id))continue;
   const todo=[root.id],seen=new Set(todo);
   while(todo.length){
    let id=todo.pop();
    for(const child of children.get(id)||[])if(!seen.has(child)){
     seen.add(child);hidden.add(child);todo.push(child);
    }
   }
  }
  map.clear();world.replaceChildren(document.createElementNS('http://www.w3.org/2000/svg','svg'));
  for(const n of b.nodes){
   if(hidden.has(n.id))continue;
   const card=el('div',world,'dz-card dz-node'),head=row(card);
   const size=()=>{card.style.width=(n.w||220)+'px';card.style.height=n.h?n.h+'px':'auto';card.classList.toggle('fixed',!!n.h)};size();
   head.classList.add('dz-grip');
   card.classList.toggle('simple',!!b.simple&&branches.has(n.id)&&!n.image&&!n.shape);
   if(n.shape)card.dataset.shape=n.shape;
   if(n.color)card.style.borderTop='3px solid '+n.color;
   const handle=el('div',card,'dz-resizer');let w,h;
   drag(handle,(x,y)=>{n.w=clamp(w+x/b.zoom,200,1200);n.h=clamp(h+y/b.zoom,94,1400);size();redrawLines()},update,()=>{checkpoint(b);w=card.offsetWidth;h=card.offsetHeight});
   map.set(n.id,card);card.classList.toggle('focused',n.id===first||selected.has(n.id));
   const move=()=>{card.style.left=n.x+'px';card.style.top=n.y+'px'};move();
   if(n.group&&n.src?.key)el('div',card,'dz-caption',n.group)
   if(n.src?.key)itemGlyph(head,'item-type/attachment-pdf').title=citation(n.src);
   const grip=el('span',head,'dz-grow',n.src?.key&&b.sources?citation(n.src):n.src?.key?'':n.group||'');
   if(n.symbol)grip.textContent=n.symbol+' '+grip.textContent;
   grip.title=citation(n.src)||grip.textContent;
   if(!grip.textContent&&!n.src?.key)head.classList.add('plain');
   if(n.src?.key)icon(head,'show-item','定位到来源',async()=>{if(state.full&&mode==='board'){state.full=false;render()}await jump(n.src)}).classList.add('dz-source');
   if(children.has(n.id))icon(head,n.fold?'plus':'minus','折叠或展开分支',()=>{checkpoint(b);n.fold=!n.fold;draw()});
   icon(head,first===n.id?'unlink':'link',first===n.id?'取消连线':'连线',()=>{
    if(first&&first!==n.id&&b.nodes.some(t=>t.id===first)&&!b.edges.some(t=>t.from===first&&t.to===n.id)){
     checkpoint(b);b.edges.push({id:uid(),from:first,to:n.id});first=null
    }else first=first?null:n.id;
    draw();
   });
   icon(head,'edit','编辑',()=>{
    if(draft?.n===n){draft.field.focus();return}
    if(draft){finishCard();draw();activeBoard.node(n)?.querySelector('[aria-label="编辑"]')?.click();return}
    const t=input(card,'卡片文字',n.text,true);draft={n,field:t};t.focus();
    t.oninput=()=>{n.draft=t.value;save()};
    const fmt=icon(head,'options','格式',()=>popupMenu(fmt,pop=>formatTools(menuBuilder(pop),t)));
    t.onkeydown=e=>{if(e.key==='Escape'){delete n.draft;draft=null;draw()}else if(e.ctrlKey&&e.key==='Enter')draw()};
    const a=row(card);button(a,'保存',draw,'保存','line');button(a,'取消',()=>{delete n.draft;draft=null;draw()})
   });
   icon(head,'cross','移除',()=>{checkpoint(b);b.nodes=b.nodes.filter(t=>t!==n);b.edges=b.edges.filter(t=>t.from!==n.id&&t.to!==n.id);first=null;draw()});
   if(n.image){const im=el('img',card);im.loading='lazy';im.decoding='async';im.onload=redrawLines;im.src=n.image}
   if(cardBody(n))formatted(el('div',card,'body'),cardBody(n));
   if(n.src?.key){
    card.ondblclick=guard(e=>{if(!e.target.closest('button,textarea'))card.querySelector('.dz-source').click()});
   }
   let target,reparent,group;
   let guide;
   function finishMove(){
    guide?.remove();guide=null;
    if(target&&changeParent(b,n,target))treeAfterMove();
    else if(reparent){if(target)toast('不能连接到自己的子主题');draw()}
    else update();
   }
   function treeAfterMove(){arrange(b,b.direction);focusNode(n)}
   drag(head,(dx,dy,e)=>{
    if(reparent){
     const point=pt(e);
     if(target)node(target)?.classList.remove('focused');
     target=b.nodes.find(a=>a!==n&&node(a)&&point.x>=a.x&&point.x<=a.x+node(a).offsetWidth&&point.y>=a.y&&point.y<=a.y+node(a).offsetHeight);
     if(target)node(target).classList.add('focused');return;
    }
    if(dx||dy){if(!group.started)checkpoint(b);group.started=true}
    if(b.guides&&group.length===1){
     const left=group[0][1]+dx/b.zoom;
     const near=b.nodes.find(a=>a!==n&&node(a)&&Math.abs(a.x-left)<6/b.zoom);
     if(near){
      guide??=el('div',stage,'dz-guide');guide.style.left=(b.x+near.x*b.zoom)+'px';
      dx=(near.x-group[0][1])*b.zoom;
     }else{guide?.remove();guide=null}
    }
    for(const [t,px,py] of group){const round=v=>b.snap?Math.round(v/12)*12:v;t.x=round(px+dx/b.zoom);t.y=round(py+dy/b.zoom);node(t).style.left=t.x+'px';node(t).style.top=t.y+'px'}redrawLines()},finishMove,e=>{
    if(e.target.closest('button'))return false;
    if(e.ctrlKey){if(selected.has(n.id))selected.delete(n.id);else selected.add(n.id);card.classList.toggle('focused',selected.has(n.id));redrawLines();return false}
    stage.focus();reparent=e.altKey;target=null;
    if(!selected.has(n.id)){selected=new Set([n.id]);for(const c of map.values())c.classList.toggle('focused',c===card);redrawLines()}
    group=b.nodes.filter(t=>!hidden.has(t.id)&&(t===n||!e.shiftKey&&(n.group&&t.group===n.group||selected.has(n.id)&&selected.has(t.id)))).map(t=>[t,t.x,t.y]);
   });
  }
  wires();update();
 }
 activeBoard={update,finishCard,choices,draw,fit,stage,node,center,zoom,drop:dropCard};draw();
}

function grab(b,r=reader(),fr=frame(r),raw=false){
  if(!fr||!r?._iframe)return;
  const out=r._iframe.getBoundingClientRect(),inner=fr.getBoundingClientRect();
  let app=pdf(r);if(!app?.pdfViewer?._pages)return;
  for(const pg of app.pdfViewer._pages.map((view,index)=>({view,id:index+1}))){
   const cv=pg.view.div?.querySelector('canvas')||pg.view.canvas;
   if(!cv?.isConnected||!cv.width||!cv.height||cv.hidden||pg.view.renderingState===1)continue;
   const cr=cv.getBoundingClientRect();if(!cr.width||!cr.height)continue;
   let xx=b.x-out.x-inner.x-cr.x,yy=b.y-out.y-inner.y-cr.y;
   if(xx<0||yy<0||xx+b.width>cr.width+2||yy+b.height>cr.height+2)continue;
   let c=el('canvas'),s=cv.width/cr.width;c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);
   c.getContext('2d').drawImage(cv,xx*s,yy*s,c.width,c.height,0,0,c.width,c.height);
   const shot={image:c.toDataURL('image/png'),src:{key:r._item.key,page:pg.id-1}};return raw?shot:insert(shot);

  }

}
