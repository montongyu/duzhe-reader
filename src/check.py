from pathlib import Path
import hashlib,os,json
base=Path.home()/'Zotero'
app=Path(os.environ['APPDATA'])/'Zotero/Zotero'
prog=Path('C:/Program Files/Zotero')
files=[base/'zotero.sqlite',app/'profiles.ini',prog/'zotero.exe',prog/'app/omni.ja',prog/'app/application.ini']
def state(f):return [f.stat().st_size,f.stat().st_mtime_ns]
s={str(f):state(f)+[hashlib.sha256(f.read_bytes()).hexdigest()] for f in files}
for f in (base/'storage').rglob('*'):
 if f.is_file():s[str(f)]=state(f)
p=Path('work/baseline.json')
if not p.exists():p.write_text(json.dumps(s))
orig=json.loads(p.read_text())
print(len(s),'changed',sum(s.get(k)!=orig.get(k) for k in s.keys()|orig.keys()))
