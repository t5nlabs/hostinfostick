# Sends one command to a connected Host Info Stick. Example: .\send.ps1 "ROTATE"
param([Parameter(Mandatory)][string]$Command)
$n = (Get-PnpDevice -PresentOnly -Class Ports | Where-Object InstanceId -match 'VID_303A&PID_1001').FriendlyName
if ("$n" -notmatch '\((COM\d+)\)') { Write-Output 'FAIL the board is not found'; exit 1 }
$port = $Matches[1]
for ($k = 0; $k -lt 6; $k++) {   # the agent can use the port for a short time
  $s = New-Object System.IO.Ports.SerialPort $port, 115200
  $s.DtrEnable = $true; $s.NewLine = "`n"; $s.ReadTimeout = 2500
  try { $s.Open(); $s.WriteLine($Command); Write-Output $s.ReadLine().Trim(); exit 0 } catch { Start-Sleep -Milliseconds 400 } finally { $s.Dispose() }
}
Write-Output 'FAIL no answer'; exit 1
