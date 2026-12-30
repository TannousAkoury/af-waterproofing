@echo off
cd /d "%~dp0"
node admin\launch.mjs --stop
if errorlevel 1 pause
