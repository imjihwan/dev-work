from pathlib import Path
import re
import subprocess
import sys
from PIL import Image,ImageDraw,ImageFont

root=Path(__file__).resolve().parent.parent
main=Path('C:/cylamo/src/main.cpp').read_text(encoding='utf-8')
arrays=re.findall(r'static constexpr uint8_t uint8_t_id\w*\[\] PROGMEM = \{.*?\};',main,re.S)
glyphs=re.findall(r'static const font::Glyph font_glyph_id\w*\[\] = \{.*?\};',main,re.S)
constructors=re.findall(r'new\((font_\w+)\) font::Font\(([^;]+)\);',main)
assert len(arrays)==len(glyphs)==len(constructors)==6
header='#pragma once\n#define PROGMEM\nusing namespace esphome;\n'+'\n'.join(arrays+glyphs)+'\n'
header+='\n'.join(f'font::Font {name}({args});' for name,args in constructors)
(root/'simulator/fonts.generated.h').write_text(header,encoding='utf-8')
subprocess.run([sys.executable,'-m','ziglang','c++','-std=c++17','-O2','-Isimulator','simulator/run.cpp','-o','simulator/render.exe'],cwd=root,check=True)
out=root/'simulator/output-review'
result=subprocess.run([str(root/'simulator/render.exe')],cwd=root,check=True,capture_output=True,encoding='utf-8')
print(result.stdout)
assert 'MISSING_GLYPH' not in result.stderr,result.stderr
for ppm in out.glob('*.ppm'):Image.open(ppm).save(ppm.with_suffix('.png'))
for page,start in enumerate(range(0,30,6)):
 sheet=Image.new('RGB',(984,3*510),'#27272b');draw=ImageDraw.Draw(sheet)
 for i in range(start,start+6):
  x=12+(i-start)%2*492;y=(i-start)//2*510
  draw.text((x,y+4),f'Scenario {i}',fill='white')
  sheet.paste(Image.open(out/f'{i}.png'),(x,y+25))
 sheet.save(out/f'contact-{page+1}.png')
import csv,json
from collections import defaultdict
rows=list(csv.DictReader((out/'report.tsv').open(encoding='utf-8'),delimiter='\t'));groups=defaultdict(list)
for row in rows:
 for key in ['x','y','w','h','clipped']:row[key]=int(row[key])
 groups[row['scene']].append(row)
errors=[]
for scene,items in groups.items():
 for i,a in enumerate(items):
  if a['clipped']:errors.append([scene,'clipped',a['text']])
  for b in items[i+1:]:
   if max(a['x'],b['x'])<min(a['x']+a['w'],b['x']+b['w']) and max(a['y'],b['y'])<min(a['y']+a['h'],b['y']+b['h']):errors.append([scene,'overlap',a['text'],b['text']])
print('Visual audit:',errors);assert not errors
(root/'dist').mkdir(exist_ok=True)
Image.open(out/'2.png').save(root/'dist/preview.png')
(out/'audit.json').write_text(json.dumps({'scenes':len(groups),'touch_checks':6,'text_runs':len(rows),'errors':errors},indent=2))
