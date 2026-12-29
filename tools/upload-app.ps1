# Writes one compiled program to a connected Host Info Stick. Example: .\upload-app.ps1 hostinfostick.ino.bin
# It changes only the program area (0x10000). The settings stay.
param([Parameter(Mandatory)][string]$Bin)
$Bin = Join-Path $PSScriptRoot $Bin
if (-not (Test-Path $Bin)) { Write-Output "FAIL no file $Bin"; exit 1 }
function Get-Board {
  Get-PnpDevice -PresentOnly -Class Ports -ErrorAction SilentlyContinue | Where-Object InstanceId -match '^USB\\VID_303A&PID_1001' |
    ForEach-Object {
      $par = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName DEVPKEY_Device_Parent).Data
      $name = (Get-PnpDeviceProperty -InstanceId $par -KeyName DEVPKEY_Device_BusReportedDeviceDesc).Data
      if ($_.FriendlyName -match '\((COM\d+)\)') { [pscustomobject]@{ Port = $Matches[1]; Name = $name } }
    }
}
function Ask([string]$port, [string]$text) {
  $s = New-Object System.IO.Ports.SerialPort $port, 115200
  $s.DtrEnable = $true; $s.NewLine = "`n"; $s.ReadTimeout = 2000; $s.WriteTimeout = 2000
  try { $s.Open(); $s.WriteLine($text); return $s.ReadLine().Trim() } catch { return "ERROR $($_.Exception.Message)" } finally { try { $s.Dispose() } catch {} }
}
$d = @(Get-Board)
if ($d.Count -ne 1) { Write-Output "FAIL expected one board, found $($d.Count)"; exit 1 }
if ($d[0].Name -eq 'HostInfoStick') {
  Write-Output "Before: $(Ask $d[0].Port 'PING')"
  Write-Output (Ask $d[0].Port 'BOOTLOADER')
  Start-Sleep -Seconds 4
  $d = @(Get-Board)
  if ($d.Count -ne 1) { Write-Output 'FAIL the board did not go into write mode'; exit 1 }
}
# In write mode the chip has its own name. This MAC address is the board that we want.
cmd /c "python -m esptool --chip esp32s3 --port $($d[0].Port) --after watchdog-reset write-flash 0x10000 `"$Bin`" 2>&1" | Select-String 'MAC:|Wrote|verified|rror|reset' | ForEach-Object Line
Write-Output "WRITE EXIT $LASTEXITCODE"
Start-Sleep -Seconds 6
$d = @(Get-Board | Where-Object Name -eq 'HostInfoStick')
if ($d.Count -eq 1) { Write-Output "After: $(Ask $d[0].Port 'PING') on $($d[0].Port)" } else { Write-Output 'FAIL the board did not come back' }
