function copyBoard(b){
 const next=JSON.parse(JSON.stringify(b)),ids=new Map();
 next.id=uid();next.name+=' · 副本';
 for(const n of next.nodes){ids.set(n.id,uid());n.id=ids.get(n.id)}
 next.edges=next.edges.map(e=>({...e,id:uid(),from:ids.get(e.from),to:ids.get(e.to)}));
 return next;
}
function boardManager(m,b){
 function use(v){state.boards.push(v);state.board=v.id;render()}
 m.add('复制画布',()=>use(copyBoard(b)));
 m.group('从模板新建',g=>{
  for(const names of [['论文精读','问题','方法','实验','局限'],['研究计划','假设','数据','验证','结论']]){
   g.add(names[0],()=>{
    const v=newBoard(names[0]);
    v.nodes=names.map((text,i)=>({text,id:uid(),x:i?285:0,y:i?(i-1)*130:188}));
    v.edges=v.nodes.slice(1).map(n=>({id:uid(),from:v.nodes[0].id,to:n.id}));
    use(v);requestAnimationFrame(()=>activeBoard?.fit());
   });
  }
 });
 m.add('移到回收站',()=>{
  (state.boardTrash??=[]).unshift(b);state.boards=state.boards.filter(x=>x!==b);
  if(!state.boards.length)state.boards.push(newBoard('研究画布'));
  state.board=state.boards[0].id;render();
 });
 if(state.boardTrash?.length)m.group('恢复画布',g=>{
  for(const v of state.boardTrash)g.add(v.name,()=>{state.boardTrash=state.boardTrash.filter(t=>t!==v);use(v)});
 });
}
function overview(parent,b,visible){
 const c=el('canvas',parent,'dz-map');c.width=300;c.height=188;
 const ctx=c.getContext('2d');
 let l,t,z;
 function paint(){
  c.hidden=!b.map;if(!b.map)return;
  const ns=b.nodes.filter(visible);
  const x=-b.x/b.zoom,y=-b.y/b.zoom,w=parent.clientWidth/b.zoom,h=parent.clientHeight/b.zoom;
  l=Math.min(x,...ns.map(n=>n.x))-25;t=Math.min(y,...ns.map(n=>n.y))-25;
  z=Math.min(300/(Math.max(x+w,...ns.map(n=>n.x+(n.w||220)))-l+25),188/(Math.max(y+h,...ns.map(n=>n.y+(n.h||100)))-t+25));
  ctx.clearRect(0,0,300,188);ctx.fillStyle='#888';
  for(const n of ns)ctx.fillRect((n.x-l)*z,(n.y-t)*z,(n.w||220)*z,(n.h||100)*z);
  ctx.strokeStyle='#4187ef';ctx.lineWidth=3;ctx.strokeRect((x-l)*z,(y-t)*z,w*z,h*z);
 }
 const obs=new ResizeObserver(paint);obs.observe(parent);cleanup.push(()=>obs.disconnect());
 c.onclick=e=>{
  b.x=parent.clientWidth/2-(l+e.offsetX*300/c.clientWidth/z)*b.zoom;
  b.y=parent.clientHeight/2-(t+e.offsetY*188/c.clientHeight/z)*b.zoom;
  activeBoard.update();
 };
 return paint;
}
function cardStyle(m,b,n,draw){
 const change=fn=>{checkpoint(b);fn();draw()};
 m.add('关联与反向引用',()=>showGraph('c'+n.id));
 m.group('标记颜色',g=>{
  for(const [label,color] of [['无',''],['黄色','#e5b32c'],['绿色','#43a766'],['蓝色','#4080e0'],['红色','#e75757'],['紫色','#a075d4']])
   g.add(label,()=>change(()=>n.color=color),(n.color||'')===color);
 });
 m.add('自动高度',()=>change(()=>delete n.h));
 m.add('插入图片…',async()=>{const image=await pickImage();if(image)change(()=>n.image=image)});
 if(n.image)m.add('移除图片',()=>change(()=>delete n.image));
 m.add('复制卡片',()=>change(()=>b.nodes.push({...n,x:n.x+28,y:n.y+36,id:uid()})));
 m.line();
}
