@echo off
rem Installs the Host Info Stick agent. Windows asks for administrator approval.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \"%~dp0windows\install.ps1\" -Pause'"
