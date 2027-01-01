function createMarkdown(a,text){
 const n={id:uid(),markdown:true,src:{key:a.key,page:page()},text,quote:'',created:Date.now()};
 state.notes.push(n);docInfo(a).markdown=n.id;save();return n;
}
function markdownEditor(list,n){
 const t=input(list,'Markdown',n.text,true),out=el('div',list,'dz-scroll dz-mdview');
 t.className='dz-markdown';out.hidden=true;
 let stamp=0,timer,live=!!state.liveMarkdown;
 const palette=row(list,'dz-selection');palette.hidden=true;
 function paint(){
  if(!out.isConnected||out.hidden)return;
  const prev=out.scrollTop;
  formatted(out,t.value,n.refs);out.scrollTop=prev;
 }
 cleanup.push(()=>clearTimeout(timer));
 t.oninput=()=>{
  palette.hidden=true;if(Date.now()-stamp>3000)rememberNote(n);
  stamp=Date.now();n.text=t.value;save();
  if(live){clearTimeout(timer);timer=setTimeout(guard(paint),170)}
 };
 function show(preview){
  palette.hidden=true;out.hidden=!preview&&!live;t.hidden=preview;
  out.classList.toggle('live',!preview&&live);
  if(!out.hidden)paint();
  if(!preview)t.focus();
 }
 if(live)show(false);
 t.onscroll=()=>{
  if(live&&!t.hidden)out.scrollTop=t.scrollTop/Math.max(1,t.scrollHeight-t.clientHeight)*(out.scrollHeight-out.clientHeight);
 };
 function chooseFormat(label,run){
  const b=button(palette,label,()=>{palette.hidden=true;run()});
  b.onmousedown=e=>e.preventDefault();
 }
 formatTools({add:chooseFormat},t);
 t.onpointerup=e=>{
  palette.hidden=t.selectionStart===t.selectionEnd;
  if(palette.hidden)return;
  const r=list.getBoundingClientRect();
  palette.style.left=clamp(e.clientX-r.left-80,2,Math.max(2,r.width-palette.offsetWidth-2))+'px';
  palette.style.top=Math.max(0,e.clientY-r.top-42)+'px';
 };
 t.onblur=()=>{palette.hidden=true};
 t.onkeydown=e=>{
  if(e.key==='Escape')palette.hidden=true;
  if(!e.isComposing&&e.ctrlKey&&!e.shiftKey&&e.key.toLowerCase()==='e'){
   e.preventDefault();show(true);out.focus();
  }
 };
 out.tabIndex=0;
 out.onkeydown=e=>{if(e.key==='Escape'||e.ctrlKey&&e.key.toLowerCase()==='e'){e.preventDefault();show(false)}};
 function append(text){
  rememberNote(n);show(false);t.setRangeText(text,t.selectionStart,t.selectionEnd,'end');t.dispatchEvent(new Event('input'));
 }
 t.insertCitation=loc=>{
  if(!t.isConnected||!loc?.src?.key)return;
  (n.refs??=[]).push(loc.src);
  append('\n> '+(loc.text||'')+'\n['+n.refs.length+'] '+citation(loc.src)+'\n');
 };
 function choices(m){
  m.add(t.hidden?'编辑 Markdown':'预览',()=>{show(!t.hidden);if(t.hidden)out.focus()}).setAttribute('acceltext','Ctrl+E');
  m.add('分屏实时预览',()=>{state.liveMarkdown=live=!live;show(false);save()},live);
  m.group('目录',sub=>{
   const heads=Array.from(n.text.matchAll(/^(#{1,4}) (.+)$/gm));
   if(!heads.length)sub.add('暂无标题',()=>{}).disabled=true;
   for(const h of heads)sub.add('　'.repeat(h[1].length-1)+h[2].slice(0,60),()=>{
    show(false);t.setSelectionRange(h.index,h.index+h[0].length);
    t.scrollTop=Math.max(0,(t.scrollHeight-t.clientHeight)*h.index/Math.max(1,n.text.length));
   });
  });
  m.group('插入格式',sub=>formatTools({add:(label,apply)=>sub.add(label,()=>{show(false);apply()})},t));
  m.add('引用当前 PDF',()=>{
   const loc=selection()||{src:source(),text:''};
   t.insertCitation(loc);
  });
  if(n.refs?.length)m.group('回到引用',sub=>n.refs.forEach((r,i)=>sub.add((i+1)+' · '+citation(r),()=>jump(r))));
  m.add('引用到画布',()=>{insert({note:n.id,src:n.src,text:''});toast('已引用到当前画布')});
  if(n.versions?.length)m.group('历史版本',sub=>{
   for(const v of n.versions)sub.add(new Date(v.time).toLocaleString()+' '+v.text.slice(0,24),()=>{
    if(!confirm('恢复此版本？'))return;rememberNote(n);t.value=n.text=v.text;show(false);save();
   });
  });
  m.add('保存为自定义模板…',()=>{
   const title=prompt('模板名称')?.trim();if(!title)return;
   (state.templates??=[]).push([title,t.value]);save();
  });
  m.add('导出 Markdown…',async()=>{const f=await pick('保存 Markdown','md','阅读笔记.md');if(f)await IOUtils.writeUTF8(f,n.text)});
  m.add('移到笔记回收站',()=>{archiveNote(n);render()});
  m.line();
 }
 out.ondblclick=e=>{if(!e.target.closest('button'))show(false)};
 out.oncontextmenu=e=>popupMenu(out,pop=>choices(menuBuilder(pop)),e);
 return choices;
}
function markdownMenu(m,a){
 const start=text=>{createMarkdown(a,text);render()};
 m.add('新建 Markdown 笔记',()=>start('# '+fileName(a)+'\n\n'));
 m.group('从模板新建',sub=>{
  for(const [title,body] of templates())sub.add(title,()=>start('# '+fileName(a)+'\n\n'+body));
 });
 if(state.templates?.length)m.group('移除自定义模板',sub=>state.templates.forEach(([name],i)=>sub.add(name,()=>{if(confirm('移除模板「'+name+'」？')){state.templates.splice(i,1);save()}})));
 m.add('导入 Markdown…',async()=>{
  const path=await pick('导入 Markdown','md');if(!path)return;
  if((await IOUtils.stat(path)).size>2000000)throw Error('笔记不能超过 2 MB');
  start(await IOUtils.readUTF8(path));
 });
 const all=state.notes.filter(n=>n.markdown&&n.src.key===a.key);
 if(all.length)m.group('本篇 Markdown 笔记',sub=>{
  for(const n of all)sub.add(n.text.slice(0,50)||'空白笔记',()=>{docInfo(a).markdown=n.id;render()},docInfo(a).markdown===n.id);
  sub.line();sub.add('返回富文本',()=>{delete docInfo(a).markdown;render()});
 });
}
function templates(){
 return [...(state.templates||[]),['精读','## 研究问题\n\n## 方法\n\n## 实验与证据\n\n## 局限与思考\n\n'],['复现','## 数据集\n\n## 训练配置\n\n## 结果\n\n| 指标 | 原文 | 复现 |\n| --- | --- | --- |\n|  |  |  |\n\n## 误差分析\n']];
}
