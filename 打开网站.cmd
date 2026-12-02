@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
where node.exe >nul 2>nul
if errorlevel 1 goto :need_node
node.exe -e "process.exit(parseInt(process.versions.node) >= 22 ? 0 : 1)"
if errorlevel 1 goto :need_node
node.exe "scripts\server.mjs" --open
if errorlevel 1 pause
popd
exit /b
:need_node
echo 此网站需要 Node.js 22 或更新版本。请安装后重新双击本文件。
echo https://nodejs.org/
pause
popd
exit /b 1
