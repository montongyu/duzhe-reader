"""Verify local release in a unique fixture. Never install to a real user profile."""
import hashlib
import os
import subprocess
import tempfile
import zipfile
from pathlib import Path

project=Path.cwd().resolve()
stage=project/'work/release/读者'
output=project/'outputs'
installer=output/'读者-安装程序.exe'
case=Path(tempfile.mkdtemp(dir=project/'work',prefix='setup-qa-')).resolve()/'work/setup-test'
case.mkdir(parents=True)
(case/'fixture').write_text('isolated',encoding='utf8')
assert case.resolve().is_relative_to(project/'work')
install=case/'install'

def run(program):
 result=subprocess.run([str(program),'--test',str(case)],timeout=180,creationflags=subprocess.CREATE_NO_WINDOW)
 if result.returncode:
  error=case/'error.txt'
  raise RuntimeError(error.read_text(encoding='utf8')[:600] if error.is_file() else result.returncode)

def digest(file):
 with file.open('rb') as stream:
  return hashlib.file_digest(stream,'sha256').digest()

def compare():
 count=0
 for source in stage.rglob('*'):
  if source.is_file():
   dest=install/source.relative_to(stage)
   assert dest.is_file() and digest(source)==digest(dest),source.name
   count+=1
 assert (case/'desktop/读者.lnk').is_file()
 assert (case/'menu/文库管理.lnk').is_file()
 print('verified',count,'installed files',flush=True)

with zipfile.ZipFile(output/'读者-工程.zip') as z:
 assert z.testzip() is None
 assert all('src/'+name in z.namelist() for name in ['ReaderData.cs','build.py','grid.js','board.js','migration.js','qa.js','inlineMarkdown.js','editorBundle.cjs'])
with zipfile.ZipFile(stage/'runtime/app/omni.ja') as z:
 assert z.testzip() is None
 js=z.read('chrome/content/zotero/zoteroPane.js')
 assert b'runDuzheChecks' not in js and b'suite.json' not in js
 assert all(name in js for name in [b'function gridWorkbook',b'function verifyLibrary',b'function paperLayout',b'function markdownEditor'])
 assert b'roleList=' not in js and b'dz.rank(' not in js
 assert b'function mdStyle' in js and b'var dzCM=' in js
 assert b'dz-md-tools' in js and b'--dz-note-scale' in js and b'Noto Sans SC' in js
 assert b'dz-md-toggle' in js and b'dz-md-back' not in js and b'function legacyMarkdown' in js
 assert b'function applyInterfaceZoom' in js and b'state.libraryZoom' in js and b'dz-note-editor' in js
 assert b'dataset.dzHd === "on"' in z.read('resource/reader/pdf/web/viewer.mjs') and b'state.hdPDF' in js
 assert '@codemirror/view' in (stage/'Editor-LICENSES.txt').read_text('utf8')
 assert b'function openGrid' in js and b'function copySnapshot' in js
run(installer)
compare()
(install/'untouched.txt').write_bytes(b'old')
run(installer)
compare()
assert next(case.glob('install.previous-*/untouched.txt')).read_bytes()==b'old'
(install/'untouched.txt').write_bytes(b'new')
uninstaller=case/'卸载读者.exe'
uninstaller.write_bytes((install/'卸载读者.exe').read_bytes())
run(uninstaller)
assert (install/'untouched.txt').read_bytes()==b'new'
assert not (install/'读者.exe').exists()
assert not (case/'desktop/读者.lnk').exists()
print('verified setup, upgrade, uninstall, source ZIP, preserved unmanaged files')
