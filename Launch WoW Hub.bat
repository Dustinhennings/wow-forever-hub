@echo off
cd /d "%~dp0"

if not exist "%~dp0node_modules\electron\dist\electron.exe" (
    echo Installing Electron desktop shell...
    call npm install
    call npx install-electron
    if not exist "%~dp0node_modules\electron\dist\electron.exe" (
        echo.
        echo Could not install Electron automatically. Run:
        echo     npm install
        echo     npx install-electron
        pause
        exit /b 1
    )
)

start "" "%~dp0node_modules\electron\dist\electron.exe" .
exit /b 0
