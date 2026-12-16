param([string]$JavaHome=$env:JAVA_HOME,[string]$Platform="$env:ANDROID_HOME/platforms/android-35",[string]$Frames)
$ErrorActionPreference='Stop'
$work=Join-Path $env:TEMP ('test-coffeedesk-radio-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work|Out-Null
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
 & "$JavaHome/bin/javac.exe" -encoding UTF-8 -classpath "$Platform/android.jar" -d $work test/TestRadio.java Radio.java Studio.java
 if($LASTEXITCODE){throw "Test compile failed"}
 & "$JavaHome/bin/java.exe" -cp $work kr.ncax.front.TestRadio
 if($LASTEXITCODE){throw "Synthetic packet test failed"}
 if($Frames){
  & "$JavaHome/bin/java.exe" -cp $work kr.ncax.front.TestRadio $Frames
  if($LASTEXITCODE){throw "Captured packet test failed"}
 }
}finally{
 Pop-Location
}
