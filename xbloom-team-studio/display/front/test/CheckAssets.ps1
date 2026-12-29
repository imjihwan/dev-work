# Inspect the signed ZIP directory before extraction. Windows extractors
# normalize backslashes and can hide a broken Android asset path.
param([string]$JavaHome=$env:JAVA_HOME,[string]$Apk="$PSScriptRoot/../CoffeeDesk-Front.apk",[string]$AssetRoot)
$ErrorActionPreference='Stop'
$entries=@(& "$JavaHome/bin/jar.exe" tf $Apk)
if($LASTEXITCODE){throw 'Unable to list APK entries'}
$bad=@($entries | Where-Object { $_.Contains('\') })
if($bad.Count){throw "Invalid APK paths ($($bad.Count)), first $($bad[0])"}
$required=@('assets/index.html','assets/menu.json','assets/guide/water.mp4')
foreach($dir in 'guide','newyear'){
 foreach($file in Get-ChildItem -LiteralPath "$PSScriptRoot/../assets/$dir" -File){
  $required+="assets/$dir/$($file.Name)"
 }
}
if($AssetRoot){
 foreach($file in Get-ChildItem -LiteralPath $AssetRoot -File -Recurse){
  $required+='assets/'+$file.FullName.Substring($AssetRoot.Length+1).Replace('\','/')
 }
}
foreach($name in ($required | Sort-Object -Unique)){
 if(@($entries -ceq $name).Count -ne 1){throw "Missing or duplicate APK entry $name"}
}
Write-Host "PASS raw APK paths ($(@($entries -clike 'assets/*').Count) assets)"
