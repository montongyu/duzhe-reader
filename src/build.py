"""Duzhe local builder for Windows. Work from the project root."""
from pathlib import Path
import zipfile,os,re,shutil,subprocess,json,sys
root=Path.cwd()
base=Path(r'C:\Program Files\Zotero')
test='--test' in sys.argv
out=root/('work/trial' if test else 'work/release/读者')
dest=out/'runtime'
dest.mkdir(parents=True,exist_ok=True)
assert (base/'app/application.ini').read_text().find('Version=10.0.12')>=0
assert not dest.is_symlink() and dest.resolve().is_relative_to(root.resolve())
for item in base.iterdir():
 if item.name in ('fonts','app','hyphenation'):
  shutil.copytree(item,dest/item.name,ignore=shutil.ignore_patterns('omni.ja','application.ini'),dirs_exist_ok=True)
 if item.suffix in ('.dll','.list') or item.name in ('omni.ja','platform.ini','plugin-container.exe','plugin-container.exe.sig','crashhelper.exe'):
  shutil.copy2(item,dest/item.name)
env=dict(os.environ,NODE_PATH=str(root/'work/node_modules'))
subprocess.run(['node','src/brand.cjs',base/'zotero.exe',dest/'Duzhe.exe'],env=env,check=True)
subprocess.run([r'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe','/nologo','/target:winexe','/codepage:65001','/win32icon:work/reader.ico','/out:'+str(out/'读者.exe'),str(root/'src/Launcher.cs'),root/'src/ReaderData.cs',root/'src/LibraryTool.cs','/main:Launcher','/define:LAUNCHER','/reference:System.Drawing.dll,System.IO.Compression.dll,System.IO.Compression.FileSystem.dll'],check=True)
subprocess.run(['node','src/editorBundle.cjs'],env=env,check=True)
guid='duzhe-local@reader.invalid'
ini=(base/'app/application.ini').read_text().split('[AppUpdate]')[0].replace('zotero@zotero.org',guid).replace('Vendor=Zotero','Vendor=DuzheLocal').replace('Name=Zotero','Name=Duzhe').replace('EnableProfileMigrator=1','EnableProfileMigrator=0')
(dest/'app/application.ini').write_text(ini)
(dest/'distribution').mkdir(exist_ok=True)
(dest/'distribution/policies.json').write_text(json.dumps({'policies':{'DisableAppUpdate':True,'DisableTelemetry':True,'DisableFirefoxStudies':True}}))
local='DuzheReaderTest08' if test else 'DuzheReader'
if test:
 src=Path('src/Launcher.cs').read_text('utf8').replace('DuzheReader',local).replace('||p.MainWindowHandle!=IntPtr.Zero','')
 src=src.replace('var selected=ReaderData.Current(root);','var selected=root;')
 Path('work/Test.cs').write_text(src,'utf8')
 subprocess.run([r'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe','/nologo','/target:winexe','/codepage:65001','/win32icon:work/reader.ico','/out:'+str(out/'读者.exe'),str(root/'work/Test.cs'),root/'src/ReaderData.cs',root/'src/LibraryTool.cs','/main:Launcher','/define:LAUNCHER','/reference:System.Drawing.dll,System.IO.Compression.dll,System.IO.Compression.FileSystem.dll'],check=True)
prefs={k:False for k in ['extensions.zotero.'+x for x in ['httpServer.enabled','sync.autoSync','automaticScraperUpdates','firstRun2','autoRecognizeFiles','firstRunGuidance','proxies.autoRecognize']]+['app.update.enabled','app.update.auto','app.update.service.enabled','extensions.update.enabled','extensions.systemAddon.update.enabled','datareporting.healthreport.uploadEnabled','toolkit.telemetry.enabled','network.captive-portal-service.enabled','network.connectivity-service.enabled','app.normandy.enabled']}
prefs['extensions.zotero.trashAutoEmptyDays']=0
prefs['extensions.zotero.showPostUpgradeBanner']=False
prefs['intl.locale.requested']='zh-CN'
prefs['extensions.zotero.publications']='{"1":false}'
def patch(k,s):
 def once(old,new):
  nonlocal s
  assert old in s,(k,old)
  s=s.replace(old,new,1)
 if k=='resource/config.mjs':
  once('zotero@zotero.org',guid)
  once("CLIENT_NAME: 'Zotero'","CLIENT_NAME: '读者'")
 elif k=='defaults/preferences/zotero.js':
  s+='\n'+'\n'.join('pref('+json.dumps(a)+', '+json.dumps(b)+');' for a,b in prefs.items())+'\n'
 elif '/branding/brand.' in k:
  s=s.replace('Zotero','读者')
 elif k.endswith('/xpcom/zotero.js'):
  once('this.forceDataDir = options.forceDataDir;',f"""
    const dzRoot = PathUtils.join(Services.env.get('LOCALAPPDATA'), '{local}');
    const dzProfile = PathUtils.join(dzRoot,'Profile');
    if (OS.Constants.Path.profileDir.toLowerCase() != dzProfile.toLowerCase())
        throw new Error('读者需要从独立启动程序打开');
    Services.io.manageOfflineStatus = false;
    Services.io.offline = true;
    this.forceDataDir = PathUtils.join(Services.env.get('DUZHE_DATA_ROOT') || dzRoot,'Library');
    """)
  once('Zotero.Streamer.init();','// No push service')
  once('Zotero.Integration.init();','// Duzhe uses no Office IPC.')
  once('await Zotero.Server.init();','// Local connector disabled.')
  once('Zotero.VersionHeader.init();','// No upstream version header.')
  once('Zotero.HTTP.triggerProxyAuth();','// No proxy authentication needed.')
  once('Zotero.Sync.Runner = new Zotero.Sync.Runner_Module();','Zotero.Sync.Runner = new Zotero.Sync.Runner_Module(); Zotero.Sync.Runner.sync = async () => false;')
 elif k.endswith('/xpcom/dataDirectory.js'):
  a=s.index('get defaultDir()')
  b=s.index('\n  },',a)
  s=s[:a]+"""get defaultDir() {
    return PathUtils.join(Services.env.get("DUZHE_DATA_ROOT") || PathUtils.join(Services.env.get("LOCALAPPDATA"), "%s"), "Library");"""%local+s[b:]
  once('init: async function () {',"""init: async function () {
    if (Zotero.forceDataDir !== this.defaultDir) throw new Error('Invalid library');
    this._cache(this.defaultDir);
    return;""")
  once('choose: async function (forceQuitNow, useHomeDir, moreInfoCallback) {','choose: async function (forceQuitNow, useHomeDir, moreInfoCallback) { return false;')
  once('checkForMigration: async function (dataDir, newDir) {','checkForMigration: async function (dataDir, newDir) {return false;')
 elif k.endswith('/xpcom/standalone.js'):
  once('Services.io.offline = false;', 'Services.io.offline = true;')
 elif k.endswith('/xpcom/schema.js'):
  once('this.updateFromRepository = async function (mode = 0) {','this.updateFromRepository = async function (mode = 0) {return false;')
 elif k.endswith('/xpcom/preferencePanes.js'):
  for name in ('zotero-prefpane-account','zotero-subpane-reset-sync'):
   a=s.index("  {\n    id: '"+name+"'")
   b=s.index('\n  }',a)+4
   s=s[:a]+s[b+(s[b]==','):]
 elif k.endswith(('/collectionTree.js','/collectionViewItemTree.js')):
  # External drops always import copies, including Shift and Ctrl+Shift.
  for effect in ('move','link'):
   once('event.dataTransfer.dropEffect = "'+effect+'";','event.dataTransfer.dropEffect = "copy";')
  needle="if (dataType == 'application/x-moz-file') {"
  pos=s.rindex(needle)+len(needle)
  s=s[:pos]+"\n      dropEffect = 'copy';"+s[pos:]
  pos=s.index('// See note in onDragOver() above',pos)
  end=s.index('var targetLibraryID =',pos)
  s=s[:pos]+'// Keep the source file intact.\n      '+s[end:]
  if k.endswith('/collectionTree.js'):return s
  a=s.index("        let p = doc.createElement('p');",s.index('async _updateIntroText()'))
  b=s.index('        div.dataset.allowdrop = true;',a)
  s=s[:a]+"""        div.style.cssText="max-width:330px;text-align:center;line-height:1.65";
        div.textContent="";
"""+s[b:]
 elif k.endswith('/zoteroPane.js'):
  once('ZoteroPane.showPostUpgradeBanner();','// No upstream upgrade banner.')
  once('this.initSyncReminders = function (startup) {','this.initSyncReminders = function (startup) {return;')
  once('this.sync = function () {','this.sync = function () {return;')
  once('this.addAttachmentFromDialog = async function (link, parentItemID, files = null) {','this.addAttachmentFromDialog = async function (link, parentItemID, files = null) { link=false;')
  s+='\n;(()=>{\nconst css='+json.dumps(Path('src/ui.css').read_text('utf8'))+';\n'
  s+='const mathEngine=(()=>{const module={exports:{}},exports=module.exports;\n'+Path('work/node_modules/katex/dist/katex.min.js').read_text('utf8')+'\nreturn module.exports;})();\n'
  s+=Path('work/editor.js').read_text('utf8')+'\n'
  for name in ('shell','reading','storage','migration','library','format','inlineMarkdown','markdown','notes','canvasTools','mind','board','dock','graph','grid','xlsx','layout','export'):
   s+=Path('src/'+name+'.js').read_text('utf8')+'\n'
  if test:s+=Path('src/qa.js').read_text('utf8')+'\n'
  s+='boot().catch(report);\n})();\n'
  if test:s+='\n'+Path('src/regression.js').read_text('utf8')
 elif k.endswith('/tabs.js') and 'Zotero.appName' in s:
  s=s.replace('+ Zotero.appName;',"+ '读者';")
  once('this.unload = function (id) {','this.unload = function (id) { if(window.Duzhe?.compareTarget()?.tabID===id)return;')
 elif k.endswith('/zoteroPane.xhtml'):
  once('class="titlebar-icon"', 'class="titlebar-icon" style="background-size:contain;background-repeat:no-repeat;"')
  for id in ['zotero-tb-sync','checkForUpdates','zotero-tb-lookup']:
   once('id="'+id+'"','id="'+id+'" style="display:none !important"')
  once('ZoteroPane.openAboutDialog();',"alert('读者 4.1.3 · 本地版\\n基于 Zotero 10.0.12 开源代码定制\\nAGPL-3.0 · 非官方版本');")
 elif k.endswith('/preferences_advanced.xhtml'):
  once('<groupbox aria-label="&zotero.preferences.dataDir;">','<groupbox hidden="true" aria-label="&zotero.preferences.dataDir;">')
 elif k.endswith(('/zotero/zotero.svg','/zotero/z.svg')):
  s=Path('src/reader.svg').read_text('utf8')
 return s
with zipfile.ZipFile(base/'app/omni.ja') as z,zipfile.ZipFile(dest/'app/omni.ja','w',zipfile.ZIP_DEFLATED,compresslevel=2) as w:
 for k in z.namelist():
  d=z.read(k)
  if k=='resource/reader/pdf/web/viewer.mjs':
   # Supersample only when the normal PDF.js render fits its own budget.
   # Keep the viewport, selectable text, and the detail canvas at native scale.
   anchor=b'      if (this.#needsRestrictedScaling && this.enableDetailCanvas) {'
   assert d.count(anchor)==1, 'PDF.js scale hook changed'
   d=d.replace(anchor,b'''      if (!this.#needsRestrictedScaling && outputScale.sx < 2 &&
          document.documentElement.dataset.dzHd !== "off" && width * height <= 2500000) {
        const hd = new OutputScale();
        hd.sx = hd.sy = 2;
        if (!hd.limitCanvas(width, height, this.maxCanvasPixels, this.maxCanvasDim, this.capCanvasAreaFactor)) {
          outputScale.sx = outputScale.sy = 2;
        }
      }
'''+anchor)
  if k=='resource/reader/reader.css':
   d+=b'\n@media(max-width:910px){.toolbar .start,.toolbar .end,.toolbar .center{gap:1px!important;flex:none!important}.toolbar #numPages{margin-inline-end:27px!important}.toolbar{overflow-x:auto;scrollbar-width:none;scroll-padding-inline:26px}.toolbar #pageNumber{width:35px}.toolbar .divider{margin:0}} @media(max-width:730px){.toolbar .toolbar-button{width:25px!important;padding:2px!important}.toolbar{padding-inline:2px}} @media(max-width:560px){.toolbar .toolbar-button{box-sizing:border-box!important;width:22px!important;min-width:22px!important;padding:1px!important}.toolbar .end{padding-inline-end:0!important}.toolbar .custom-sections:empty{display:none}.toolbar .divider{display:none}.toolbar .start,.toolbar .center,.toolbar .end{gap:0!important}} .toolbar .dz-pan{flex:none;position:sticky;z-index:2;top:0;height:100%;width:22px;color:var(--fill-secondary);background:var(--material-background);border:none;padding:0;font:18px system-ui;-moz-window-dragging:no-drag}.toolbar .dz-pan:hover{color:var(--color-accent)}.toolbar .dz-pan[hidden]{display:none}.toolbar .dz-prev{left:0;box-shadow:6px 0 5px var(--material-background)}.toolbar .dz-next{right:0;box-shadow:-6px 0 5px var(--material-background)}'
  if k in ('resource/config.mjs','defaults/preferences/zotero.js','chrome/content/zotero/collectionTree.js') or '/branding/brand.' in k or k.startswith(('chrome/content/zotero/','chrome/skin/default/zotero/')) and k.endswith(('/xpcom/zotero.js','/xpcom/standalone.js','/xpcom/schema.js','/xpcom/dataDirectory.js','/xpcom/preferencePanes.js','/collectionViewItemTree.js','/zoteroPane.js','/tabs.js','/zoteroPane.xhtml','/preferences_advanced.xhtml','/zotero.svg','/z.svg')):
   d=patch(k,d.decode('utf8')).encode()
  w.writestr(k,d)
print('Built',out)





