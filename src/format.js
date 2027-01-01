// No content from notes is parsed as HTML in the privileged window.
function formatted(target,text,refs){
 target.replaceChildren();
 const lines=String(text||'').split('\n');
 for(let i=0;i<lines.length;){
  const isRow=s=>/^\s*\|.*\|\s*$/.test(s||'');
  const raw=lines[i],cite=raw.match(/^\[(\d+)\]\s+(.+)$/);
  if(/^\x60{3}/.test(raw)){
   const code=[];i++;
   while(i<lines.length&&!/^\x60{3}/.test(lines[i]))code.push(lines[i++]);
   el('pre',target,'dz-code',code.join('\n'));i++;
  }else if(cite&&refs?.[Number(cite[1])-1]){
   const src=refs[Number(cite[1])-1];
   button(target,raw,()=>jump(src),citation(src),'dz-cite');i++;
  }else if(/^>\s?/.test(raw)){
   const q=el('blockquote',target);
   while(i<lines.length&&/^>/.test(lines[i]))inlineText(el('div',q),lines[i++].replace(/^>\s?/,''));
  }else if(/^\s*[-*+]\s+/.test(raw)){
   const ul=el('ul',target);
   while(i<lines.length&&/^\s*[-*+]\s+/.test(lines[i]))inlineText(el('li',ul),lines[i++].replace(/^\s*[-*+]\s+/,''));
  }else if(isRow(lines[i])&&/^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/.test(lines[i+1]||'')){
   const table=el('table',target,'dz-md'),start=i;
   while(i<lines.length&&isRow(lines[i])){
    if(i!==start+1){
     const tr=el('tr',table);
     for(const cell of lines[i].trim().slice(1,-1).split('|'))inlineText(el(i===start?'th':'td',tr),cell.trim());
    }
    i++;
   }
  }else{
   const title=lines[i].match(/^(#{1,4}) (.*)/);
   inlineText(el(title?'h'+title[1].length:'div',target),title?title[2]:lines[i]||'\u00a0');i++;
  }
 }
}
function inlineText(target,text){
 target.replaceChildren();
 const parts=String(text||'').split(/(\*\*[^*\n]+\*\*|_[^_\n]+_|\x60[^\x60\n]+\x60|\$[^$\n]+\$)/g);
 for(const p of parts){
  if(!p)continue;
  if(p.length>2&&p.startsWith('$')&&p.endsWith('$')&&p.length<2048){
   try{
    const raw=mathEngine.renderToString(p.slice(1,-1),{output:'mathml',trust:false,maxExpand:250,maxSize:10,strict:'error'});
    const xml=new DOMParser().parseFromString(raw,'application/xml');
    const math=xml.getElementsByTagName('math')[0];
    if(math&&!math.querySelector('annotation-xml,mglyph,maction')&&
       Array.from(math.querySelectorAll('*')).every(x=>x.namespaceURI==='http://www.w3.org/1998/Math/MathML'&&
        Array.from(x.attributes).every(a=>!/^on|href|style|src/i.test(a.name)))){
     target.append(document.importNode(math,true));continue;
    }
   }catch{}
  }
  if(p.length>4&&p.startsWith('**')&&p.endsWith('**'))el('strong',target,'',p.slice(2,-2));
  else if(p.length>2&&p.startsWith('_')&&p.endsWith('_'))el('em',target,'',p.slice(1,-1));
  else if(p.length>2&&p.charCodeAt(0)===96&&p.at(-1)===p[0])el('code',target,'',p.slice(1,-1));
  else target.append(document.createTextNode(p));
 }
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
