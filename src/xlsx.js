// Local OOXML export. Strings are literal inline cells and never formulas.
function zipParts(parts){
 const enc=new TextEncoder(),data=[],directory=[];
 const table=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n});
 const u16=n=>[n&255,(n>>>8)&255],u32=n=>[...u16(n),...u16(n>>>16)];
 let offset=0;
 for(const [path,value] of Object.entries(parts)){
  const name=enc.encode(path),bytes=typeof value==='string'?enc.encode(value):value;
  let crc=-1;for(const x of bytes)crc=(crc>>>8)^table[(crc^x)&255];
  const h=[...u16(20),0,0,0,0,0,0,33,0,...u32(~crc),...u32(bytes.length),...u32(bytes.length),...u16(name.length),0,0];
  const local=Uint8Array.of(80,75,3,4,...h,...name);
  data.push(local,bytes);
  directory.push(Uint8Array.of(80,75,1,2,20,0,...h,...new Array(10).fill(0),...u32(offset),...name));
  offset+=local.length+bytes.length;
 }
 const size=directory.reduce((s,p)=>s+p.length,0),count=u16(directory.length);
 const result=new Uint8Array(offset+size+22);let pos=0;
 for(const bytes of [...data,...directory]){result.set(bytes,pos);pos+=bytes.length}
 result.set([80,75,5,6,0,0,0,0,...count,...count,...u32(size),...u32(offset),0,0],pos);return result;
}
function gridWorkbook(g){
 const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const types='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 const relationships=links=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+links.map(([type,target],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
 const parts={};
 parts['_rels/.rels']=relationships([['officeDocument','xl/workbook.xml']]);
 parts['xl/workbook.xml']='<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="论文对比" sheetId="1" r:id="rId1"/></sheets></workbook>';
 parts['xl/_rels/workbook.xml.rels']=relationships([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]);
 parts['xl/styles.xml']='<styleSheet xmlns="'+main+'"><fonts count="2"><font><sz val="10"/><name val="Microsoft YaHei"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF355779"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf xfId="0" fontId="0" fillId="0" borderId="0" numFmtId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf xfId="0" fontId="1" fillId="2" borderId="0" numFmtId="0" applyFill="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/_x([\da-f]{4})_/gi,'_x005F_x$1_').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 function column(n){let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s}
 const rows=gridRows(g),last=column(rows[0].length-1);
 if(rows[0].length>16384||rows.length>1048576)throw Error('表格超过 Excel 行列上限');
 const items=rows.map((row,i)=>'<row r="'+(i+1)+'"'+(i?'':' ht="24" customHeight="1"')+'>'+row.map((v,j)=>{
  if(String(v??'').length>32767)throw Error('单元格内容超过 Excel 上限，请导出 CSV');
  const tag='<c r="'+column(j)+(i+1)+'" s="'+(i?0:1)+'"';
  return i&&j>=2&&/^-?(0|[1-9]\d*)(\.\d+)?$/.test(v)&&String(v).length<=15?tag+'><v>'+v+'</v></c>':tag+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
 }).join('')+'</row>').join('');
 parts['xl/worksheets/sheet1.xml']='<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="48" customWidth="1"/><col min="2" max="2" width="22" customWidth="1"/><col min="3" max="3" width="12" customWidth="1"/><col min="4" max="16384" width="36" customWidth="1"/></cols><sheetData>'+items+'</sheetData><autoFilter ref="A1:'+last+rows.length+'"/></worksheet>';
 parts['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+[['workbook','sheet.main'],['worksheets/sheet1','worksheet'],['styles','styles']].map(([path,type])=>'<Override PartName="/xl/'+path+'.xml" ContentType="'+types+type+'+xml"/>').join('')+'</Types>';
 return zipParts(parts);
}
