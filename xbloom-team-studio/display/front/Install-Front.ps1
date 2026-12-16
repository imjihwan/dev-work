param([string]$Adb='adb',[string]$Serial,[switch]$OpenHomePicker)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
if(!(Get-Command $Adb -ErrorAction SilentlyContinue) -and (Test-Path -LiteralPath 'C:\platform-tools\adb.exe')){$Adb='C:\platform-tools\adb.exe'}
$apk=Join-Path $PSScriptRoot 'CoffeeDesk-Front.apk'
if((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne (Get-Content -Raw SHA256.txt).Trim()){throw 'Package hash mismatch'}
$lines=@(& $Adb devices -l)
$targets=@()
foreach($line in $lines){
 if($line -notmatch '^(\S+)\s+device\s'){continue}
 $id=$Matches[1]
 if($Serial -and $Serial -ne $id){continue}
 $model=(& $Adb -s $id shell getprop ro.product.model) -join ''
 $device=(& $Adb -s $id shell getprop ro.product.device) -join ''
 $win=Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object {$_.InstanceId.EndsWith("\$id") -and $_.FriendlyName -match 'Toss Front'}
 if($win -or "$model $device" -match '(Toss[ _-]?Front|PLF0[012]WH)'){$targets+=$id}
}
if($targets.Count -ne 1){throw 'Connect exactly one Toss Front and accept USB debugging on its screen. No installation attempted.'}
$id=$targets[0]
& $Adb -s $id install -r $apk
if($LASTEXITCODE){throw 'Install failed. No applications removed.'}
& $Adb -s $id shell am start -W -n kr.ncax.front/.Front
if($LASTEXITCODE){throw 'Launch failed'}
if($OpenHomePicker){& $Adb -s $id shell am start -a android.settings.HOME_SETTINGS}
