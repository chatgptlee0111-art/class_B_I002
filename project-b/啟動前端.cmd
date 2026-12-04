@echo off
cd /d "%~dp0"
echo Project B - http://127.0.0.1:4173
echo Keep this window open while using the preview. Press Ctrl+C to stop.
node server.mjs
pause
