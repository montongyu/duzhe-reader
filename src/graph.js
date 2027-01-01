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
async function showGraph(id){
 render('space');
 const panel=box.firstChild;panel.replaceChildren();
 const top=row(panel,'dz-tools'),field=input(top,'搜索文献、笔记或卡片');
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
 function draw(){
  area.replaceChildren();if(!from)return;
  const center=nodes.get(from);
  const all=[...links,...(state.links||[])];
  const related=new Set();
  for(const [x,y] of all)if(x===from||y===from){const other=x===from?y:x;if(nodes.has(other))related.add(other)}
  const query=field.value.trim().toLowerCase();
  if(!query&&related.size){
   const plot=el('div',area,'dz-graph');
   const visible=Array.from(related).slice(0,6);
   visible.forEach((k,i)=>{
    const angle=2*Math.PI*i/visible.length;
    const edge=el('span',plot);edge.style.transform='rotate('+angle+'rad)';
    const name=nodes.get(k).name;
    const dot=button(plot,name,()=>focus(k),name);
    dot.style.left=50+34*Math.cos(angle)+'%';dot.style.top=50+36*Math.sin(angle)+'%';
   });
   const dot=button(plot,center.name,()=>open(from),center.name);dot.setAttribute('aria-pressed','true');
  }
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
  if(!query)for(const link of linked){
   const [x,y]=link;entry(x===from?y:x,x===from?'→ ':'← ',link);
  }
  let count=0;
  for(const [k,v] of nodes)if(k!==from&&(query?v.name.toLowerCase().includes(query):!related.has(k))){
   if(++count>limit){button(area,'更多…',()=>{limit+=60;draw()});break}
   entry(k,'');
  }
 }
 field.oninput=()=>{limit=60;draw()};draw();
}
