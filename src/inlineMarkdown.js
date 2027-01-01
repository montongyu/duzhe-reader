// Source offsets always refer to CodeMirror's LF-normalized document.
// Decorations only change presentation. Markdown never becomes editable HTML.
function mdLines(text,all=false){
 const lines=text.split('\n'),blocks=[];
 let pos=0;
 const ends=[];
 for(let j=0;j<lines.length;j++)if(/^\s*\$\$\s*$/.test(lines[j]))ends.push(j);
 let end=0;
 for(let i=0;i<lines.length;){
  const first=i,raw=lines[i++],from=pos;
  let kind='',prefix='',heading;
  if(/^\x60{3}/.test(raw)){
   kind='code';
   while(i<lines.length&&!/^\x60{3}/.test(lines[i]))i++;
   if(i<lines.length)i++;
  }else if(/^\s*\|.*\|\s*$/.test(raw)&&/^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/.test(lines[i]||'')){
   kind='table';
   while(i<lines.length&&/^\s*\|.*\|\s*$/.test(lines[i]))i++;
  }else if(/^\s*\$\$\s*$/.test(raw)){
   while(end<ends.length&&ends[end]<=first)end++;
   if(end<ends.length){kind='equation';i=ends[end++]+1}
  }else if(/^\s*\$\$.+\$\$\s*$/.test(raw))kind='equation';
  else if(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(raw))kind='rule';
  else if((heading=raw.match(/^(#{1,6}) (.*)/))){
   kind='h'+heading[1].length;prefix=heading[1]+' ';
  }else if(/^>/.test(raw)){kind='quote';prefix=raw.match(/^>\s?/)[0]}
  else if(/^\s*[-*+]\s+/.test(raw)){
   prefix=raw.match(/^\s*[-*+]\s+(?:\[[ xX]\]\s+)?/)[0];
   kind=prefix.includes('[')?'task':'list';
  }else if(/^\s*\d{1,9}\.\s+/.test(raw)){kind='ordered';prefix=raw.match(/^\s*\d{1,9}\.\s+/)[0]}
  else if(/^\[\d+\]\s+.+/.test(raw))kind='cite';
  const body=i-first===1?raw:lines.slice(first,i).join('\n');
  pos+=body.length+1;
  if(all||body&&(kind||/[*_$\x60~=<\[]/.test(body)))blocks.push({from,to:pos-1,kind,prefix,body});
 }
 return blocks;
}
function* mdTokens(text){
 for(const m of text.matchAll(/<span style="color:#[a-fA-F0-9]{6}">[^<\n]+<\/span>|\[[^\[\]\n]+\]\(https?:\/\/[^\s()<>]+\)|\x60[^\x60\n]+\x60|\$[^$\n]+\$|\*\*[^*\n]+\*\*|__[^_\n]+__|(?<!\*)\*(?!\s)[^*\n]+(?<!\s)\*(?!\*)|(?<!\w)_(?!\s)[^_\n]+(?<!\s)_(?!\w)|~~[^~\n]+~~|==[^=\n]+==/g)){
  const token=m[0],pair=token.slice(0,2);
  if(token.startsWith('<')){
   yield {token,index:m.index,style:'color',color:token.match(/#[\da-f]{6}/i)[0],len:token.indexOf('>')+1,tail:7};continue;
  }
  if(token.startsWith('[')){
   const end=token.indexOf(']');
   yield {token,index:m.index,style:'link',len:1,tail:token.length-end,url:token.slice(end+2,-1)};continue;
  }
  const style=pair==='**'||pair==='__'?'bold':pair==='~~'?'strike':pair==='=='?'highlight':
   token[0]==='$'?'math':token.charCodeAt(0)===96?'code':'italic';
  const len=['bold','strike','highlight'].includes(style)?2:1;
  yield {token,index:m.index,style,len,tail:len};
 }
}
function mdStyle(n,guardFocus){
 const {EditorView,StateField,StateEffect,Decoration,WidgetType}=dzCM;
 const focus=StateEffect.define(),composition=StateEffect.define();
 function signal(view,effect){
  if(view.dom.isConnected&&view.state.field(field,false))view.dispatch({effects:effect});
 }
 class Rendered extends WidgetType{
  constructor(kind,text,from){super();Object.assign(this,{kind,text,from})}
  eq(other){return this.kind===other.kind&&this.text===other.text&&this.from===other.from}
  toDOM(view){
   const math=this.kind==='math',container=el(math||this.kind==='task'?'span':'div',null,'dz-rendered dz-'+this.kind+'-render');
   if(this.kind==='task'){
    const input=el('input',container);input.type='checkbox';input.checked=/\[x\]/i.test(this.text);
    input.setAttribute('aria-label','完成任务');
    input.onchange=()=>{
     const at=this.from+this.text.indexOf('[')+1;
     view.dispatch({changes:{from:at,to:at+1,insert:input.checked?'x':' '},userEvent:'input',annotations:dzCM.isolateHistory.of('full')});
    };
    return container;
   }
   if(math)inlineText(container,this.text);
   else formatted(container,this.text);
   container.onmousedown=e=>{
    if(e.button!==0)return;
    e.preventDefault();e.stopPropagation();
    let offset=math?1:0;
    const tr=e.target.closest('tr');
    if(tr){
     const row=[...container.querySelectorAll('tr')].indexOf(tr),lines=this.text.split('\n');
     const index=row===0?0:row+1;
     offset=lines.slice(0,index).reduce((len,s)=>len+s.length+1,0);
     const col=e.target.closest('td,th')?.cellIndex||0;
     for(let i=0;i<=col;i++)offset=this.text.indexOf('|',offset)+1;
    }else if(this.kind==='equation')offset=this.text.indexOf('$$')+2;
    else if(this.kind==='code')offset=Math.max(0,this.text.indexOf('\n')+1);
    guardFocus();
    view.focus();
    view.dispatch({selection:{anchor:this.from+offset},scrollIntoView:true});
   };
   return container;
  }
 }
 const hide=Decoration.replace({});
 const line=kind=>Decoration.line({class:'dz-line-'+kind});
 const mark=name=>Decoration.mark({class:'dz-token-'+name});
 function decorate(s,blocks,focused){
  const {from:a,to:z}=s.selection.main,inside=(x,y)=>focused&&a<=y&&z>=x;
  const spans=[];
  for(const {from,to,kind,prefix,body} of blocks){
   const active=inside(from,to);
   if(['table','code','equation','rule'].includes(kind)){
    if(!active){
     spans.push(Decoration.replace({widget:new Rendered(kind,body,from),block:true,inclusive:false}).range(from,to));
    }else{
     let pos=from;
     for(const row of body.split('\n')){spans.push(line('raw').range(pos));pos+=row.length+1}
    }
    continue;
   }
   if(kind==='cite'&&n.refs?.[Number(body.slice(1,body.indexOf(']')))-1]){
    spans.push(mark('cite').range(from,to));continue;
   }
   if(prefix){
    spans.push(line(kind).range(from));
    if(inside(from,from+prefix.length-1)&&!(kind.startsWith('h')&&a===from&&z===from))spans.push(mark('syntax').range(from,from+prefix.length));
    else if(kind==='task'){
     spans.push(Decoration.replace({widget:new Rendered('task',prefix,from)}).range(from,from+prefix.length));
     if(/\[x\]/i.test(prefix)&&to>from+prefix.length)spans.push(mark('done').range(from+prefix.length,to));
    }
    else if(kind==='ordered')spans.push(mark('number').range(from,from+prefix.length));
    else{
     spans.push(hide.range(from,from+prefix.length));
     if(kind==='list')spans.push(line('bullet').range(from));
    }
   }
   for(const {token,index,style,len,tail,color,url} of mdTokens(body.slice(prefix.length))){
    const x=from+prefix.length+index,y=x+token.length;
    const editing=inside(x+1,y-1);
    if(!editing&&style==='math'){
     spans.push(Decoration.replace({widget:new Rendered('math',token,x)}).range(x,y));continue;
    }
    const edge=editing?mark('syntax'):hide;
    const format=color?Decoration.mark({attributes:{style:'color:'+color}}):
     url?Decoration.mark({class:'dz-token-link',attributes:{title:url+' · Ctrl+单击复制链接','data-url':url}}):mark(style);
    spans.push(edge.range(x,x+len),format.range(x+len,y-tail),edge.range(y-tail,y));
   }
  }
  return Decoration.set(spans,true);
 }
 const field=StateField.define({
  create(s){
   const blocks=mdLines(s.doc.toString());
   return {blocks,focused:false,ranges:decorate(s,blocks,false)};
  },
  update(prev,tr){
   let {focused,blocks,composing}=prev;
   for(const e of tr.effects){
    if(e.is(focus))focused=e.value;
    if(e.is(composition))composing=e.value;
   }
   // Keep the DOM under the IME stable until the composition is committed.
   if(composing&&focused)return {focused,composing,blocks,ranges:prev.ranges.map(tr.changes)};
   if(!tr.docChanged&&!tr.selection&&focused===prev.focused&&!prev.composing)return prev;
   if(tr.docChanged||prev.composing)blocks=mdLines(tr.newDoc.toString());
   return {blocks,focused,ranges:decorate(tr.state,blocks,focused)};
  },
  provide:f=>EditorView.decorations.from(f,v=>v.ranges)
 });
 return [field,EditorView.domEventHandlers({
  focus:(e,v)=>{queueMicrotask(()=>signal(v,focus.of(true)))},
  blur:(e,v)=>{queueMicrotask(()=>signal(v,focus.of(false)))},
  compositionstart:(e,v)=>{signal(v,composition.of(true))},
  compositionend:(e,v)=>{queueMicrotask(()=>signal(v,composition.of(false)))}
 })];
}
