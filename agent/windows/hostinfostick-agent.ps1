# Host Info Stick agent for Windows.
# Sends the host name and the IP address to a connected Host Info Stick.
# It opens only a port whose USB product name is "HostInfoStick".
param(
  [int]$RunSeconds = 0,   # 0 = run until stopped
  [switch]$Portable,      # runs from the USB drive and stops when the board is disconnected
  [string]$LogFile = ''
)
$ErrorActionPreference = 'Stop'
$ProductName = 'HostInfoStick'

function Write-Log([string]$m) {
  $text = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $m"
  Write-Output $text
  if ($LogFile) {
    if ((Test-Path $LogFile) -and (Get-Item $LogFile).Length -gt 256KB) { Move-Item $LogFile "$LogFile.old" -Force }
    Add-Content -Path $LogFile -Value $text -Encoding UTF8
  }
}

function Get-KeyPort {
  foreach ($d in Get-PnpDevice -PresentOnly -Class Ports -ErrorAction SilentlyContinue) {
    if ($d.InstanceId -notmatch '^USB\\VID_303A') { continue }
    $parent = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName DEVPKEY_Device_Parent).Data
    $name = (Get-PnpDeviceProperty -InstanceId $parent -KeyName DEVPKEY_Device_BusReportedDeviceDesc).Data
    if ($name -eq $ProductName -and $d.FriendlyName -match '\((COM\d+)\)') { return $Matches[1] }
  }
}

function Get-HostIp {
  # The address on the interface that has the best default route.
  $r = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
    Sort-Object { $_.RouteMetric + $_.InterfaceMetric } | Select-Object -First 1
  if ($r) {
    $a = Get-NetIPAddress -InterfaceIndex $r.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object AddressState -eq 'Preferred' | Select-Object -First 1
    if ($a) { return $a.IPAddress }
  }
  return 'No-IP-address'
}

function Send-Info([string]$port, [string]$info) {
  $s = New-Object System.IO.Ports.SerialPort $port, 115200
  $s.DtrEnable = $true; $s.NewLine = "`n"; $s.ReadTimeout = 2000; $s.WriteTimeout = 2000
  try {
    $s.Open()
    $s.DiscardInBuffer()
    $s.WriteLine("INFO $info")
    return ($s.ReadLine().Trim() -eq 'OK INFO')
  } finally { $s.Dispose() }
}

$known = ''; $port = $null; $sent = ''; $nextInfo = Get-Date; $tries = 0
$stop = if ($RunSeconds) { (Get-Date).AddSeconds($RunSeconds) } else { [datetime]::MaxValue }
if ($Portable) {
  $Host.UI.RawUI.WindowTitle = 'Host Info Stick'
  Set-Location $env:SystemRoot   # do not keep the USB drive in use
  Write-Output 'Host Info Stick - portable mode. Nothing is installed.'
  Write-Output 'To stop: close this window or disconnect the board.'
  Write-Output ''
}
$lastSeen = $null
Write-Log 'Agent started'
while ((Get-Date) -lt $stop) {
  try {
    # This list is only a registry read, so it is cheap to repeat.
    $now = ([System.IO.Ports.SerialPort]::GetPortNames() | Sort-Object -Unique) -join ','
    if ($now -ne $known) { $known = $now; $port = $null; $sent = ''; $tries = 10; $nextInfo = Get-Date }
    if (-not $port -and $tries -gt 0) {
      $tries--
      $port = if ($now) { Get-KeyPort } else { $null }
      if ($port) { Write-Log "Board found on $port" }
    }
    if ($Portable) {
      # The board can be away for some seconds when it restarts.
      if ($port) { $lastSeen = Get-Date }
      elseif ($lastSeen -and ((Get-Date) - $lastSeen).TotalSeconds -gt 12) { Write-Log 'Board disconnected'; break }
    }
    if ($port -and (Get-Date) -ge $nextInfo) {
      $info = "$env:COMPUTERNAME $(Get-HostIp)"
      # Send each time. The board can restart faster than this loop can see it.
      if (Send-Info $port $info) {
        if ($info -ne $sent) { $sent = $info; Write-Log "Sent: $info" }
      }
      $nextInfo = (Get-Date).AddSeconds(5)
    }
  } catch {
    Write-Log "Error: $($_.Exception.Message)"
    $sent = ''; $nextInfo = (Get-Date).AddSeconds(3)
  }
  Start-Sleep -Seconds 1
}
Write-Log 'Agent stopped'
