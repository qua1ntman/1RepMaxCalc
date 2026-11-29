@echo off
cd /d "%~dp0"
set PY=
where py >nul 2>nul && set PY=py
if not defined PY where python >nul 2>nul && set PY=python
if not defined PY goto nopy
start "get1repmax server - close to stop" %PY% -m http.server 8080
timeout /t 2 /nobreak >nul
start "" http://localhost:8080/
goto :eof
:nopy
echo Python not found - opening index.html directly.
start "" "%~dp0index.html"
