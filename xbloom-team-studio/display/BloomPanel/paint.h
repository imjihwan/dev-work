#pragma once
extern const unsigned char glyphAdvance[];
static int stepOf(int i){return i<95?glyphAdvance[i]:28;}
static int widthText(const char *s){
 int w=0;while(*s){int i=letter(s);if(i<0)return -1;w+=stepOf(i);}return w;
}
static uint16_t rgb(uint32_t c){return __builtin_bswap16(((c>>8)&0xf800)|((c>>5)&0x7e0)|((c>>3)&31));}
static void dot(int x,int y,uint16_t c){
 if(unsigned(x)<640&&unsigned(y)<180)pixels[(639-x)*180+y]=c;
}
static void blend(int x,int y,uint16_t c,int a){
 if(a<=0||unsigned(x)>=640||unsigned(y)>=180)return;
 if(a>=255){dot(x,y,c);return;}
 uint16_t &p=pixels[(639-x)*180+y];
 unsigned back=__builtin_bswap16(p),front=__builtin_bswap16(c);
 unsigned rb=(((back&0xf800)*(256-a)+(front&0xf800)*a+0x40000)>>8)&0xf800;
 rb|=((back&31)*(256-a)+(front&31)*a+128)>>8;
 unsigned g=(((back&0x7e0)*(256-a)+(front&0x7e0)*a+0x1000)>>8)&0x7e0;
 p=__builtin_bswap16(rb|g);
}
static void box(int x,int y,int w,int h,uint32_t color,int r=0){
 uint16_t c=rgb(color);r=min(r,min(w,h)/2);
 for(int i=0;i<w;i++)for(int j=0;j<h;j++){
   int a=max(0,r-min(i,w-i-1)),b=max(0,r-min(j,h-j-1));
   if(!a||!b||a*a+b*b<=r*r)dot(x+i,y+j,c);
 }
}
static int textSize(const String &s,int size,int limit){
 int w=widthText(s.c_str());return w<=0?0:min(size,limit*32/w);
}
static int textWidth(const String &s,int size){return widthText(s.c_str())*size/32;}
enum Face:uint8_t {AutoFace,MediumFace,SemiFace,BoldFace};
extern const unsigned short uiCodes[];
extern const int uiCount;
extern const unsigned char uiGlyphs[];
static int uiIndex(int id){
 if(id<95)return id;
 int l=0,h=uiCount;
 while(l<h){int m=(l+h)/2;if(uiCodes[m]<id)l=m+1;else h=m;}
 return l<uiCount&&uiCodes[l]==id?95+l:-1;
}
static void label(int cx,int cy,const String &s,int size=30,uint32_t color=0xffffff,int maxW=600,Face face=AutoFace){
 if(face==AutoFace)face=size<=19?MediumFace:size<=22?SemiFace:BoldFace;
 size=textSize(s,size,maxW);if(!size)return;
 int left=cx-textWidth(s,size)/2;
 auto c=rgb(color);const char *p=s.c_str();int dx=0;
 while(*p){
   int i=letter(p),adv=stepOf(i);
   int alt=face==BoldFace?-1:uiIndex(i);
   const uint8_t *g=alt<0?glyph+256*i:uiGlyphs+512*(alt+(face==SemiFace?95+uiCount:0));
   int x0=left+((2*dx+adv-32)*size)/64;
   for(int y=0;y<size;y++)for(int x=0;x<size;x++){
     int alpha=0;
     for(int sy=0;sy<2;sy++)for(int sx=0;sx<2;sx++){
       int u=((4*x+1+2*sx)*8)/size,v=((4*y+1+2*sy)*8)/size;
       alpha+=alt<0?5*((g[v*8+u/4]>>(6-2*(u%4)))&3):((g[v*16+u/2]>>(4-4*(u%2)))&15);
     }
     blend(x0+x,cy-size/2+y,c,(alpha*17+2)/4);
   }
   dx+=adv;
 }
}
static void leftText(int x,int y,const String& s,int size,uint32_t c,int limit=600,Face face=AutoFace){
 size=textSize(s,size,limit);label(x+textWidth(s,size)/2,y,s,size,c,limit,face);
}
// Two curved lobes with an S-shaped gap, rotated together as one coffee bean.
static void bean(int cx,int cy,int r,uint32_t one,uint32_t two){
 for(int i=-r;i<=r;i++)for(int j=-r;j<=r;j++){
   int pos=0,neg=0;
   for(int a=0;a<2;a++)for(int b=0;b<2;b++){
     float x=(i+a*.5f-.25f)/r,y=(j+b*.5f-.25f)/r;
     float u=.819f*x+.574f*y,v=-.574f*x+.819f*y;
     if(u*u*1.92f+v*v>1)continue;
     float cut=u+.54f*v*(1-v*v);
     if(cut>.067f)pos++;else if(cut<-.067f)neg++;
   }
   if(pos||neg)blend(cx+i,cy+j,rgb(pos?two:one),64*(pos+neg));
 }
}
