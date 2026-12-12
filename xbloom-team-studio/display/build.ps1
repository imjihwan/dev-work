param([string]$NimBLE="")
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
$opts = @()
if ($NimBLE) { $opts += @("--library",$NimBLE) }
arduino-cli compile --fqbn "esp32:esp32:esp32s3:CDCOnBoot=cdc,PSRAM=opi,PartitionScheme=custom,FlashSize=16M" --build-property "upload.maximum_size=6553600" --output-dir firmware @opts BloomPanel
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
