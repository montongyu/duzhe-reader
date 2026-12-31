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
 const down=direction==='down',left=direction==='left';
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
  v.node.x=down?y-v.width/2:left?-x-v.width:x;v.node.y=down?x:y-v.height/2;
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
