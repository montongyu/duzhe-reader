const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync('src/'+f+'.js','utf8');
const test=(files,checks)=>vm.runInNewContext(files.map(read).join('\n')+'\n'+checks,{assert,console,structuredClone});
test(['board'],`
let activeBoard=null,save=()=>{},toast=()=>{},uid=()=>String(++id),id=0;
const b={id:'b',x:0,y:0,zoom:1,nodes:[],edges:[]},board=()=>b;
insert({text:'draft'});undo(b);assert.equal(b.nodes.length,0);
undo(b,true);assert.equal(b.nodes[0].text,'draft');
`);
console.log('Local tests OK');
