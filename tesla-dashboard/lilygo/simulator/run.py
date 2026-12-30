from pathlib import Path
import os
import re
import subprocess
import sys
from PIL import Image,ImageDraw,ImageFont

root=Path(__file__).resolve().parent.parent
build=Path(os.environ.get("TESLA_DASH_BUILD_PATH", "C:/cyldash"))
main=(build/'src/main.cpp').read_text(encoding='utf-8')
arrays=re.findall(r'static constexpr uint8_t uint8_t_id\w*\[\] PROGMEM = \{.*?\};',main,re.S)
glyphs=re.findall(r'static const font::Glyph font_glyph_id\w*\[\] = \{.*?\};',main,re.S)
constructors=re.findall(r'new\((font_\w+)\) font::Font\(([^;]+)\);',main)
assert len(arrays)==len(glyphs)==len(constructors)==7
header='#pragma once\n#define PROGMEM\nusing namespace esphome;\n'+'\n'.join(arrays+glyphs)+'\n'
header+='\n'.join(f'font::Font {name}({args});' for name,args in constructors)
(root/'simulator/fonts.generated.h').write_text(header,encoding='utf-8')
subprocess.run([sys.executable,'-m','ziglang','c++','-std=c++17','-O2','-Isimulator','simulator/run.cpp','-o','simulator/render.exe'],cwd=root,check=True)
out=root/'simulator'/('output-'+(sys.argv[1] if len(sys.argv)>1 else 'current'))
result=subprocess.run([str(root/'simulator/render.exe'),str(out)],cwd=root,check=False,capture_output=True,encoding='utf-8')
print(result.stdout,end='')
if result.returncode:
    print(result.stderr, file=sys.stderr)
    result.check_returncode()
if 'MISSING_GLYPH' in result.stderr:
    raise RuntimeError(result.stderr)
for ppm in out.glob('*.ppm'):
    Image.open(ppm).save(ppm.with_suffix('.png'))
font=ImageFont.truetype(str(root/'fonts/Pretendard-Medium.ttf'),16)
names=['Disconnected','Parked / zero','Normal / 88','Low battery / 120','Maximum digits / 350','Regen -35 kW','Power / navigation','Long destination / -150','Temperature / tires','Missing nav / power','Stale data','Range only','0 kW / battery only','Left settings','Right settings','Appearance','Searching','Pairing','Pairing failed','Moving / pairing blocked','Battery 39%','Battery 40%','Battery 79%','Battery 80%']
for page,start in enumerate(range(0,24,5)):
    sheet=Image.new('RGB',(1320,5*216+24),'#303238');d=ImageDraw.Draw(sheet)
    for row,scene in enumerate(range(start,min(start+5,24))):
        for col,theme in enumerate(['dark','light']):
            x=12+col*652;y=12+row*216
            d.text((x,y),names[scene]+' / '+theme,font=font,fill='#e7e9ef')
            sheet.paste(Image.open(out/f'{theme}-{scene}.png'),(x,y+24))
    sheet.save(out/f'contact-{page+1}.png')
rows=out.joinpath('report.tsv').read_text(encoding='utf-8').splitlines()[1:]
clipped=[r for r in rows if int(r.split('\t')[-1])]
print(f'Contact sheets: {out}; clipped text runs: {len(clipped)}')
for r in clipped:print(r)

frames=[Image.open(out/f"motion-{i}.png") for i in range(45)]
(root/"dist").mkdir(exist_ok=True)
frames[0].save(root/"dist/speed-motion.gif",save_all=True,append_images=frames[1:],duration=80,loop=0)

# Every text rectangle must remain separate, including demo overlays.
from collections import defaultdict
scenes=defaultdict(list)
for row in rows:
    fields=row.split('\t')
    if len(fields)==7:scenes[fields[0]].append((fields[1],*map(int,fields[2:6])))
for scene,boxes in scenes.items():
    for i,(a,x,y,w,h) in enumerate(boxes):
        for b,X,Y,W,H in boxes[i+1:]:
            assert min(x+w,X+W)<=max(x,X) or min(y+h,Y+H)<=max(y,Y),(scene,a,b)
assert not clipped,clipped
print('Text overlap and clipping checks passed for all reported scenes.')
