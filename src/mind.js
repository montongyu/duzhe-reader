// A spanning forest keeps arbitrary cross-links and cycles out of layout traversal.
function forest(b){
 const nodes=new Map(b.nodes.map(n=>[n.id,n])),inbound=new Set(),links=new Map();
 for(const e of b.edges){
  if(!nodes.has(e.from)||!nodes.has(e.to))continue;
  inbound.add(e.to);if(!links.has(e.from))links.set(e.from,[]);links.get(e.from).push(e.to);
 }
 const list=[],visited=new Set(),parents=new Map();
 for(const root of [...b.nodes.filter(n=>!inbound.has(n.id)),...b.nodes]){
  if(visited.has(root.id))continue;
  const todo=[{node:root,depth:0,children:[]}];
  while(todo.length){
   const v=todo.pop(),id=v.node.id;
   if(visited.has(id))continue;
   visited.add(id);list.push(v);
   if(v.parent){v.parent.children.push(v);parents.set(id,v.parent.node)}
   const ids=links.get(id)||[];
   for(let i=ids.length-1;i>=0;i--)todo.push({node:nodes.get(ids[i]),depth:v.depth+1,children:[],parent:v});
  }
 }
 return {list,parents};
}
function arrange(b,direction='right',size=n=>n.h||135){
 if(['both','fish'].includes(direction))return specialTree(b,direction,size);
 const down=direction==='down'||direction==='up',left=direction==='left';
 const {list}=forest(b),lane=[],offset=[0];
 for(const v of list){
  v.width=v.node.w||220;v.height=size(v.node);
  lane[v.depth]=Math.max(lane[v.depth]||0,down?v.height:v.width);
 }
 for(const w of lane)offset.push(offset.at(-1)+68+w);
 for(let i=list.length-1;i>=0;i--){
  const v=list[i];v.span=Math.max((down?v.width:v.height)+36,v.children.reduce((sum,c)=>sum+c.span,0));
 }
 let start=0;
 for(const v of list){
  if(!v.parent){v.start=start;start+=v.span}
  const x=offset[v.depth],y=v.start+v.span/2;
  v.node.x=down?y-v.width/2:left?-x-v.width:x;v.node.y=down?(direction==='up'?-x-v.height:x):y-v.height/2;
  let cur=y-v.children.reduce((sum,c)=>sum+c.span,0)/2;
  for(const child of v.children){child.start=cur;cur+=child.span}
 }
}
function canParent(b,n,p){
 const seen=new Set([n.id]);
 for(const v of forest(b).list)if(v.parent&&seen.has(v.parent.node.id))seen.add(v.node.id);
 if(seen.has(p.id))return false;
 const edges=new Map();
 for(const e of b.edges){if(!edges.has(e.from))edges.set(e.from,[]);edges.get(e.from).push(e.to)}
 const todo=[...seen];
 while(todo.length)for(const id of edges.get(todo.pop())||[]){
  if(id===p.id)return false;
  if(!seen.has(id)){seen.add(id);todo.push(id)}
 }
 return true;
}
function changeParent(b,n,p){
 if(!canParent(b,n,p))return false;
 checkpoint(b);
 const old=forest(b).parents.get(n.id);
 if(old)b.edges=b.edges.filter(e=>e.from!==old.id||e.to!==n.id);
 if(!b.edges.some(e=>e.from===p.id&&e.to===n.id))b.edges.push({id:uid(),from:p.id,to:n.id});
 p.fold=false;return true;
}
function outline(b){
 return forest(b).list.map(v=>'  '.repeat(Math.min(60,v.depth))+'- '+[v.node.symbol,cardBody(v.node),citation(v.node.src)].filter(Boolean).join(' · ').replaceAll('\n',' ')).join('\n');
}

function specialTree(b,direction,size){
 const list=forest(b).list;
 let order=0,base=0;
 for(const v of list){
  if(!v.parent){order=0;v.root=v;v.branches=[];continue}
  v.root=v.parent.root;
  if(v.depth===1){v.slot=order++;v.root.branches.push(v);v.parts=[];v.branch=v}
  else v.branch=v.parent.branch;
  v.branch.parts.push(v);
 }
 for(const root of list.filter(v=>!v.parent)){
  const fish=direction==='fish',wide=root.node.w||220;
  let bottom=base+size(root.node),span=0,spine=wide+90;
  const cursors=[base,base];
  for(const v of root.branches){
   const side=v.slot%2;
   const local={nodes:v.parts.map(t=>t.node),edges:v.parts.slice(1).map(t=>({from:t.parent.node.id,to:t.node.id}))};
   arrange(local,fish?(side?'down':'up'):(side?'left':'right'),size);
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
   for(const n of local.nodes){
    x0=Math.min(x0,n.x);x1=Math.max(x1,n.x+(n.w||220));y0=Math.min(y0,n.y);y1=Math.max(y1,n.y+size(n));
   }
   for(const n of local.nodes){
    n.x+=fish?spine-x0:side?-x1-80:wide+80-x0;
    n.y+=fish?(side?90-y0:-90-y1):cursors[side]-y0;
   }
   if(fish){spine+=x1-x0+90;span=Math.max(span,y1-y0+100)}
   else{bottom=Math.max(bottom,cursors[side]+y1-y0);cursors[side]+=y1-y0+36}
  }
  root.node.x=0;root.node.y=fish?base+span:(bottom+base-size(root.node))/2;
  if(fish){for(const v of root.branches)for(const t of v.parts)t.node.y+=root.node.y+size(root.node)/2;
   base=root.node.y+span+size(root.node)+100;
  }else base=bottom+100;
 }
}
function themeTree(b,scheme){
 const colors={ocean:['#4078c9','#539594','#606abc','#30839e'],autumn:['#8b584a','#d3873b','#9b6244','#8a8236']};
 checkpoint(b);
 for(const v of forest(b).list){
  if(scheme)v.node.color=colors[scheme][v.depth%4];else delete v.node.color;
 }
 save();
}
