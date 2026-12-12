#pragma once
extern const unsigned char glyph[];
static spi_device_handle_t lcd;
static uint16_t *pixels;
static uint16_t *priorFrame=nullptr;
static volatile bool interruptSeen=false;
static void IRAM_ATTR touched(){interruptSeen=true;}
static void command(uint8_t code,const uint8_t* data=nullptr,int len=0){
 spi_transaction_t t={};t.cmd=2;t.addr=code<<8;t.tx_buffer=data;t.length=len*8;
 digitalWrite(12,LOW);ESP_ERROR_CHECK(spi_device_polling_transmit(lcd,&t));digitalWrite(12,HIGH);
}
static void screenInit(){
 pixels=(uint16_t*)ps_malloc(180*640*2);
 priorFrame=(uint16_t*)ps_malloc(180*640*2);
 if(!pixels){Serial.println("OPI PSRAM missing");abort();}
 pinMode(1,OUTPUT);digitalWrite(1,LOW);pinMode(12,OUTPUT);digitalWrite(12,HIGH);
 pinMode(16,OUTPUT);digitalWrite(16,HIGH);delay(130);digitalWrite(16,LOW);delay(130);digitalWrite(16,HIGH);delay(300);
 spi_bus_config_t b={};b.data0_io_num=13;b.data1_io_num=18;b.data2_io_num=21;b.data3_io_num=14;
 b.sclk_io_num=17;b.max_transfer_sz=28800;
 ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST,&b,SPI_DMA_CH_AUTO));
 spi_device_interface_config_t d={};d.command_bits=8;d.address_bits=24;d.clock_speed_hz=32000000;
 d.spics_io_num=-1;d.flags=SPI_DEVICE_HALFDUPLEX;d.queue_size=1;
 ESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST,&d,&lcd));
 command(0x28);delay(20);command(0x10);delay(150);command(0x11);delay(200);command(0x29);
 pinMode(0,INPUT_PULLUP);pinMode(11,INPUT_PULLUP);pinMode(2,OUTPUT);
 digitalWrite(2,LOW);delay(30);digitalWrite(2,HIGH);delay(160);Wire.begin(15,10,400000);
 attachInterrupt(11,touched,FALLING);
}
static void flushLCD(){
 const uint8_t col[]={0,0,0,179},row[]={0,0,2,127};command(0x2a,col,4);command(0x2b,row,4);
 digitalWrite(12,LOW);
 for(int off=0;off<115200;off+=14400){
   spi_transaction_ext_t a={};auto& t=a.base;
   t.flags=SPI_TRANS_MODE_QIO;
   if(!off){t.cmd=0x32;t.addr=0x2c00;}
   else t.flags|=SPI_TRANS_VARIABLE_CMD|SPI_TRANS_VARIABLE_ADDR|SPI_TRANS_VARIABLE_DUMMY;
   t.tx_buffer=pixels+off;t.length=14400*16;
   ESP_ERROR_CHECK(spi_device_polling_transmit(lcd,&t));
 }
 digitalWrite(12,HIGH);digitalWrite(1,HIGH);
}
static bool touchWrite(uint32_t cmd){
 Wire.beginTransmission(0x58);
 for(int i=24;i>=0;i-=8)Wire.write((uint8_t)(cmd>>i));
 return Wire.endTransmission()==0;
}
// -3 invalid, -2 no new sample, -1 verified release, 0..639 horizontal touch.
static int contactY=0;
static int sampleTouch(){
 if(!interruptSeen&&digitalRead(11))return -2;
 interruptSeen=false;uint8_t a[9]={};
 bool ok=touchWrite(0xd0070000)&&Wire.requestFrom(0x58,9)==9;
 if(ok)Wire.readBytes(a,9);
 if(!touchWrite(0xd00002ab)||!ok||a[2]!=255)return -3;
 if(!a[3]&&a[0]==0x55&&!a[1])return -1;
 if(a[3]!=1)return -3;
 int sum=0x55;for(int i=4;i<=8;i++)sum+=a[i];
 if(sum!=(a[0]+256*a[1]))return -3;
 if(!(a[8]>>4))return -1;
 int x=a[4]+256*(a[7]&15),y=a[5]+16*(a[7]&240);
 if(x>=180||y>=640)return -3;
 contactY=x;
 return 639-y;
}
static int letter(const char *&p){
 uint8_t c=*p++;
 if(c>=32&&c<127)return c-32;
 if(c>=0xea&&c<=0xed&&p[0]&&p[1]&&(p[0]&192)==128&&(p[1]&192)==128){
   int v=((c&15)<<12)|((p[0]&63)<<6)|(p[1]&63);p+=2;
   if(v>=0xac00&&v<=0xd7a3)return 95+v-0xac00;
 }
 return -1;
}

#include "paint.h"
