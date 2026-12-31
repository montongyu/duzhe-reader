// One image per page. All PDF syntax is ASCII; offsets count binary JPEG bytes.
function imagePDF(c){
 const w=c.width,h=c.height,scale=Math.min(1,14000/Math.max(w,h)),pw=Math.round(w*scale),ph=Math.round(h*scale);
 const jpeg=atob(c.toDataURL('image/jpeg',.96).split(',')[1]);
 const content='q '+pw+' 0 0 '+ph+' 0 0 cm /Board Do Q\n';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pw+' '+ph+'] /Resources << /XObject << /Board 4 0 R >> >> /Contents 5 0 R >>',
 '<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n'+jpeg+'\nendstream',
 '<< /Length '+content.length+' >>\nstream\n'+content+'endstream'];
 let result='%PDF-1.4\n%\xED\xEC\xEB\xEA\n',index='xref\n0 6\n0000000000 65535 f \n';
 objects.forEach((obj,i)=>{index+=String(result.length).padStart(10,'0')+' 00000 n \n';result+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'});
 result+=index+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+result.length+'\n%%EOF\n';
 return Uint8Array.from(result,c=>c.charCodeAt(0));
}
async function noteIndex(){
 let files=await allPDF();
 await Z.Items.loadDataTypes(files,['childItems','itemData']);
 const anns=files.flatMap(f=>f.getAnnotations());
 await Z.Items.loadDataTypes(anns,['annotation','annotationDeferred']);
 return files.flatMap(f=>entries(f));
}
