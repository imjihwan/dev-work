param([string]$JavaHome=$env:JAVA_HOME,[ValidateSet('offline','empty','download')][string]$Mode='offline')
$ErrorActionPreference='Stop'
$work=Join-Path $env:TEMP ('coffeedesk-release-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work|Out-Null
Push-Location (Split-Path $PSScriptRoot -Parent)
try{
 $json="$work/json.jar"
 Invoke-WebRequest 'https://repo.maven.apache.org/maven2/org/json/json/20250517/json-20250517.jar' -OutFile $json
 if((Get-FileHash $json).Hash -ne '3EA61B2A06E31EDF1C91134FE9106B0EBB16628BE169F3DB75BC7A2B06B45796'){throw 'JSON test library hash mismatch'}
 & "$JavaHome/bin/javac.exe" -encoding UTF-8 -d $work -cp $json FrontRelease.java test/TestRelease.java
 if($LASTEXITCODE){throw 'Release test compile failed'}
 $options=@()
 if($Mode -ne 'offline'){$options+=$Mode}
 & "$JavaHome/bin/java.exe" '-Dfile.encoding=UTF-8' -cp "$work;$json" kr.ncax.front.TestRelease @options
 if($LASTEXITCODE){throw 'Release tests failed'}
}finally{Pop-Location}
