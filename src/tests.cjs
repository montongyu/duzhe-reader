const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync('src/'+f+'.js','utf8');
const test=(files,checks,globals={})=>vm.runInNewContext(files.map(read).join('\n')+'\n'+checks,{assert,console,structuredClone,...globals});
test(['reading'],`
const ctrl={ctrlKey:true};
for(const key of ['+','='])assert.equal(zoomStep({...ctrl,key}),10);
assert.equal(zoomStep({...ctrl,key:'+',shiftKey:true}),10);
assert.equal(zoomStep({...ctrl,code:'NumpadAdd'}),10);
assert.equal(zoomStep({...ctrl,code:'NumpadSubtract'}),-10);
assert.equal(zoomStep({...ctrl,key:'-'}),-10);
assert.equal(zoomStep({...ctrl,key:'0'}),0);
for(const extra of [{ctrlKey:false},{altKey:true},{metaKey:true},{defaultPrevented:true},{isComposing:true}])
 assert.equal(zoomStep({...ctrl,key:'=',...extra}),undefined);
const state={},clamp=(n,a,b)=>Math.min(b,Math.max(n,a));
for(const [stored,expected] of [[undefined,100],[NaN,100],[125,125],[20,80],[400,160]]){
 state.libraryZoom=stored;assert.equal(interfacePercent(),expected);
}
`,{modeLabels:{},layoutMenu(){}});
test(['notes'],`
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const area={left:246,top:120,right:2554,bottom:1386};
const page={left:925,w:950,top:-80,h:2000,rowLeft:925,rowRight:1875};
const spread={...page,rowLeft:510,rowRight:2290};
const narrow={left:6,top:120,right:1131,bottom:799};
const d={left:.96};
assert.equal(stickyLeft(d,page,area,246),1837);
for(const x of [246,370,679,925,1500,1875,2090,2308]){
 placeSticky(d,page,area,246,88,x,450);
 assert.equal(stickyLeft(d,page,area,246),x);
 assert.equal(page.top+d.top*page.h,450);
 assert.equal(d.gutter?.side,x<=679?'left':x>=1875?'right':undefined);
 if(d.gutter){
  const left=d.gutter.side==='left';
  const saved=JSON.stringify(d);
  const book=stickyLeft(d,spread,area,246);
  assert.ok(left?book+246<=spread.rowLeft:book>=spread.rowRight);
  const large={...page,rowLeft:75,rowRight:1055};
  assert.equal(stickyLeft(d,large,narrow,400),left?narrow.left:narrow.right-400);
  assert.equal(JSON.stringify(d),saved);
  placeSticky(d,large,narrow,400,88,left?narrow.left:narrow.right-400,550);
  assert.equal(stickyLeft(d,page,area,246),x);
  assert.equal(large.top+d.top*large.h,550);
  assert.equal(stickyLeft(JSON.parse(saved),page,area,246),x);
 }
}
placeSticky(d,page,area,246,88,-5000,-5000);
assert.equal(page.top+page.h*d.top,area.top);
assert.equal(stickyLeft(d,page,area,246),area.left);
placeSticky(d,page,area,246,88,5000,5000);
assert.equal(page.top+page.h*d.top,area.bottom-88);
assert.equal(stickyLeft(d,page,area,246),area.right-246);
placeSticky(d,spread,area,246,88,1880,500);
assert.equal(d.gutter,undefined);
const occupied=[{left:1875,right:2121,top:120,bottom:1386}];
assert.deepEqual(avoidOverlap(1400,900,246,88,occupied,area,[1875,679]),[679,900]);
assert.deepEqual(avoidOverlap(1400,0,246,88,[],area,[100,2400]),[1400,120]);
`);
test(['board'],`
let activeBoard=null,save=()=>{},toast=()=>{},uid=()=>String(++id),id=0;
const b={id:'b',x:0,y:0,zoom:1,nodes:[],edges:[]},board=()=>b;
insert({text:'draft'});undo(b);assert.equal(b.nodes.length,0);
undo(b,true);assert.equal(b.nodes[0].text,'draft');
`);


test(['mind'],`
const nodes=Array.from({length:5000},(_,id)=>({id}));
const b={nodes,edges:nodes.slice(1).map(n=>({from:n.id-1,to:n.id}))};
assert.equal(canParent(b,nodes[0],nodes[4999]),false);
for(const dir of ['right','left','down','up','both','fish']){arrange(b,dir);assert.ok(Number.isFinite(nodes.at(-1).y))}
const small={nodes:[{id:1},{id:2},{id:3}],edges:[{from:1,to:2},{from:1,to:3}]};
arrange(small,'both');assert.ok(small.nodes[1].x>0&&small.nodes[2].x<0);
arrange(small,'fish');assert.ok(small.nodes[1].y<small.nodes[0].y&&small.nodes[2].y>small.nodes[0].y);
b.edges.push({from:4999,to:0});assert.equal(forest(b).list.length,5000);
`);

test(['dock'],`
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
for(let i=0;i<=100;i++){const x=i/100,ps=[[.1,.25],[.6,.7]];assert.ok(Math.abs(x-remap(remap(x,ps,false),ps,true))<1e-8)}
`);

test(['grid'],`
const save=()=>{},citation=s=>'page '+s.page;
const cell={value:'x,"y"'};
addEvidence(cell,{text:'q',src:{page:5,key:'TESTPDF1'}});
const csv=gridCSV({columns:[{name:'A',id:'k'}],rows:[{title:'=SUM(1)',cells:{k:cell}}]});
assert.ok(csv.includes("'=SUM(1)")&&csv.includes('""y""')&&csv.includes('page 5'));
`);

test(['library'],`
const label=a=>a.title;
const items=Array.from({length:20000},(_,id)=>({id,key:'p'+id,attachmentFilename:id%2?'dual language.pdf':'paper.pdf',title:'test',attachmentContentType:'application/pdf',isAttachment:()=>true}));
assert.equal(items.filter(a=>paperSearchText(a).includes('dual language')).length,10000);
assert.ok(paperSearchText(items[0],'Lee','2026').includes('lee 2026'));
assert.equal(fileName(items[0]),'test');
assert.equal(items[0].id,0);
`);
test(['markdown'],`
assert.deepEqual(noteMenuLabels(['读者','研究','读者',''],s=>s),['读者 (1)','研究','读者 (2)','空白笔记']);
const long='例'.repeat(50);
assert.equal(noteMenuLabels([long+'1',long+'2'],s=>s)[1],long+' (2)');
`);
test(['inlineMarkdown'],String.raw`
const code=String.fromCharCode(96).repeat(3);
const text=['# 标题','','> 中文','- 一项','| a | b |','| --- | --- |','| 1 | 2 |',code+'js','# 代码中的标题',code,'[12] 来源','## 结果 📚','','未结束',code,'a'].join('\n');
const blocks=mdLines(text);
assert.equal(blocks.map(b=>b.kind).join(','),'h1,quote,list,table,code,cite,h2,code');
for(const b of blocks)assert.equal(text.slice(b.from,b.to),b.body);
assert.equal(blocks[4].body.split('\n').length,3);
assert.equal(mdLines('')[0],undefined);
assert.equal(mdLines('x\n\n\n').length,0);
assert.equal(mdLines('|x|\n|--|').length,0);
assert.equal(mdLines('> '.repeat(10)+'\n- 中文')[1].prefix,'- ');
assert.equal(mdLines('**文字**\n'.repeat(10000)).length,10000);
const extra='###### 方法\n4. 复现\n- [ ] 检查\n- [x] 记录\n---\n$$\nx^2\n$$\n$$y$$';
const rich=mdLines(extra);
assert.deepEqual(rich.map(b=>b.kind),['h6','ordered','task','task','rule','equation','equation']);
for(const b of rich)assert.equal(extra.slice(b.from,b.to),b.body);
assert.equal(mdLines('$$\n# 结果')[1].kind,'h1');
assert.equal(mdLines(code+'\n- [x] 示例\n$$x$$\n'+code).length,1);
const marked='**粗体** _斜体_ *强调* ~~删除~~ ==高亮== $x_2$ sample_group_id';
assert.deepEqual([...mdTokens(marked)].map(m=>m.style),['bold','italic','italic','strike','highlight','math']);
assert.equal([...mdTokens('2 * 3 * 4')].length,0);
const colored='<span style="color:#2875d0">蓝色</span> [来源](https://example.org/p)';
const tokens=[...mdTokens(colored)];
assert.deepEqual(tokens.map(t=>t.token.slice(t.len,-t.tail)),['蓝色','来源']);
assert.equal(tokens[0].color,'#2875d0');
assert.equal(tokens[1].url,'https://example.org/p');
assert.equal([...mdTokens('<span style="color:red;background:url(x)">bad</span> [x](javascript:x)')].length,0);
assert.equal([...mdTokens('['.repeat(50000))].length,0);
`);
console.log('Local tests OK including 5000 nodes, 20000 mock attachments and 10000 Markdown lines');
