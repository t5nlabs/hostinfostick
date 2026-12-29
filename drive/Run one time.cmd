@echo off
rem Shows the name and the address on the Host Info Stick. Installs nothing.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\hostinfostick-agent.ps1" -RunSeconds 8
echo.
echo Done. Nothing was installed.
pause
