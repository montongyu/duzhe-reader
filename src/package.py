from pathlib import Path
import zipfile,subprocess,shutil,sys
root=Path.cwd()
(root/'outputs').mkdir(exist_ok=True)
csc=Path(r'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe')
app=root/'work/release/读者'
app.mkdir(exist_ok=True,parents=True)
def build(name,dest,payload=False):
 args=[csc,'/nologo','/target:winexe','/codepage:65001','/win32icon:work/reader.ico','/reference:System.Drawing.dll,System.IO.Compression.dll,System.IO.Compression.FileSystem.dll,Microsoft.CSharp.dll','/out:'+str(dest)]
 if payload:args+=['/resource:'+str(root/'work/payload.zip')+',payload']
 subprocess.run(args+[root/'src'/name,root/'src/ReaderData.cs'],check=True)
build('LibraryTool.cs',app/'文库管理.exe')
build('Setup.cs',app/'卸载读者.exe')
if '--tools' in sys.argv:sys.exit()
shutil.copy('COPYING',app/'COPYING')
shutil.copy('work/node_modules/katex/LICENSE',app/'KaTeX-LICENSE.txt')
shutil.copy('work/editor-licenses.txt',app/'Editor-LICENSES.txt')
shutil.copy('README.md',app/'说明.md')
with zipfile.ZipFile(app/'runtime/app/omni.ja') as packed:
 script=packed.read('chrome/content/zotero/zoteroPane.js')
 assert b'suite.json' not in script and b'window.Duzhe=' in script
 assert b'DuzheReaderTest' not in packed.read('chrome/content/zotero/xpcom/zotero.js')
with zipfile.ZipFile(root/'work/payload.zip','w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
 for f in app.rglob('*'):
  if f.is_file():z.write(f,f.relative_to(app))
build('Setup.cs',root/'outputs/读者-安装程序.exe',True)
with zipfile.ZipFile('outputs/读者-工程.zip','w',zipfile.ZIP_DEFLATED) as z:
 for f in [*Path('src').glob('*'),Path('README.md'),Path('.gitignore'),Path('.gitattributes'),Path('work/package.json'),Path('work/package-lock.json')]:
  if f.is_file() and f.name!="smoke.js":z.write(f)
 z.write('COPYING')
