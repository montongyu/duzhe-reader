function createMarkdown(a,text){
 const n={id:uid(),markdown:true,src:{key:a.key,page:page()},text,quote:'',created:Date.now()};
 state.notes.push(n);docInfo(a).markdown=n.id;save();return n;
}
// 20px toolbar paths from Zotero note-editor (AGPL-3.0), in native order.
const noteIcons=[
 "M12 16 7 4H5L0 16h2.167l1.25-3h5.166l1.25 3zm-4.042-4.5L6 6.8l-1.958 4.7zM18 14.65c-.635.833-1.52 1.35-2.5 1.35-1.933 0-3.5-2.015-3.5-4.5S13.567 7 15.5 7c.98 0 1.865.517 2.5 1.35V7h2v9h-2zm0-3.15c0 1.657-.895 3-2 3s-2-1.343-2-3 .896-3 2-3 2 1.343 2 3",
 "M16 14L11 2H9L4 14H6.16667L7.41667 11H12.5833L13.8333 14H16ZM10 4.8L8.04167 9.5H11.9583L10 4.8ZM2.25 17.75V16.25H17.75V17.75H2.25ZM1 15H2.25H17.75H19V16.25V17.75V19H17.75H2.25H1V17.75V16.25V15Z",
 "M13.3839 1.5C12.8957 1.01184 12.1043 1.01184 11.6161 1.5L4.5 8.61611C4.01185 9.10427 4.01184 9.89572 4.5 10.3839L5.05806 10.9419L2 14H6L7.05806 12.9419L7.61612 13.5C8.10427 13.9882 8.89573 13.9882 9.38388 13.5L16.5 6.38388C16.9882 5.89573 16.9882 5.10427 16.5 4.61611L13.3839 1.5ZM9.38388 5.5L12.5 2.38388L15.6161 5.5L12.5 8.61611L9.38388 5.5ZM8.5 6.38388L5.38388 9.5L8.5 12.6161L11.6161 9.5L8.5 6.38388ZM2.25 16.25H17.75V17.75H2.25V16.25ZM1 19V15H19V19H1Z",
 "M10.338 10.01 7 2H5L0 14h2.167l1.25-3h5.166l.225.54zM6 4.8 4.042 9.5h3.916zm8.616 2.7a1.25 1.25 0 0 1 1.768 0l3.116 3.116a1.25 1.25 0 0 1 0 1.768L13.384 18.5a1.25 1.25 0 0 1-1.768 0L8.5 15.384a1.25 1.25 0 0 1 0-1.768zM11 12.884 9.384 14.5l3.116 3.116L14.116 16zm.884-.884L15 15.116l3.616-3.616L15.5 8.384z",
 "M0 8.125A4.375 4.375 0 0 1 4.375 3.75h5.25a4.375 4.375 0 0 1 0 8.75H8.607a1.87 1.87 0 0 1 0-1.25h1.018a3.125 3.125 0 1 0 0-6.25h-5.25a3.125 3.125 0 1 0 0 6.25h.41a5.7 5.7 0 0 0 0 1.25h-.41A4.375 4.375 0 0 1 0 8.125M10.375 7.5h1.018a1.87 1.87 0 0 1 0 1.25h-1.018a3.125 3.125 0 1 0 0 6.25h5.25a3.125 3.125 0 1 0 0-6.25h-.41a5.7 5.7 0 0 0 0-1.25h.41a4.375 4.375 0 0 1 0 8.75h-5.25a4.375 4.375 0 0 1 0-8.75",
 "M3 11h14V9.75H3zm0-4.25h14V8H3zm0 6h9V14H3zM6 4.5H3.5V2l1-2h1l-1 2H6zM1 0h1L1 2h1.5v2.5H0V2zm15.5 15.5H14V18h1.5l-1 2h1l1-2zM18 20h1l1-2v-2.5h-2.5V18H19z",
 "M12.75 7.5a5.25 5.25 0 1 1-10.5 0 5.25 5.25 0 0 1 10.5 0m-1.117 5.017a6.5 6.5 0 1 1 .884-.884L19 18.116l-.884.884z",
 "M4 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3m7.5-1.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m6 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0"
];
function markdownEditor(list,n){
 const {EditorView,EditorState,Compartment,keymap,history,historyKeymap,defaultKeymap,isolateHistory}=dzCM;
 const bar=toolbar(list);bar.classList.add('dz-md-tools');bar.setAttribute('aria-label','Markdown 工具栏');
 const toggle=button(bar,'MD',()=>switchStyle(t.hidden||style==='inline'?'source':'inline'),'','dz-md-toggle');
 toggle.onmousedown=e=>e.preventDefault();
 const middle=row(bar,'dz-md-middle');
 const t=el('div',list,'dz-markdown'),out=el('div',list,'dz-scroll dz-mdview');
 const palette=row(list,'dz-selection');palette.hidden=out.hidden=true;
 let stamp=0,timer,disposed=false,interaction=0,modeChange=0,focusGuard;
 for(const name of ['pointerdown','keydown','compositionstart'])t.addEventListener(name,()=>{
  interaction++;focusGuard=null;
 },true);
 let style=state.liveMarkdown?'split':'inline';
 const styles=new Compartment(),inline=mdStyle(n,guardFocus);
 const mdText=()=>view.state.doc.toString();
 const selectionRange=()=>view.state.selection.main;
 const live=()=>style==='split';
 function reflectMode(){
  const raw=!t.hidden&&style!=='inline';
  toggle.setAttribute('aria-pressed',String(raw));
  toggle.title=raw?'切换到实时排版':'查看 Markdown 源码';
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
 // Gecko can report a collapsed selection at document start while refocusing
 // after a toolbar or widget click. Real pointer, keyboard and IME input cancel it.
 function guardFocus(){
  focusGuard={doc:view.state.doc,until:performance.now()+300};
 }
 function switchStyle(value){
  const {selection,doc}=view.state,change=++modeChange;
  // When reading away from the caret, keep the visible passage in view.
  let passage;
  if(!t.hidden&&view.scrollDOM.clientHeight){
   const top=view.scrollDOM.scrollTop-view.documentPadding.top,height=view.scrollDOM.clientHeight;
   const caret=view.lineBlockAt(selection.main.head);
   if(caret.bottom<top||caret.top>top+height)passage=view.lineBlockAtHeight(top+height/2).from;
  }
  guardFocus();
  view.contentDOM.blur();
  style=value;state.liveMarkdown=live();
  view.dispatch({effects:styles.reconfigure(style==='inline'?inline:[])});
  preview(false,false);
  // Let Gecko settle the new pane geometry before synchronizing its DOM selection.
  const at=interaction;
  const valid=()=>!disposed&&change===modeChange&&at===interaction&&!t.hidden&&t.isConnected&&view.state.doc===doc;
  const restore=()=>{
   if(!valid())return;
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
  const refocus=!view.hasFocus;
  view.dispatch({changes:{from,to,insert},selection:{anchor:anchor??from+insert.length,head},
   annotations:isolateHistory.of('full'),scrollIntoView:true,userEvent:'input'});
  if(refocus){
   const {doc,selection}=view.state,at=interaction;
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(disposed||t.hidden||interaction!==at||view.state.doc!==doc)return;
    view.focus();view.dispatch({selection,scrollIntoView:true});
   }));
  }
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
   EditorState.transactionFilter.of(tr=>{
    if(tr.startState.doc===focusGuard?.doc&&
       performance.now()<focusGuard.until&&tr.isUserEvent('select')&&!tr.docChanged&&
       tr.selection?.main.empty&&tr.selection.main.head===0&&tr.startState.selection.main.to>0)
     return {selection:tr.startState.selection};
    return tr;
   }),
   EditorView.contentAttributes.of({'aria-label':'Markdown 笔记',spellcheck:'false'}),
   EditorView.exceptionSink.of(report),
   styles.of(style==='inline'?inline:[]),
   keymap.of([
    {key:'Enter',run:continueList},
    {key:'Mod-e',run:()=>{preview(true);return true}},
    {key:'Mod-f',run:()=>{findText();return true}},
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
  disposed=true;clearTimeout(timer);view.destroy();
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
 t.onkeydown=e=>{
  if(e.key==='Escape'&&!e.isComposing){palette.hidden=true;if(!find.hidden)closeFind()}
  e.stopPropagation();
 };
 list.addEventListener('mousedown',e=>{
  const link=e.target.closest('.dz-token-link');
  if(!link?.dataset.url||e.button!==0||!e.ctrlKey||disposed)return;
  e.preventDefault();e.stopPropagation();
  Z.Utilities.Internal.copyTextToClipboard(link.dataset.url);toast('已复制链接');
 },true);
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
 function editSelection(fn){
  if(t.hidden)preview(false);
  const {from,to}=selectionRange();
  let a=from,b=to;
  const line=view.state.doc.lineAt(from);
  const token=[...mdTokens(line.text)].find(m=>{
   const x=line.from+m.index,y=x+m.token.length;
   return from===x&&to===y||from===x+m.len&&to===y-m.tail||from===to&&x<from&&from<y;
  });
  if(token){a=line.from+token.index;b=a+token.token.length}
  const raw=view.state.sliceDoc(a,b);
  const result=fn(raw,token);
  if(result==null||raw===result)return;
  replace(a,b,result,a,a+result.length);
 }
 function removeMarks(text,onlyColor=false){
  let pos=0,plain='';
  for(const {index,token,len,tail,style} of mdTokens(text)){
   plain+=text.slice(pos,index)+(style==='math'||onlyColor&&style!=='color'?token:token.slice(len,-tail));
   pos=index+token.length;
  }
  return plain+text.slice(pos);
 }
 function colorText(color){
  editSelection(text=>{
   text=removeMarks(text,true);
   if(!color)return text;
   if(!text){toast('请先选中文字');return}
   if(text.includes('<'))return toast('请选择纯文字');
   return text.split('\n').map(line=>line?'<span style="color:'+color+'">'+line+'</span>':'').join('\n');
  });
 }
 function addLink(){
  const url=prompt('链接地址','https://')?.trim();
  if(!url)return;
  if(!/^https?:\/\/[^\s()<>]+$/.test(url))return toast('请输入 HTTP 或 HTTPS 链接');
  editSelection((text,token)=>{
   const label=(token?.style==='link'?removeMarks(text):text)||url;
   if(/[\[\]\n]/.test(label))return toast('请选择不含方括号的单行文字');
   return '['+label+']('+url+')';
  });
 }
 function setHeading(level){
  if(t.hidden)preview(false);
  const {from,to,text}=view.state.doc.lineAt(selectionRange().head);
  replace(from,to,(level?'#'.repeat(level)+' ':'')+text.replace(/^#{1,6} /,''));
 }
 function tool(label,action,menu=false){
  const host=middle.children.length<7?middle:bar;
  const path=noteIcons[middle.children.length];
  const b=button(host,'',()=>{
   if(!menu)return action();
   // Native XUL popups can move Gecko's selection to the start of the note.
   const {doc,selection}=view.state;
   view.contentDOM.blur();
   popupMenu(b,p=>{
    p.addEventListener('command',()=>{
     if(!disposed&&doc===view.state.doc&&!selection.eq(view.state.selection))view.dispatch({selection});
    },true);
    action(menuBuilder(p));
   });
  },label);
  b.setAttribute('aria-label',label);
  if(menu)b.setAttribute('aria-haspopup','menu');
  b.onmousedown=e=>e.preventDefault();
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 20 20');svg.setAttribute('aria-hidden','true');
  const shape=document.createElementNS(svg.namespaceURI,'path');
  shape.setAttribute('fill','currentColor');shape.setAttribute('fill-rule','evenodd');shape.setAttribute('d',path);
  svg.append(shape);b.append(svg);
 }
 const find=row(bar,'dz-md-find');find.hidden=true;
 const query=input(find,'查找笔记','');query.setAttribute('aria-label','查找笔记');
 function match(backward){
  if(!query.value)return;
  const {from,to}=selectionRange(),text=mdText(),needle=query.value;
  const start=backward?from-1:to;
  let at=backward?(start<0?-1:text.lastIndexOf(needle,start)):text.indexOf(needle,start);
  if(at<0)at=backward?text.lastIndexOf(needle):text.indexOf(needle);
  if(at<0){query.setAttribute('aria-invalid','true');return}
  query.removeAttribute('aria-invalid');
  if(t.hidden)preview(false,false);
  view.dispatch({selection:{anchor:at,head:at+needle.length},scrollIntoView:true});
  view.focus();
 }
 function closeFind(){find.hidden=true;middle.hidden=false;if(t.hidden)out.focus();else view.focus()}
 function findText(){
  const {from,to}=selectionRange();
  if(to>from&&to-from<120)query.value=view.state.sliceDoc(from,to);
  middle.hidden=true;find.hidden=false;query.focus();query.select();
 }
 query.oninput=()=>query.removeAttribute('aria-invalid');
 query.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Enter'){e.preventDefault();match(e.shiftKey)}
  if(e.key==='Escape'){e.stopPropagation();closeFind()}
 };
 for(const [text,title,run] of [['↑','上一个',()=>match(true)],['↓','下一个',()=>match(false)],['×','关闭查找',closeFind]])
  button(find,text,run,title).setAttribute('aria-label',title);
 tool('格式化文本',m=>{
  for(const [i,label] of ['正文','一级标题','二级标题','三级标题'].entries())m.add(label,()=>setHeading(i));
  m.line();for(const label of labels)m.add(label,()=>cmd(label));
 },true);
 tool('文字颜色',m=>{
  for(const [key,label] of [['','默认'],['#d64040','红色'],['#2875d0','蓝色'],['#258555','绿色'],['#9454c5','紫色']])
   m.add(label,()=>colorText(key));
 },true);
 tool('高亮文本',()=>cmd('高亮'));
 tool('清除格式',()=>editSelection(text=>removeMarks(text)));
 tool('添加链接',addLink);
 tool('引用当前 PDF',()=>t.insertCitation(selection()||{src:source(),text:''}));
 tool('查找笔记',findText);
 tool('更多笔记操作',m=>editorMenu?.(m),true);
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
function noteMenuLabels(items,title){
 const names=items.map(n=>(title(n)||'空白笔记').slice(0,50));
 const counts=new Map(),seen=new Map();
 for(const name of names)counts.set(name,(counts.get(name)||0)+1);
 return names.map(name=>{
  if(counts.get(name)===1)return name;
  const index=(seen.get(name)||0)+1;seen.set(name,index);
  return name+' ('+index+')';
 });
}
function markdownMenu(m,a){
 const start=text=>{if(current()!==a)return;createMarkdown(a,text);render()};
 m.add('新建阅读笔记',()=>start('# '+fileName(a)+'\n\n'));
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
 if(all.length)m.group('切换笔记',sub=>{
  const names=noteMenuLabels(all,spaceNoteTitle);
  all.forEach((n,i)=>sub.add(names[i],()=>{
   if(current()!==a||docInfo(a).markdown===n.id)return;
   docInfo(a).markdown=n.id;render();
  },docInfo(a).markdown===n.id));
 });
}
function templates(){
 return [...(state.templates||[]),['精读','## 研究问题\n\n## 方法\n\n## 实验与证据\n\n## 局限与思考\n\n'],['复现','## 数据集\n\n## 训练配置\n\n## 结果\n\n| 指标 | 原文 | 复现 |\n| --- | --- | --- |\n|  |  |  |\n\n## 误差分析\n']];
}
