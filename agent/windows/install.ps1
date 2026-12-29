# Installs or removes the Host Info Stick agent. Needs administrator rights.
# The script runs as SYSTEM, so it goes into Program Files, where only an administrator can change it.
param([switch]$Remove, [switch]$Pause, [string]$ResultFile = '')
$ErrorActionPreference = 'Stop'
$task = 'Host Info Stick agent'
$dir = Join-Path $env:ProgramFiles 'HostInfoStick'
$out = try {
  if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $task
    Unregister-ScheduledTask -TaskName $task -Confirm:$false
  }
  if ($Remove) {
    if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
    'REMOVED'
  } else {
    New-Item -ItemType Directory -Force $dir | Out-Null
    Copy-Item (Join-Path $PSScriptRoot 'hostinfostick-agent.ps1') $dir -Force
    $ps = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $arg = "--headless `"$ps`" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$dir\hostinfostick-agent.ps1`" -LogFile `"$dir\agent.log`""
    $a = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\conhost.exe" -Argument $arg
    $t = New-ScheduledTaskTrigger -AtStartup
    $p = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
    $s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName $task -Action $a -Trigger $t -Principal $p -Settings $s -Description 'Sends the host name and IP address to a connected Host Info Stick.' | Out-Null
    Start-ScheduledTask -TaskName $task
    'INSTALLED'
  }
} catch { "FAILED: $($_.Exception.Message)" }
Write-Output $out
if ($ResultFile) { Set-Content -Path $ResultFile -Value $out }
if ($Pause) { Write-Output ''; Read-Host 'Push Enter to close' | Out-Null }
