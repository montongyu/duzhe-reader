function newGrid(name='论文对比'){
 return {name,id:uid(),columns:['研究问题','方法','数据集','指标','结果','局限'].map(name=>({id:uid(),name})),rows:[]};
}
function gridCSV(g){
 const esc=s=>{let v=String(s??'');if(/^\s*[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'};
 const lines=gridRows(g);
 return '\uFEFF'+lines.map(a=>a.map(esc).join(',')).join('\r\n');
}
function gridRows(g){
 const lines=[['文献','作者','年份',...g.columns.flatMap(c=>[c.name,c.name+' · 来源'])]];
 for(const r of g.rows)lines.push([r.title,r.author,r.year,...g.columns.flatMap(c=>{
  const cell=r.cells[c.id];return [cell?.value,(cell?.refs||[]).map(citation).join(' / ')];
 })]);
 return lines;
}
function compareValues(a,b){
 const s=String(a??'').trim(),t=String(b??'').trim();
 if(s&&t&&Number.isFinite(Number(s))&&Number.isFinite(Number(t)))return Number(s)-Number(t);
 return s.localeCompare(t,'zh',{numeric:true});
}
async function addPaper(g,item){
 const file=isPDF(item)?item:await item?.getBestAttachment?.();
 if(!isPDF(file))throw Error('该条目没有 PDF');
 const parent=file.parentItem||file;
 await Z.Items.loadDataTypes([parent],['itemData','creators']);
 const r={src:{key:file.key,page:0},title:label(parent),year:parent.getField('date')?.match(/\d{4}/)?.[0]||'',author:parent.getCreators().map(c=>c.lastName).join(', '),cells:{}};
 if(!g.rows.some(t=>t.src.key===file.key))g.rows.push(r);
 save();return r;
}
function addEvidence(cell,data){
 if(!data)return;
 cell.value=[cell.value,data.text].filter(Boolean).join('\n');
 if(data.src?.key)(cell.refs??=[]).push({...data.src});
 save();
}
async function cellDrop(cell,dt){
 const raw=dt.getData('zotero/annotation');
 if(raw){
  for(const a of JSON.parse(raw)){
   const file=Z.Items.get(+a.attachmentItemID)||current();if(!isPDF(file))continue;
   addEvidence(cell,{text:[a.text,a.comment].filter(Boolean).join('\n'),src:{key:file.key,page:a.position?.pageIndex||0,ann:a.id||a.key,rect:a.position?.rects?.[0]}});
  }
 }else{
  const note=dt.getData('application/x-duzhe-note');
  const n=note&&(await noteIndex()).find(n=>n.id===note);
  if(n)addEvidence(cell,{text:[n.quote,n.text].filter(Boolean).join('\n'),src:n.src});
  else if(dt.getData('text/plain'))addEvidence(cell,{text:dt.getData('text/plain')});
 }
}
function gridCitation(data){
 const grid=state.grids?.find(t=>t.id===state.grid);if(!grid||!data?.src?.key)return;
 const target=grid.rows.find(r=>r.src.key===data.src.key);
 if(!target)return;
 return {grid,target,chooseColumn(){
  popupMenu(bar,pop=>{
   const m=menuBuilder(pop);
   for(const col of grid.columns)m.add(col.name,()=>{
    addEvidence(target.cells[col.id]??={value:''},data);openGrid();
   });
  });
 }};
}
function openGrid(){
 if(mode!=='space')render('space');
 const p=box.firstChild;p.replaceChildren();p.dataset.grid='true';
 const grids=state.grids??=[newGrid()];
 const g=grids.find(t=>t.id===state.grid)||grids[0];
 state.grid=g.id;
 const h=toolbar(p);
 choose(h,grids.map(t=>[t.id,t.name]),g.id,id=>{state.grid=id;openGrid()}).style.minWidth='8em';
 const add=icon(h,'plus','添加文献',()=>popupMenu(add,pop=>{
  const m=menuBuilder(pop);
  if(current())m.add('加入当前 PDF',async()=>{await addPaper(g,current());openGrid()});
  m.add('从文库选择…',()=>{
   p.replaceChildren();const t=toolbar(p);
   icon(t,'cross','返回表格',openGrid);
   guard(paperList)(p,async a=>{await addPaper(g,a);openGrid()});
  });
 }));
 const opts=icon(h,'options','表格选项',()=>popupMenu(opts,pop=>{
  const m=menuBuilder(pop);
  m.group('显示列',sub=>{
   for(const c of g.columns)sub.add(c.name,()=>{c.hidden=!c.hidden;draw()},!c.hidden);
   sub.line();sub.add('显示全部列',()=>{g.columns.forEach(c=>delete c.hidden);draw()});
  });
  m.add('新增列…',()=>{const name=prompt('列名');if(name){g.columns.push({id:uid(),name});openGrid()}});
  m.add('新建表格…',()=>{const name=prompt('表格名称');if(name){const t=newGrid(name);grids.push(t);state.grid=t.id;openGrid()}});
  m.add('重命名…',()=>{const name=prompt('表格名称',g.name);if(name){g.name=name;openGrid()}});
  m.add('恢复上一项移除',()=>{if(g.trash){g[g.trash.key].splice(g.trash.index,0,g.trash.value);delete g.trash;openGrid()}}).disabled=!g.trash;
  m.add('导出 Excel…',async()=>{const path=await pick('保存对比表','xlsx',g.name+'.xlsx');if(path)await IOUtils.write(path,gridWorkbook(g),{tmpPath:path+'.'+uid()+'.tmp'})});
  m.add('导出 CSV…',async()=>{const path=await pick('保存对比表','csv',g.name+'.csv');if(path)await IOUtils.writeUTF8(path,gridCSV(g))});
 }));
 const field=searchBox(h,'筛选');field.oninput=draw;
 icon(h,'cross','返回工作区',()=>render('space'));
 const area=el('div',p,'dz-grid');
 function remove(key,index){
  if(!confirm('从表中移除该项？可以在表格选项恢复上一次移除。'))return;
  const [value]=g[key].splice(index,1);g.trash={key,index,value};openGrid();
 }
 area.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'};
 area.ondrop=guard(async e=>{
  e.preventDefault();e.stopPropagation();
  const ids=e.dataTransfer.getData('zotero/item');
  if(ids)for(const id of ids.split(','))await addPaper(g,Z.Items.get(+id));
  draw();
 });
 function draw(){
  const x=area.scrollLeft,y=area.scrollTop;
  area.replaceChildren();const table=el('table',area),head=el('tr',el('thead',table));
  function width(el,c){el.style.width=el.style.minWidth=el.style.maxWidth=(c.width||185)+'px'}
  const columns=g.columns.filter(c=>!c.hidden);
  el('th',head,'','文献');
  for(const [i,c] of g.columns.entries()){
   if(c.hidden)continue;
   const th=el('th',head);width(th,c);
   const grip=el('div',th,'dz-col-grip');grip.title='拖动调整列宽，双击恢复';
   let start;
   drag(grip,dx=>{c.width=clamp(start+dx,94,640);for(const r of table.rows)width(r.cells[th.cellIndex],c)},save,()=>{start=c.width||185});
   grip.ondblclick=()=>{delete c.width;draw()};
   const b=button(th,c.name,()=>popupMenu(b,pop=>{
    const m=menuBuilder(pop);
    for(const [sign,title] of [[1,'升序'],[-1,'降序']])m.add(title,()=>{
     g.sort={id:c.id,sign};
     g.rows.sort((a,b)=>{
      const x=a.cells[c.id]?.value?.trim(),y=b.cells[c.id]?.value?.trim();
      return !x||!y?Number(!x)-Number(!y):sign*compareValues(x,y);
     });draw();
    });
    m.add('重命名列…',()=>{const name=prompt('列名',c.name);if(name){c.name=name;openGrid()}});
    if(i)m.add('左移',()=>{g.columns.splice(i-1,0,...g.columns.splice(i,1));openGrid()});
    if(i+1<g.columns.length)m.add('右移',()=>{g.columns.splice(i+1,0,...g.columns.splice(i,1));draw()});
    m.add('隐藏列',()=>{c.hidden=true;draw()});
    m.add('移除列',()=>remove('columns',i));
   }));
   if(g.sort?.id===c.id)th.setAttribute('aria-sort',g.sort.sign===1?'ascending':'descending');
  }
  const body=el('tbody',table);
  for(const [i,r] of g.rows.entries()){
   if(![r.title,r.author,r.year,...g.columns.map(c=>r.cells[c.id]?.value)].join(' ').toLowerCase().includes(field.value.toLowerCase()))continue;
   const tr=el('tr',body),first=el('td',tr);
   button(first,[r.title,r.author,r.year].filter(Boolean).join(' · '),()=>jump(r.src),r.title,'item');
   icon(first,'cross','从表中移除',()=>remove('rows',i));
   for(const c of columns){
    const td=el('td',tr),cell=r.cells[c.id]??={value:''};width(td,c);
    if(cell.image){const img=el('img',td);img.src=cell.image;img.style.maxWidth='100%'}
    const value=el('div',td,'dz-cell',cell.value||'');value.tabIndex=0;
    value.setAttribute('aria-label',c.name+' · '+r.title);
    function edit(){
     if(value.hidden)return;
     const old=cell.value||'';value.hidden=true;
     const t=input(td,c.name,old,true);value.after(t);t.focus();
     t.setSelectionRange(t.value.length,t.value.length);
     t.oninput=()=>{cell.value=t.value;delete g.sort;table.querySelector('[aria-sort]')?.removeAttribute('aria-sort');save()};
     t.onblur=()=>{value.textContent=cell.value||'';value.hidden=false;t.remove()};
     t.onkeydown=e=>{
      if(e.isComposing||e.key!=='Escape'&&!(e.ctrlKey&&e.key==='Enter'))return;
      e.preventDefault();e.stopPropagation();
      if(e.key==='Escape'){cell.value=old;save()}
      t.blur();value.focus();
     };
    }
    td.ondblclick=e=>{if(!e.target.closest('button,textarea'))edit()};
    value.onkeydown=e=>{if(!e.isComposing&&['Enter','F2'].includes(e.key)){e.preventDefault();e.stopPropagation();edit()}};
    td.ondrop=guard(async e=>{
     if(e.dataTransfer.getData('zotero/item'))return;
     e.stopPropagation();e.preventDefault();await cellDrop(cell,e.dataTransfer);draw();
    });
    const plus=icon(td,'link','添加引用',()=>popupMenu(plus,pop=>{
     const m=menuBuilder(pop);
     m.add('插入图片…',async()=>{const img=await pickImage();if(img){cell.image=img;draw()}});
     if(cell.image)m.add('移除图片',()=>{delete cell.image;draw()});
     if(current())m.add('引用当前页或选文',()=>{addEvidence(cell,selection()||{src:source()});draw()});
     m.add('从笔记库选择…',async()=>{
      const notes=await noteIndex();if(!p.isConnected)return;
      p.replaceChildren();const h=toolbar(p),q=searchBox(h,'搜索引文');
      icon(h,'cross','返回',openGrid);const list=el('div',p,'dz-scroll');
      function show(){
       list.replaceChildren();
       for(const n of notes){
        const text=[n.quote,n.text].filter(Boolean).join('\n'),label=citation(n.src)+' · '+text;
        if(label.toLowerCase().includes(q.value.toLowerCase()))button(list,label,()=>{addEvidence(cell,{text,src:n.src});openGrid()},label,'item');
       }
      }
      q.oninput=show;show();
     });
    }));
    for(const [j,src] of (cell.refs||[]).entries()){
     const b=button(td,'['+(j+1)+']',()=>jump(src),citation(src));
     b.oncontextmenu=e=>popupMenu(b,pop=>menuBuilder(pop).add('移除引用',()=>{cell.refs.splice(j,1);draw();save()}),e);
    }
   }
  }
  area.scrollLeft=x;area.scrollTop=y;save();
 }
 draw();
}
