// Keep the editor private to the reader and emit the licenses of bundled dependencies.
const fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild');
const result=esbuild.buildSync({
 stdin:{contents:[
  "export {EditorView,Decoration,WidgetType,keymap} from '@codemirror/view'",
  "export {StateField,StateEffect,EditorState,Compartment} from '@codemirror/state'",
  "export {history,historyKeymap,defaultKeymap,undo,redo,isolateHistory} from '@codemirror/commands'"
 ].join('\n'),resolveDir:path.resolve('work')},
 bundle:true,format:'iife',globalName:'dzCM',write:false,minify:true,
 target:'firefox128',metafile:true,legalComments:'inline'
});
// The host is a XUL document. Editor nodes must be created in the HTML namespace.
const js=result.outputFiles[0].text.replaceAll('document.createElement(', 'document.createElementNS("http://www.w3.org/1999/xhtml",');
fs.writeFileSync('work/editor.js',js);
const licenses=new Map();
for(const name of Object.keys(result.metafile.inputs)){
 const match=name.match(/^(.*?node_modules\/((?:@[^/]+\/)?[^/]+))\//);
 if(!match||licenses.has(match[2]))continue;
 const dir=match[1],file=fs.readdirSync(dir).find(p=>/^license(?:\.md|\.txt)?$/i.test(p));
 if(!file)throw Error('Missing license '+dir);
 licenses.set(match[2],match[2]+'\n'+fs.readFileSync(path.join(dir,file),'utf8'));
}
fs.writeFileSync('work/editor-licenses.txt',[...licenses.values()].join('\n\n'));
