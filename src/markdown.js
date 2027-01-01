function createMarkdown(a,text){
 const n={id:uid(),markdown:true,src:{key:a.key,page:page()},text,quote:'',created:Date.now()};
 state.notes.push(n);docInfo(a).markdown=n.id;save();return n;
}
function markdownEditor(list,n){
 const t=input(list,'Markdown',n.text,true),out=el('div',list,'dz-scroll dz-mdview');
 t.className='dz-markdown';out.hidden=true;
 let stamp=0;
 t.oninput=()=>{if(Date.now()-stamp>3000)rememberNote(n);stamp=Date.now();n.text=t.value;save()};
 function show(preview){
  out.hidden=!preview;t.hidden=preview;
  if(preview)formatted(out,t.value);else t.focus();
 }
 function append(text){
  rememberNote(n);show(false);t.setRangeText(text,t.selectionStart,t.selectionEnd,'end');t.dispatchEvent(new Event('input'));
 }
 t.insertCitation=loc=>{
  if(!t.isConnected||!loc?.src?.key)return;
  (n.refs??=[]).push(loc.src);
  append('\n> '+(loc.text||'')+'\n['+n.refs.length+'] '+citation(loc.src)+'\n');
 };
 function choices(m){
  m.add(out.hidden?'预览':'编辑 Markdown',()=>show(out.hidden));
  m.group('目录',sub=>{
   const heads=Array.from(n.text.matchAll(/^(#{1,4}) (.+)$/gm));
   if(!heads.length)sub.add('暂无标题',()=>{}).disabled=true;
   for(const h of heads)sub.add('　'.repeat(h[1].length-1)+h[2].slice(0,60),()=>{
    show(false);t.setSelectionRange(h.index,h.index+h[0].length);
    t.scrollTop=Math.max(0,(t.scrollHeight-t.clientHeight)*h.index/Math.max(1,n.text.length));
   });
  });
  m.group('插入格式',sub=>formatTools(sub,t));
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
 out.ondblclick=()=>show(false);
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
