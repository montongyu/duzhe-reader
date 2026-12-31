from pathlib import Path
import sys,re
v=sys.argv[1]
assert re.fullmatch(r'\d+\.\d+\.\d+',v)
p=Path('README.md')
old=re.search(r'读者 (\d+\.\d+\.\d+)',p.read_text('utf8'))[1]
for file in ['README.md','src/Launcher.cs','src/LibraryTool.cs','src/Setup.cs','src/build.py','src/brand.cjs']:
 p=Path(file)
 s=p.read_text('utf8').replace(old,v).replace('DuzheReaderTest04','DuzheReaderTest05')
 p.write_text(s,'utf8')
