from pathlib import Path
import gzip,sys
root=Path(__file__).resolve().parents[1]
out=root/'BloomPanel'
def data(name,blob):
    with (out/(name+'.cpp')).open('w') as f:
        f.write('extern const unsigned char '+name+'[]=\n')
        for i in range(0,len(blob),128):
            f.write('"'+''.join('\\%03o'%v for v in blob[i:i+128])+'"\n')
        f.write(';\nextern const unsigned int '+name+'Len=sizeof('+name+')-1;\n')
if (root/'RecipeDesk.html').exists():
    data('web',gzip.compress((root/'RecipeDesk.html').read_bytes(),mtime=0))
if '--font' in sys.argv:
    from PIL import ImageFont,Image,ImageDraw
    font=ImageFont.truetype('C:/Windows/Fonts/NotoSansKR-VF.ttf',29)
    font.set_variation_by_name('Bold')
    bits=bytearray()
    data('glyphAdvance',bytes(max(7,round(font.getlength(chr(i)))) for i in range(32,127)))
    for n in [*range(32,127),*range(0xac00,0xd7a4)]:
        im=Image.new('L',(32,32))
        ImageDraw.Draw(im).text((16,26),chr(n),font=font,anchor='ms',fill=255)
        values=im.tobytes().translate(bytes(round(i/85) for i in range(256)))
        bits.extend((a<<6)|(b<<4)|(c<<2)|d for a,b,c,d in zip(*(values[i::4] for i in range(4))))
    data('glyph',bits)
