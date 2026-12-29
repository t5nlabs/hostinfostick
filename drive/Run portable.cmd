@echo off
rem Runs the Host Info Stick agent from this drive. Installs nothing. Stops when you close the window or disconnect the board.
start "Host Info Stick" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\hostinfostick-agent.ps1" -Portable
