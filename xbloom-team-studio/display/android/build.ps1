param([switch]$Share,[string]$JavaHome=$env:JAVA_HOME,[string]$Tools="$env:ANDROID_HOME/build-tools/35.0.0",[string]$Platform="$env:ANDROID_HOME/platforms/android-35",[string]$Python="python")
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:JAVA_HOME=$JavaHome
$work=Join-Path $env:TEMP ('ncax-android-'+[guid]::NewGuid().ToString('N'))
New-Item -Type Directory -Path "$work/bin","$work/dex" | Out-Null
function Invoke-BuildStep($tool,[string[]]$arglist){
 & $tool @arglist
 if($LASTEXITCODE -ne 0){ throw "Build failed at $tool" }
}
Invoke-BuildStep $Python @('-X','utf8','mobile.py',"$work/assets")
$manifest='AndroidManifest.xml'; $java=@('Coffee.java','WireMenu.java');$target='CoffeeDesk-Galaxy.apk'
if($Share){
 Invoke-BuildStep $Python @('-X','utf8','share/import.py',"$work/assets")
 $manifest="$work/AndroidManifest.xml"; $java=@("$work/Coffee.java",'WireMenu.java','share/ImportLink.java');$target='CoffeeDesk-Share.apk'
}
Invoke-BuildStep "$Tools/aapt.exe" @('package','-f','-M',$manifest,'-S','res','-I',"$Platform/android.jar",'-A',"$work/assets",'-F',"$work/plain.apk")
Invoke-BuildStep "$JavaHome/bin/javac.exe" (@('-encoding','UTF-8','--release','11','-classpath',"$Platform/android.jar",'-d',"$work/bin")+$java)
Invoke-BuildStep "$JavaHome/bin/jar.exe" @('cf',"$work/app.jar",'-C',"$work/bin",'.')
Invoke-BuildStep "$JavaHome/bin/java.exe" @('-cp',"$Tools/lib/d8.jar",'com.android.tools.r8.D8','--min-api','31','--lib',"$Platform/android.jar",'--output',"$work/dex","$work/app.jar")
Push-Location "$work/dex"
try{Invoke-BuildStep "$Tools/aapt.exe" @('add',"$work/plain.apk",'classes.dex')}finally{Pop-Location}
Invoke-BuildStep "$Tools/zipalign.exe" @('-f','4',"$work/plain.apk","$work/aligned.apk")
$folder="$env:LOCALAPPDATA/CoffeeDesk/Signing"
New-Item -ItemType Directory -Path $folder -Force|Out-Null
$key="$folder/panel.p12"
$pwdfile="$folder/key.txt"
if(!(Test-Path $key)){
 $bytes=New-Object byte[] 32
 [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
 [IO.File]::WriteAllText($pwdfile,[Convert]::ToBase64String($bytes))
 Invoke-BuildStep "$JavaHome/bin/keytool.exe" @('-genkeypair','-keystore',$key,'-storepass:file',$pwdfile,'-alias','coffeedesk','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=CoffeeDesk Local')
}
$apk=Join-Path (Split-Path $PSScriptRoot) $target
Invoke-BuildStep "$JavaHome/bin/java.exe" @('-jar',"$Tools/lib/apksigner.jar",'sign','--ks',$key,'--ks-pass',"file:$pwdfile",'--out',$apk,"$work/aligned.apk")
Invoke-BuildStep "$JavaHome/bin/java.exe" @('-jar',"$Tools/lib/apksigner.jar",'verify','--verbose',$apk)
