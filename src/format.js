// No content from notes is parsed as HTML in the privileged window.
function formatted(target,text,refs){
 target.replaceChildren();
 let group,previous;
 for(const {kind,body,prefix} of mdLines(String(text||''),true)){
  const value=body.slice(prefix.length);
  const src=kind==='cite'&&refs?.[Number(body.slice(1,body.indexOf(']')))-1];
  if(kind==='code'){
   const code=body.split('\n').slice(1);
   if(/^\x60{3}/.test(code.at(-1)))code.pop();
   el('pre',target,'dz-code',code.join('\n'));
  }else if(kind==='equation'){
   renderMath(el('div',target,'dz-equation'),body,true);
  }else if(kind==='rule')el('hr',target,'dz-md-rule');
  else if(src)button(target,body,()=>jump(src),citation(src),'dz-cite');
  else if(kind==='quote'){
   if(previous!==kind)group=el('blockquote',target);
   inlineText(el('div',group),value);
  }else if(kind==='list'||kind==='ordered'){
   if(previous!==kind)group=el(kind==='list'?'ul':'ol',target);
   const item=el('li',group);
   if(kind==='ordered')item.value=parseInt(prefix,10);
   inlineText(item,value);
  }else if(kind==='task'){
   const task=el('div',target,'dz-task'),checked=/\[x\]/i.test(prefix);
   const input=el('input',task);input.type='checkbox';input.disabled=true;input.checked=checked;
   inlineText(el('span',task,checked?'dz-token-done':''),value);
  }else if(kind==='table'){
   const table=el('table',target,'dz-md');
   body.split('\n').forEach((row,i)=>{
    if(i===1)return;
    const tr=el('tr',table);
    for(const cell of row.trim().slice(1,-1).split('|'))inlineText(el(i?'td':'th',tr),cell.trim());
   });
  }else inlineText(el(kind.startsWith('h')?kind:'div',target),value||'\u00a0');
  previous=kind;
 }
}
function renderMath(target,token,displayMode=false){
 const source=displayMode?token.trim().slice(2,-2).trim():token.slice(1,-1);
 if(source&&source.length<2048){
  try{
    const raw=mathEngine.renderToString(source,{displayMode,output:'mathml',trust:false,maxExpand:250,maxSize:10,strict:'error'});
    const xml=new DOMParser().parseFromString(raw,'application/xml');
    const math=xml.getElementsByTagName('math')[0];
    if(math&&!math.querySelector('annotation-xml,mglyph,maction')&&
       Array.from(math.querySelectorAll('*')).every(x=>x.namespaceURI==='http://www.w3.org/1998/Math/MathML'&&
        Array.from(x.attributes).every(a=>!/^on|href|style|src/i.test(a.name)))){
     target.append(document.importNode(math,true));return;
    }
   }catch{}
 }
 target.append(document.createTextNode(token));
}
function inlineText(target,text){
 target.replaceChildren();
 text=String(text||'');
 let pos=0;
 const tags={bold:'strong',italic:'em',code:'code',strike:'del',highlight:'mark'};
 for(const {index,token,len,tail,style,color,url} of mdTokens(text)){
  if(index>pos)target.append(document.createTextNode(text.slice(pos,index)));
  if(style==='math')renderMath(target,token);
  else if(color)el('span',target,'',token.slice(len,-tail)).style.color=color;
  else if(style==='link'){
   const link=el('span',target,'dz-token-link',token.slice(len,-tail));
   link.title=url;link.dataset.url=url;
  }else el(tags[style],target,style==='highlight'?'dz-token-highlight':'',token.slice(len,-tail));
  pos=index+token.length;
 }
 if(pos<text.length)target.append(document.createTextNode(text.slice(pos)));
}
function formatTools(m,t){
 m.add('插入表格',()=>{
  t.hidden=false;t.focus();t.setRangeText('\n| 指标 | 结果 |\n| --- | --- |\n|   |   |\n',t.selectionStart,t.selectionEnd,'end');t.dispatchEvent(new Event('input'));
 });
 for(const [label,mark] of [['粗体','**'],['斜体','_'],['行内代码',String.fromCharCode(96)],['数学公式','$']]){
  m.add(label,()=>{
   const x=t.selectionStart,y=t.selectionEnd;t.hidden=false;t.focus();
   t.setRangeText(mark+t.value.slice(x,y)+mark,x,y,'end');
   t.setSelectionRange(x+mark.length,y+mark.length);
   t.dispatchEvent(new Event('input'));
  });
 }
}
async function pickImage(){
 const fp=new FilePicker();fp.init(window,'插入图片',fp.modeOpen);
 fp.appendFilter('图片','*.png;*.jpg;*.jpeg;*.webp');
 if(await fp.show()!==fp.returnOK)return;
 const ext=fp.file.split('.').at(-1).toLowerCase().replace(/^jpg$/,'jpeg');
 if(!['png','jpeg','webp'].includes(ext)||(await IOUtils.stat(fp.file)).size>6000000)throw Error('请选择小于 6 MB 的 PNG、JPEG 或 WebP 图片');
 const bytes=await IOUtils.read(fp.file);let data='';
 for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384));
 const src='data:image/'+ext+';base64,'+btoa(data);
 const img=el('img');img.src=src;await img.decode();return src;
}
function archiveNote(n){
 (state.noteTrash??=[]).unshift({...n,deletedAt:Date.now()});
 state.notes=state.notes.filter(t=>t!==n);save();
}
function recoverNote(n){
 if(!state.notes.some(t=>t.id===n.id)){delete n.deletedAt;state.notes.push(n)}
 state.noteTrash=state.noteTrash.filter(t=>t!==n);save();
}
function rememberNote(n){
 const d=n.layout||n,h=d.versions??=[];
 const value={text:n.text||'',tags:d.tags||'',image:d.image||''};
 if(h.length&&['text','tags','image'].every(k=>value[k]===h[0][k]))return;
 h.unshift({...value,time:Date.now()});h.length=Math.min(h.length,25);
}
function noteTools(m,n,t){
 const d=n.layout||n;
 noteDisplay(m,n,t);
 m.add('关联与反向引用',()=>showGraph('n'+n.id));
 if(!t.readOnly)m.group('格式',sub=>formatTools(sub,t));
 m.add('标签…',()=>{const tags=prompt('笔记标签',d.tags||'');if(tags===null)return;rememberNote(n);d.tags=tags.trim();render()});
 m.add('插入图片…',async()=>{const image=await pickImage();if(image){rememberNote(n);d.image=image;render()}});
 if(d.image)m.add('移除图片',()=>{rememberNote(n);delete d.image;render()});
 if(d.versions?.length&&!t.readOnly)m.group('历史版本',sub=>{
  for(const v of d.versions)sub.add(new Date(v.time).toLocaleString()+'  '+v.text.slice(0,30),async()=>{
   if(!confirm('恢复这个版本？当前内容会存入历史记录。'))return;
   rememberNote(n);Object.assign(d,{tags:v.tags,image:v.image});n.text=v.text;
   if(n.it){n.it.annotationComment=v.text;await n.it.saveTx()}
   render();
  });
 });
}
