int main(){
 Search q={};q.direct=true;q.type=1;strcpy(q.mac,"ee:00:00:00:01:02");
 Found f={};
 auto err=discover(q,f);
 if(err&&f.retrySetup){
   dropPeer();q.alternate=true;f={};err=discover(q,f);
 }
 printf("RESULT %.2s %d %d\n",err?err:"OK",f.studio,f.verified);
 return 0;
}
