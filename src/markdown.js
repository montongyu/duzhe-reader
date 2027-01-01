function createMarkdown(a,text){
 const n={id:uid(),markdown:true,src:{key:a.key,page:page()},text,quote:'',created:Date.now()};
 state.notes.push(n);docInfo(a).markdown=n.id;save();return n;
}
function markdownEditor(list,n){
 const {EditorView,EditorState,Compartment,keymap,history,historyKeymap,defaultKeymap,isolateHistory}=dzCM;
 const t=el('div',list,'dz-markdown'),out=el('div',list,'dz-scroll dz-mdview');
 const palette=row(list,'dz-selection');palette.hidden=out.hidden=true;
 let stamp=0,timer,disposed=false,interaction=0;
 for(const name of ['pointerdown','keydown','compositionstart'])t.addEventListener(name,()=>interaction++,true);
 let style=state.markdownStyle||(state.liveMarkdown?'split':'inline');
 const styles=new Compartment(),inline=mdStyle(n);
 const mdText=()=>view.state.doc.toString();
 const selectionRange=()=>view.state.selection.main;
 const live=()=>style==='split';
 const toggle=button(null,'',()=>switchStyle(t.hidden||style==='inline'?'source':'inline'));
 toggle.id='dz-md-toggle';
 toggle.onmousedown=e=>e.preventDefault();
 $('dz-layout-menu').before(toggle);
 function reflectMode(){
  const source=t.hidden||style==='inline';
  toggle.textContent=source?'源码':'实时';
  toggle.title=source?'切换到 Markdown 源码':'切换到原位实时预览';
  toggle.setAttribute('aria-label',toggle.title);
  t.dataset.style=style;
 }
 reflectMode();
 function paint(){
  if(!out.isConnected||out.hidden||disposed)return;
  const prev=out.scrollTop;
  formatted(out,mdText(),n.refs);out.scrollTop=prev;
 }
 function preview(on,focus=true){
  palette.hidden=true;out.hidden=!on&&!live();t.hidden=on;
  reflectMode();
  out.classList.toggle('live',!on&&live());
  if(!out.hidden)paint();
  if(!on)view.requestMeasure();
  if(focus){if(on)out.focus();else view.focus()}
 }
 function switchStyle(value){
  const selection=view.state.selection;
  // When reading away from the caret, keep the visible passage in view.
  let passage;
  if(!t.hidden&&view.scrollDOM.clientHeight){
   const top=view.scrollDOM.scrollTop-view.documentPadding.top,height=view.scrollDOM.clientHeight;
   const caret=view.lineBlockAt(selection.main.head);
   if(caret.bottom<top||caret.top>top+height)passage=view.lineBlockAtHeight(top+height/2).from;
  }
  view.contentDOM.blur();
  style=state.markdownStyle=value;state.liveMarkdown=live();
  view.dispatch({effects:styles.reconfigure(style==='inline'?inline:[])});
  preview(false,false);
  // Let Gecko settle the new pane geometry before synchronizing its DOM selection.
  const at=interaction;
  const restore=()=>{
   if(disposed||style!==value||at!==interaction||t.hidden||!t.isConnected)return;
   view.focus();
   view.dispatch(passage===undefined?{selection,scrollIntoView:true}:
    {selection,effects:EditorView.scrollIntoView(passage,{y:'center'})});
  };
  requestAnimationFrame(()=>requestAnimationFrame(restore));save();
 }
 function cmd(label){
  if(t.hidden)preview(false);
  const {from,to}=selectionRange(),text=view.state.sliceDoc(from,to);
  const token=marks.get(label);
  if(token){
   const unwrap=from>=token.length&&view.state.sliceDoc(from-token.length,from)===token&&view.state.sliceDoc(to,to+token.length)===token;
   if(unwrap)replace(from-token.length,to+token.length,text,from-token.length,to-token.length);
   else replace(from,to,token+text+token,from+token.length,to+token.length);
  }else replace(from,to,'\n| 指标 | 结果 |\n| --- | --- |\n|   |   |\n');
 }
 function replace(from,to,insert,anchor,head){
  insert=insert.replace(/\r\n?/g,'\n');
  view.focus();
  view.dispatch({changes:{from,to,insert},selection:{anchor:anchor??from+insert.length,head},
   annotations:isolateHistory.of('full'),scrollIntoView:true,userEvent:'input'});
 }
 function continueList(){
  const {head,empty}=selectionRange();
  if(view.composing||!empty||style!=='inline')return false;
  const line=view.state.doc.lineAt(head);
  const match=line.text.match(/^(\s*)([-*+]|\d{1,9}\.|>)\s+(\[[ xX]\]\s+)?/);
  if(!match||head<line.from+match[0].length)return false;
  const block=mdLines(mdText()).find(b=>b.from===line.from);
  if(!['list','task','quote','ordered'].includes(block?.kind))return false;
  if(line.text===match[0])replace(line.from,line.to,'');
  else{
   const marker=block.kind==='ordered'?(parseInt(match[2],10)+1)+'.':match[2];
   replace(head,head,'\n'+match[1]+marker+' '+(block.kind==='task'?'[ ] ':''));
  }
  return true;
 }
 const marks=new Map([['粗体','**'],['斜体','_'],['高亮','=='],['删除线','~~'],['行内代码',String.fromCharCode(96)],['数学公式','$']]);
 const labels=[...marks.keys(),'插入表格'];
 const view=new EditorView({
  parent:t,doc:n.text,
  extensions:[
   history(),EditorState.allowMultipleSelections.of(false),EditorView.lineWrapping,
   EditorView.contentAttributes.of({'aria-label':'Markdown 笔记',spellcheck:'false'}),
   EditorView.exceptionSink.of(report),
   styles.of(style==='inline'?inline:[]),
   keymap.of([
    {key:'Enter',run:continueList},
    {key:'Mod-e',run:()=>{preview(true);return true}},
    {key:'Mod-b',run:()=>{cmd('粗体');return true}},
    {key:'Mod-i',run:()=>{cmd('斜体');return true}},
    ...historyKeymap,...defaultKeymap
   ]),
   EditorView.updateListener.of(update=>{
    if(update.selectionSet||update.docChanged)palette.hidden=true;
    if(!update.docChanged)return;
    const now=Date.now();if(now-stamp>3000)rememberNote(n);
    stamp=now;n.text=update.state.doc.toString();save();
    if(live()){clearTimeout(timer);timer=setTimeout(guard(paint),170)}
   })
  ]
 });
 t.mdView=view;
 t.dispose=()=>{
  if(disposed)return;
  disposed=true;clearTimeout(timer);toggle.remove();view.destroy();
 };
 cleanup.push(t.dispose);
 if(live())preview(false,false);
 view.scrollDOM.addEventListener('scroll',()=>{
  palette.hidden=true;
  const sc=view.scrollDOM;
  if(live()&&!t.hidden)out.scrollTop=sc.scrollTop/Math.max(1,sc.scrollHeight-sc.clientHeight)*(out.scrollHeight-out.clientHeight);
 });
 const shortLabels={'粗体':'B','斜体':'I','删除线':'S','行内代码':'</>','数学公式':'公式','插入表格':'表格'};
 for(const label of labels){
  const b=button(palette,shortLabels[label]||label,()=>{palette.hidden=true;cmd(label)},label);
  b.setAttribute('aria-label',label);
  b.onmousedown=e=>e.preventDefault();
 }
 t.onpointerup=e=>{
  if(e.button!==0)return;
  requestAnimationFrame(()=>{
   if(disposed||document.activeElement!==view.contentDOM||view.composing||t.hidden)return;
   palette.hidden=selectionRange().empty;
   if(palette.hidden)return;
   const r=list.getBoundingClientRect();
   palette.style.left=clamp(e.clientX-r.left-palette.offsetWidth/2,2,Math.max(2,r.width-palette.offsetWidth-2))+'px';
   const y=e.clientY-r.top;
   palette.style.top=clamp(y>palette.offsetHeight+14?y-palette.offsetHeight-10:y+16,0,Math.max(0,r.height-palette.offsetHeight))+'px';
  });
 };
 view.contentDOM.addEventListener('blur',()=>{palette.hidden=true});
 t.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing)palette.hidden=true;e.stopPropagation()};
 t.addEventListener('mousedown',e=>{
  if(e.button!==0||!e.target.closest('.dz-token-cite')||e.shiftKey)return;
  const id=Number(e.target.textContent.match(/^\[(\d+)\]/)?.[1]);
  if(n.refs?.[id-1]){e.preventDefault();e.stopPropagation();guard(jump)(n.refs[id-1])}
 },true);
 out.tabIndex=0;
 out.onkeydown=e=>{if(e.key==='Escape'||e.ctrlKey&&e.key.toLowerCase()==='e'){e.preventDefault();preview(false)}};
 t.insertCitation=loc=>{
  if(!t.isConnected||!loc?.src?.key)return;
  if(t.hidden)preview(false);
  const {from,to}=selectionRange();
  rememberNote(n);(n.refs??=[]).push(loc.src);
  const quote=(loc.text||'').replace(/\r\n?|\n/g,'\n> ');
  replace(from,to,'\n> '+quote+'\n['+n.refs.length+'] '+citation(loc.src)+'\n');
 };
 function choices(m){
  m.add(t.hidden?'编辑 Markdown':'预览',()=>preview(!t.hidden)).setAttribute('acceltext','Ctrl+E');
  m.group('编辑模式',sub=>{
   for(const [id,label] of [['inline','原位实时预览'],['source','纯源码'],['split','分屏实时预览']])
    sub.add(label,()=>switchStyle(id),style===id);
  });
  m.group('目录',sub=>{
   const heads=mdLines(mdText()).filter(v=>v.kind.startsWith('h'));
   if(!heads.length)sub.add('暂无标题',()=>{}).disabled=true;
   for(const h of heads)sub.add('　'.repeat(h.prefix.length-2)+h.body.slice(h.prefix.length,h.prefix.length+60),()=>{
    preview(false);
    view.dispatch({selection:{anchor:h.from,head:h.to},effects:EditorView.scrollIntoView(h.from,{y:'center'})});
   });
  });
  m.group('插入格式',sub=>{for(const label of labels)sub.add(label,()=>cmd(label))});
  m.add('引用当前 PDF',()=>t.insertCitation(selection()||{src:source(),text:''}));
  if(n.refs?.length)m.group('回到引用',sub=>n.refs.forEach((r,i)=>sub.add((i+1)+' · '+citation(r),()=>jump(r))));
  m.add('引用到画布',()=>{insert({note:n.id,src:n.src,text:''});toast('已引用到当前画布')});
  if(n.versions?.length)m.group('历史版本',sub=>{
   for(const v of n.versions)sub.add(new Date(v.time).toLocaleString()+' '+v.text.slice(0,24),()=>{
    if(!confirm('恢复此版本？'))return;rememberNote(n);preview(false);replace(0,view.state.doc.length,v.text,0);
   });
  });
  m.add('保存为自定义模板…',()=>{
   const title=prompt('模板名称')?.trim();if(!title)return;
   (state.templates??=[]).push([title,mdText()]);save();
  });
  m.add('导出 Markdown…',async()=>{const f=await pick('保存 Markdown','md','阅读笔记.md');if(f)await IOUtils.writeUTF8(f,n.text)});
  m.add('移到笔记回收站',()=>{archiveNote(n);render()});
  m.line();
 }
 out.ondblclick=e=>{if(!e.target.closest('button'))preview(false)};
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
