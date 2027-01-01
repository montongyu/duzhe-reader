function linkPair(a,b){
 if(a===b)return;
 const links=state.links??=[];
 if(!links.some(([x,y])=>x===a&&y===b))links.push([a,b]);
 save();
}
async function network(){
 const nodes=new Map(),links=[];
 for(const f of await allPDF())nodes.set('p'+f.key,{name:'文献 · '+fileName(f),src:{key:f.key,page:state.docs[f.key]?.page||0}});
 for(const n of await noteIndex()){
  const id='n'+n.id;
  nodes.set(id,{name:'笔记 · '+[n.text,n.quote,(n.layout||n).tags,citation(n.src)].filter(Boolean).join(' '),src:n.src,n});
  links.push([id,'p'+n.src.key]);
 }
 for(const b of state.boards){
  for(const n of b.nodes){
   const id='c'+n.id;
   nodes.set(id,{name:b.name+' · '+(cardBody(n)||citation(n.src)||'图片'),b,n});
   if(n.note)links.push([id,'n'+n.note]);
   if(n.src?.key)links.push([id,'p'+n.src.key]);
  }
  for(const e of b.edges)links.push(['c'+e.from,'c'+e.to]);
 }
 return {nodes,links};
}
function relationPlot(area,nodes,from,related,links,open,focus){
 const plot=el('div',area,'dz-graph'),world=el('div',plot,'dz-network');
 const pts=new Map(),wires=[],width=146,gap=49;
 const neighbours=Array.from(related).slice(0,18);
 const second=new Map();
 for(const [x,y] of links){
  if(second.size>=18)break;
  for(const [a,b] of [[x,y],[y,x]])if(neighbours.includes(a)&&nodes.has(b)&&b!==from&&!related.has(b))second.set(b,a);
 }
 const rows=Math.max(neighbours.length,second.size,1);
 let x=12,y=10,scale=1;
 function position(){
  world.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';
  for(const v of pts.values()){v.b.style.left=v.x+'px';v.b.style.top=v.y+'px'}
  for(const [edge,a,b] of wires){
   const left=a.x<b.x?a:b,right=left===a?b:a;
   edge.setAttribute('d',wirePath('curve',left.x+width,left.y+16,right.x,right.y+16));
  }
 }
 function fit(all=false){
  scale=clamp(Math.min((plot.clientWidth-20)/(second.size?524:335),(plot.clientHeight-16)/(gap*rows-17)),all ? .12 : .74,1.1);
  x=Math.max(10,(plot.clientWidth-(second.size?524:335)*scale)/2);y=(plot.clientHeight-(gap*rows-17)*scale)/2;
  position();
 }
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');world.append(svg);
 function select(k){
  for(const [id,v] of pts)v.b.setAttribute('aria-pressed',String(id===k));
  for(const [line,a,b] of wires)line.classList.toggle('near',a===pts.get(k)||b===pts.get(k));
 }
 function node(k,col,row){
  const title=nodes.get(k).name;
  let moved=false,sx,sy;
  const dot=button(world,'',()=>{if(!moved)select(k);moved=false},title,'dz-rel');
  dot.dataset.key=k;
  itemGlyph(dot,k[0]==='p'?'item-type/attachment-pdf':k[0]==='n'?'item-type/note':'collection');
  el('span',dot,'dz-ws-name',title.slice(title.indexOf(' · ')+3));
  const v={x:col*189,y:row*gap,b:dot};pts.set(k,v);
  drag(dot,(dx,dy)=>{
   if(!moved&&Math.hypot(dx,dy)<4)return;
   moved=true;v.x=sx+dx/scale;v.y=sy+dy/scale;position();
  },()=>{},()=>{moved=false;select(k);dot.focus({preventScroll:true});sx=v.x;sy=v.y});
  dot.ondblclick=guard(()=>open(k));
  dot.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();guard(open)(k)}};
  dot.oncontextmenu=e=>popupMenu(dot,pop=>{
   const m=menuBuilder(pop);m.add('打开来源',()=>open(k));m.add('以此为中心',()=>focus(k));
  },e);
 }
 node(from,0,(rows-1)/2);
 neighbours.forEach((k,i)=>node(k,1,(rows-neighbours.length)/2+i));
 Array.from(second.keys()).sort((a,b)=>neighbours.indexOf(second.get(a))-neighbours.indexOf(second.get(b))).forEach((k,i)=>node(k,2,(rows-second.size)/2+i));
 for(const [a,b] of links){
  if(!pts.has(a)||!pts.has(b)||a===b)continue;
  const edge=document.createElementNS(svg.namespaceURI,'path');svg.append(edge);wires.push([edge,pts.get(a),pts.get(b)]);
 }
 select(from);fit();
 let sx,sy;
 drag(plot,(dx,dy)=>{x=sx+dx;y=sy+dy;position()},()=>{},e=>{if(e.target.closest('button'))return false;sx=x;sy=y});
 plot.ondblclick=e=>{if(!e.target.closest('button'))fit(true)};
 plot.onwheel=e=>{
  e.preventDefault();const r=plot.getBoundingClientRect(),a=e.clientX-r.left,b=e.clientY-r.top;
  const next=clamp(scale*(e.deltaY>0?.89:1.12),.24,2.4);
  x=a-(a-x)*next/scale;y=b-(b-y)*next/scale;scale=next;position();
 };
 plot.oncontextmenu=e=>{if(!e.target.closest('button'))popupMenu(plot,pop=>menuBuilder(pop).add('适合窗口',()=>fit(true)),e)};
}
async function showGraph(id){
 render('space');
 const panel=box.firstChild;panel.replaceChildren();
 const top=toolbar(panel),field=searchBox(top,'搜索文献、笔记或卡片');
 icon(top,'cross','关闭关系图',()=>render('space'));
 const area=el('div',panel,'dz-scroll');
 const {nodes,links}=await network();
 if(!panel.isConnected)return;
 let from=id||'p'+current()?.key,limit=60;
 if(!nodes.has(from))from=nodes.keys().next().value;
 function focus(k){from=k;field.value='';limit=60;area.scrollTop=0;draw()}
 async function open(k){
  const item=nodes.get(k);if(!item)return;
  if(item.b){
   state.board=item.b.id;render('board');
   if(!activeBoard.node(item.n)){item.b.nodes.forEach(n=>n.fold=false);activeBoard.draw()}
   activeBoard.center(item.n);activeBoard.node(item.n)?.classList.add('focused');return;
  }
  if(item.n)(item.n.layout||item.n).fold=false;
  await jump(item.src);if(item.n?.markdown){docInfo(byKey(item.src.key)).markdown=item.n.id;render('editor')}else render(item.n?'margin':'');
 }
 let folded=false;
 function draw(){
  area.replaceChildren();if(!from){el('div',area,'dz-blank','暂无可关联的条目');return}
  const center=nodes.get(from);
  const all=[...links,...(state.links||[])];
  const related=new Set();
  for(const [x,y] of all)if(x===from||y===from){const other=x===from?y:x;if(nodes.has(other))related.add(other)}
  const query=field.value.trim().toLowerCase();
  if(!query&&related.size)relationPlot(area,nodes,from,related,all,open,focus);
  const title=row(area,'dz-entry');button(title,center.name,()=>open(from),center.name,'item');
  const linked=all.filter(([x,y])=>x===from||y===from);
  function entry(k,dir,link){
   const other=nodes.get(k);if(!other)return;
   const h=row(area,'dz-entry');
   button(h,dir+other.name,()=>focus(k),other.name,'item');
   icon(h,'show-item','打开来源',()=>open(k));
   if(link&&state.links?.includes(link))icon(h,'unlink','取消关联',()=>{state.links=state.links.filter(l=>l!==link);save();draw()});
   if(!link&&!linked.some(([x,y])=>x===from&&y===k))icon(h,'link','关联到当前条目',()=>{linkPair(from,k);focus(from)});
  }
  if(!query&&linked.length){
   const toggle=button(area,'关联条目 ('+linked.length+')',()=>{folded=!folded;draw()},'展开或收起关联条目','dz-disclose');
   toggle.setAttribute('aria-expanded',String(!folded));
  }
  if(!query&&!folded)for(const link of linked){
   const [x,y]=link;entry(x===from?y:x,x===from?'→ ':'← ',link);
  }
  if(!query&&linked.length)return;
  let count=0;
  for(const [k,v] of nodes)if(k!==from&&(query?v.name.toLowerCase().includes(query):!related.has(k))){
   if(++count>limit){button(area,'更多…',()=>{limit+=60;draw()});break}
   entry(k,'');
  }
  if(query&&!count)el('div',area,'dz-blank','没有匹配的条目');
 }
 field.oninput=()=>{limit=60;draw()};draw();
}
