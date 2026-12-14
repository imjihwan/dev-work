// Native bridge for running CoffeeDesk discover() against an actual GATT transport.
// Android/Arduino UI, scanning and the physical controller are outside this test.
using Callback=void(*)(struct NimBLERemoteCharacteristic*,uint8_t*,size_t,bool);
static Callback primary=nullptr,secondary=nullptr;
static int mtu=23;
static int caps=0;
static bool up=false;
static int call(const char* line){
 puts(line);fflush(stdout);
 char s[1024];
 while(fgets(s,sizeof s,stdin)){
   if(s[0]=='=')return atoi(s+1);
   if(s[0]=='!'){up=false;continue;}
   assert(s[0]=='2'||s[0]=='3');
   Callback cb=s[0]=='2'?primary:secondary;
   assert(cb);
   uint8_t data[512];size_t n=0;
   for(int i=1;s[i]&&isxdigit(s[i]);i+=2){unsigned v;assert(sscanf(s+i,"%2x",&v)==1);data[n++]=v;}
   cb(nullptr,data,n,true);
 }
 abort();
}
static void delay(int ms){now+=ms;call("POLL");}
struct Config {
 std::string readValue(){return std::string(2,call("READ")?1:0);}
} config;
struct NimBLERemoteCharacteristic {
 int id;
 int getUUID(){return id;}
 bool canNotify(){return id==0xffe2||(id==0xffe3&&(caps&4));}
 bool canWrite(){return id==0xffe1&&(caps&2);}
 bool canWriteNoResponse(){return id==0xffe1&&(caps&1);}
 Config* getDescriptor(int v){assert(v==0x2902);return call("FIND")?&config:nullptr;}
 void getDescriptors(bool){call("REFRESH");}
 bool subscribe(bool,Callback cb,bool confirm=true){
   assert(confirm);
   (id==0xffe2?primary:secondary)=cb;
   return call(id==0xffe2?"SUB2":"SUB3");
 }
 bool writeValue(const uint8_t* p,int n,bool ack){
   assert(id==0xffe1&&n==20&&p[3]==0xa4);
   char s[100];sprintf(s,"WRITE%d ",ack);
   for(int i=0;i<n;i++)sprintf(s+7+2*i,"%02x",p[i]);
   return call(s);
 }
} a1{0xffe1},a2{0xffe2},a3{0xffe3},*tx=nullptr;
struct Service{
 int getUUID(){return svc;}
 NimBLERemoteCharacteristic *chars[3]={&a1,&a2,&a3};
 NimBLERemoteCharacteristic* getCharacteristic(int n){return n==0xffe1?&a1:&a2;}
 auto& getCharacteristics(bool){caps=call("CHARS");return chars;}
} vendor;
struct Client {
 Service *services[1]={&vendor};
 void setConnectTimeout(int){}
 void setConnectRetries(int){}
 void setConnectionParams(int,int,int,int,int,int){}
 bool connect(NimBLEAddress,bool,bool,bool automatic){
   up=call("CONNECT");mtu=23;primary=secondary=nullptr;
   if(up&&automatic)exchangeMTU();
   return up;
 }
 bool isConnected(){return up;}
 int getLastError(){return 0;}
 bool exchangeMTU(){mtu=call("MTU");return mtu>23;}
 int getMTU(){return mtu;}
 void disconnect(){if(up)call("DROP");up=false;}
 Service* getService(int uuid){assert(uuid==svc);return call("SERVICE")?&vendor:nullptr;}
 auto& getServices(bool){return services;}
} device,*peer=nullptr;
namespace NimBLEDevice{
 bool init(const char*){return true;}
 void setMTU(int){}
 void setPower(int){}
 Client* createClient(){return &device;}
 Scan* getScan(){return &scanner;}
}
