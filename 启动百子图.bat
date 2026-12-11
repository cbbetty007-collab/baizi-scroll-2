@echo off
chcp 65001 >nul
cd /d "%~dp0"
python -c "import http.server" >nul 2>nul
if %errorlevel%==0 (
  echo 正在启动本地服务 http://localhost:8765 ，关闭此窗口即停止
  start "" "http://localhost:8765/index.html"
  python -m http.server 8765
) else (
  echo 未检测到 Python，直接打开 index.html
  start "" "index.html"
)
