param(
 [Parameter(Mandatory=$true)][ValidatePattern('^COM[0-9]+$')][string]$Port,
 [switch]$Update,
 [string]$Esptool="$env:LOCALAPPDATA\Arduino15\packages\esp32\tools\esptool_py\5.1.0\esptool.exe"
)
$ErrorActionPreference = 'Stop'
if (!(Test-Path -LiteralPath $Esptool)) { throw 'Specify -Esptool with the full path to esptool v5.' }
$bin=Join-Path $PSScriptRoot 'firmware\BloomPanel.ino.merged.bin'
if ((Get-Item -LiteralPath $bin).Length -ne 16777216) { throw 'Expected 16 MB image' }
$hash=(Get-Content -LiteralPath (Join-Path $PSScriptRoot 'SHA256.txt') -Raw).Trim()
if ((Get-FileHash -LiteralPath $bin -Algorithm SHA256).Hash -ne $hash) { throw 'Unexpected firmware hash' }
if ((Read-Host "Verify $Port is a LILYGO T-Display-S3-Long CST3530. Type S3LONG to connect") -cne 'S3LONG') {return}
$opts=@('--chip','esp32s3','--port',$Port,'--baud','460800')
$info=& $Esptool @opts flash-id
$info | Write-Output
if ($LASTEXITCODE -ne 0 -or ($info -join ' ') -notmatch '16\s*MB') { throw 'Expected ESP32-S3 with 16 MB flash' }
$backup=Join-Path $PSScriptRoot ("backup-{0}-{1}.bin" -f $Port,(Get-Date -Format yyyyMMdd-HHmmss))
& $Esptool @opts read-flash 0x0 0x1000000 $backup
if ($LASTEXITCODE -ne 0 -or (Get-Item -LiteralPath $backup).Length -ne 16777216) { throw 'Backup failed' }
Write-Output "Keep this private: $backup"
if ($Update) {
    $old = [IO.File]::ReadAllBytes($backup)
    $image = [IO.File]::ReadAllBytes($bin)
    $sha = [Security.Cryptography.SHA256]::Create()
    $previous = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,2645280)).Replace('-','')
    $second = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,4099872)).Replace('-','')
    $third = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6058832)).Replace('-','')
    $thirdOne = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6059040)).Replace('-','')
    $thirdTwo = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6060912)).Replace('-','')
    $thirdThree = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6295888)).Replace('-','')
    $thirdFour = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6311312)).Replace('-','')
    $thirdFive = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6462288)).Replace('-','')
    $thirdSix = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6468192)).Replace('-','')
    $thirdSixOne = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6468080)).Replace('-','')
    $thirdSeven = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6468720)).Replace('-','')
    $thirdNine = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6469744)).Replace('-','')
    $thirdEightOne = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6468896)).Replace('-','')
    $fourSixTwelve = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6381696)).Replace('-','')
    $fourSixEleven = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6380912)).Replace('-','')
    $fourSixTen = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6380848)).Replace('-','')
    $fourSixNine = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6380048)).Replace('-','')
    $fourSixEight = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6379888)).Replace('-','')
    $fourSixSeven = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6378512)).Replace('-','')
    $fourSixSix = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6373920)).Replace('-','')
    $fourSixFive = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6369008)).Replace('-','')
    $fourSixFour = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6366400)).Replace('-','')
    $fourSixThree = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6364384)).Replace('-','')
    $fourSixTwo = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6362064)).Replace('-','')
    $fourSixOne = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6361200)).Replace('-','')
    $fourSix = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6361104)).Replace('-','')
    $fourFiveFour = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6335616)).Replace('-','')
    $fourFiveThree = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6332224)).Replace('-','')
    $fourFiveTwo = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6332448)).Replace('-','')
    $fourFiveOne = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6326832)).Replace('-','')
    $fourFive = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6326432)).Replace('-','')
    $fourFourOne = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6478160)).Replace('-','')
    $fourFour = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6478288)).Replace('-','')
    $fourThree = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6478320)).Replace('-','')
    $fourTwo = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6476272)).Replace('-','')
    $four = [BitConverter]::ToString($sha.ComputeHash($old,0x10000,6473696)).Replace('-','')
    $sha.Dispose()
    if ($previous -ne 'C5A29E63B2079F6F4EE6EB1C053B3444B0305E221C8966DC84FD6BF0DFFA6119' -and
        $second -ne 'C36C6AB1F5626FDB438F027DF9179D1AA5780E98F6FA79187C5100C67ADE9E90' -and
        $third -ne 'C05C554925009F5290B4AAE1F0DB90F6762A31AB917BD9A017F933CC68CC24B8' -and
        $thirdOne -ne '4C47CE8C339EB6CF4EAD79B30C13DBCED0DA1B657BA64C5A10F4D11998F56323' -and
        $thirdTwo -ne '7895DDEF2BDD05C40B2BA8343B1031C54D7EE1BE4BC983534B573D66492DF267' -and
        $thirdThree -ne 'E39095620984A9ADDEC8D8D850FB1E28FF892D6F39CF52755D922C1678440AC7' -and
        $thirdFour -ne 'A2D3CF5F5C9D7B9F22F1F8B133E1272F4C012F05D75C206B408F7492E5A56331' -and
        $thirdFive -ne '99130304368F16F788BBFB5B942F22310C222EC1A38B17C0A11BF2BF7484B1F8' -and
        $thirdSix -ne '8AB126927E83F688B245AE389770CA98A851029E9325DCDEC340151828643076' -and
        $thirdSixOne -ne '89CB68ACCE40ABE1AA2EE1E7B2C41647CDCB0B9C4A7F9819A94977C0F4EEFBE7' -and
        $thirdSeven -ne '4C8A212BBBE2863DD471739B623C0E11FF0A1BA2263123BE40321FEABB72FD35' -and
        $thirdSeven -ne 'D4EF87A98372EA3B71CAC39E3025BBCC7D11626D78671677D53990BFA46B420D' -and
        $thirdEightOne -ne '725CEE1B611B50461ED7F9388EDE40197D543A41F9C84E28DBE3B6D2AC60DC2B' -and
        $fourSixTwelve -ne '67C350DBCA70E77D4F62BA50DF747CF478AF473CEE644AD08887C6BE35DF6049' -and
        $fourSixEleven -ne 'CC913AF1D8B9EBB01A9D9B010D902110F3710AF3B994CAC9B4017B07E9D1A966' -and
        $fourSixTen -ne 'C0CF3608D2CE313AB417814AD879F1E3720DE1AAC59319947B55CC568F4C85D5' -and
        $fourSixNine -ne '37B76E7F72E6A95C43379602042081319F2D813A552DFC8D620899300F60F8E8' -and
        $fourSixEight -ne '85D9D1F6284955C7B1F0C451AAF9EE7482D17067C2041C734DD43A2C47BDCDF2' -and
        $fourSixSeven -ne '3F93D85365434BCF4B7E1624A5B530353840AF5CEE6CE210E10DB8E948BB0F93' -and
        $fourSixSix -ne '527F5C20D4CD1454433F1E672E7DBAA4A00D68A61729EFC66D79A8E420899C38' -and
        $fourSixFive -ne '64DF359B9108AD8ECFAAB6A354DC53C33B20E5BFCCE55BE7BC506CD651F22BE4' -and
        $fourSixFour -ne 'BB449BABC5DAE2EA4DD7F2363B3394D5DC4145A021DC53AB04B7F733F6FA64F8' -and
        $fourSixThree -ne '2F444C4D62CBAF69A41D5C18E4BC22AD5BD617EA2520B182C04B65BD71F90DD1' -and
        $fourSixTwo -ne '14A298883CAE78A49F71F7AA6E0D4AABC57D7A795629FFCB34208380D648A9D9' -and
        $fourSixOne -ne 'C9D2B1D171194A3E39224FC97ECD0E51F53E4082DA2CEAD6453A10E86A659E7D' -and
        $fourSix -ne 'E1B234546331A6239ABCB5FF63C1855F3F1E34D622D87EAF02A12B7ADFDB47A8' -and
        $fourFiveFour -ne '4F5114053961E0FC3D9FD6BBF4EF6CA33965DA30E2DC00749A441C68AF8CC77F' -and
        $fourFiveThree -ne 'AB55EE7912C989707E6E142AF8D1034BDCEC6661E8D0AAF08FCA1947681809D9' -and
        $fourFiveTwo -ne '071344F16E51D38A52FE194F3E4059A5A5A9D51B3872268C0B02F899A90E7765' -and
        $fourFiveOne -ne '0F10172C327B047F035DEAD316AA4CFB953A4FAB6D2A4C0387F7407FF5C67AC0' -and
        $fourFive -ne '258871C4329DB48FF211CB7EEF9126747839FB80C3D1DF9D04F8EA57EFCFD6D9' -and
        $fourFourOne -ne '466DFBD23AC4662CABC91D7CF8C21AADFFDEBD94BD95DCBF514364251334AFC8' -and
        $fourFour -ne '7464D670BD2D87FE65DFB2401F7384E09A8EE7FB9AD80B48DDE110B0C41BFABB' -and
        $fourThree -ne '752EA9E00E963CDA5744AB8B626B9EF864A4DE06859E85A290A0AC89D270BE2E' -and
        $fourTwo -ne '6D1CA899A5F0A3B600FB822CF622707FB203E26AAA89D0285F96DCAC41AFD24C' -and
        $four -ne '97845F45D01596EBF12DC03A4B7D9680757E18ACE02CD04DCAAE48A44E4C7A57' -and
        $thirdNine -ne 'A104395994BAC1790EC90C347B466A68E59AB5561C3BD0438FF8B139DD2A6BC3') {
        throw 'Update requires a CoffeeDesk S3 Long v1 through v4.6.12 release. No write performed.'
    }
    for ($i=0x8000; $i -lt 0x8C00; $i++) {
        if ($old[$i] -ne $image[$i]) { throw 'Partition table mismatch. No write performed.' }
    }
    $app = Join-Path $PSScriptRoot 'firmware\BloomPanel.ino.bin'
    $bytes = [IO.File]::ReadAllBytes($app)
    if ($bytes.Length -lt 1000000 -or $bytes.Length -gt 0x640000) { throw 'Invalid application length' }
    $sha = [Security.Cryptography.SHA256]::Create()
    $match = [BitConverter]::ToString($sha.ComputeHash($image,0x10000,$bytes.Length)) -eq [BitConverter]::ToString($sha.ComputeHash($bytes))

    $sha.Dispose()
    if (!$match) { throw 'Application does not match verified full image' }
    if ((Read-Host 'Update CoffeeDesk application only? Type UPDATE to proceed') -cne 'UPDATE') { return }
    & $Esptool @opts write-flash 0x10000 $app
    if ($LASTEXITCODE -ne 0) { throw 'Update failed' }
    Write-Output 'Updated application. Menu storage left intact.'
    return
}
if ((Read-Host 'Overwrite ALL firmware and saved settings? Type FLASH to proceed') -cne 'FLASH') {return}
& $Esptool @opts write-flash 0x0 $bin
if ($LASTEXITCODE -ne 0) { throw 'Flash failed' }
Write-Output 'Write completed. Press RESET if necessary.'
