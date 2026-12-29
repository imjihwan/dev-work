param([string]$JavaHome=$env:JAVA_HOME,[string]$Tools="$env:ANDROID_HOME/build-tools/35.0.0",[string]$Platform="$env:ANDROID_HOME/platforms/android-35",[string]$Menu="menu.json",[string]$PayLib="$PSScriptRoot/../../FrontPresence/out/PayLib.aar")
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:JAVA_HOME=$JavaHome
$work=Join-Path $env:TEMP ('ncax-front-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path "$work/bin","$work/dex" | Out-Null
function Invoke-FrontStep($tool,[string[]]$arglist) {
 & $tool @arglist
 if($LASTEXITCODE){throw "Failed at $tool"}
}
Invoke-FrontStep node @('bundle.cjs',"$work/assets",$Menu)
if(!(Test-Path -LiteralPath $PayLib)){
 $PayLib="$work/PayLib.aar"
 Invoke-WebRequest 'https://repo.maven.apache.org/maven2/com/sunmi/PayLib-release/2.0.42/PayLib-release-2.0.42.aar' -OutFile $PayLib
}
if((Get-FileHash -LiteralPath $PayLib).Hash -ne '9573780F0A59A111614A399AC49D4BC46B88B2F4A2B4DF0DA5EC825316BA492E'){throw 'Unexpected PayLib checksum'}
Invoke-FrontStep "$env:SystemRoot/System32/tar.exe" @('-xf',$PayLib,'-C',$work,'classes.jar','res')
Invoke-FrontStep "$Tools/aapt2.exe" @('compile','--dir','res','-o',"$work/res.zip")
Invoke-FrontStep "$Tools/aapt2.exe" @('compile','--dir',"$work/res",'-o',"$work/sdk.zip")
Invoke-FrontStep "$Tools/aapt2.exe" @('link','-I',"$Platform/android.jar",'--manifest','AndroidManifest.xml','--java',"$work/gen",'--extra-packages','com.sunmi.paylib','-o',"$work/plain.apk","$work/sdk.zip","$work/res.zip")
$generated=@(Get-ChildItem "$work/gen" -Recurse -Filter *.java | ForEach-Object FullName)
Invoke-FrontStep "$JavaHome/bin/javac.exe" (@('-encoding','UTF-8','--release','11','-classpath',"$Platform/android.jar;$work/classes.jar",'-d',"$work/bin",'PanelHours.java','HolidayFeed.java','DisplaySchedule.java','Studio.java','Radio.java','NetworkHints.java','Remote.java','CardReader.java','FrontRelease.java','Updates.java','UpdateFile.java','Faults.java','Front.java')+$generated)
Invoke-FrontStep "$JavaHome/bin/jar.exe" @('cf',"$work/app.jar",'-C',"$work/bin",'.')
Invoke-FrontStep "$JavaHome/bin/java.exe" @('-cp',"$Tools/lib/d8.jar",'com.android.tools.r8.D8','--min-api','26','--lib',"$Platform/android.jar",'--output',"$work/dex","$work/app.jar","$work/classes.jar")
# The JDK writes portable ZIP names, including on Windows where aapt2 -A
# uses backslashes for nested assets. Keep media stored for direct playback.
$root=(Resolve-Path -LiteralPath "$work/assets").Path
Invoke-FrontStep "$JavaHome/bin/jar.exe" @('ufM',"$work/plain.apk",'-C',$work,'assets/index.html','-C',$work,'assets/menu.json','-C',$work,'assets/Pretendard-LICENSE.txt')
$media=@('ufM0',"$work/plain.apk")
foreach($item in (Get-ChildItem -LiteralPath $root | Sort-Object Name)){
 if($item.Extension -notin '.html','.json','.txt'){$media+=@('-C',$work,"assets/$($item.Name)")}
}
Invoke-FrontStep "$JavaHome/bin/jar.exe" $media
Push-Location "$work/dex"
try{Invoke-FrontStep "$Tools/aapt.exe" @('add',"$work/plain.apk",'classes.dex')}finally{Pop-Location}
Invoke-FrontStep "$Tools/zipalign.exe" @('-f','4',"$work/plain.apk","$work/aligned.apk")
$folder="$env:LOCALAPPDATA/CoffeeDesk/Signing"
New-Item -ItemType Directory -Path $folder -Force|Out-Null
$key="$folder/panel.p12"
$pwdfile="$folder/key.txt"
if(!(Test-Path $key)){
 if(Test-Path $pwdfile){throw "Signing key is missing"}
 $bytes=New-Object byte[] 32
 [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
 [IO.File]::WriteAllText($pwdfile,[Convert]::ToBase64String($bytes))
 Invoke-FrontStep "$JavaHome/bin/keytool.exe" @('-genkeypair','-keystore',$key,'-storepass:file',$pwdfile,'-alias','coffeedesk','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=CoffeeDesk Local')
}
$apk=Join-Path $PSScriptRoot 'CoffeeDesk-Front.apk'
Invoke-FrontStep "$JavaHome/bin/java.exe" @('-jar',"$Tools/lib/apksigner.jar",'sign','--ks',$key,'--ks-pass',"file:$pwdfile",'--out',$apk,"$work/aligned.apk")
Invoke-FrontStep "$JavaHome/bin/java.exe" @('-jar',"$Tools/lib/apksigner.jar",'verify','--verbose',$apk)

& "$PSScriptRoot/test/CheckAssets.ps1" -JavaHome $JavaHome -Apk $apk -AssetRoot $root
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'SHA256.txt'),(Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash,[Text.UTF8Encoding]::new($false))
