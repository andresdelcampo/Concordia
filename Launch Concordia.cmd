@echo off
rem Leave a TCS Concordia shortcut with the carrier icon beside this launcher.
if not exist "%~dp0TCS Concordia.lnk" powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%~dp0TCS Concordia.lnk');$s.TargetPath='%~f0';$s.WorkingDirectory='%~dp0';$s.IconLocation='%~dp0Concordia.ico,0';$s.WindowStyle=7;$s.Description='TCS Concordia';$s.Save()"
set "browser=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
set "game=%~dp0Concordia.html"
rem The game gets its own Chrome profile so it opens full screen even while Chrome is already running.
set "profile=%LOCALAPPDATA%\Concordia\Chrome"
set "chromesaves=%LOCALAPPDATA%\Google\Chrome\User Data\Default\Local Storage"
rem First run: carry over patrol saves from the everyday Chrome profile.
if not exist "%profile%" if exist "%chromesaves%" robocopy "%chromesaves%" "%profile%\Default\Local Storage" /E /R:0 /W:0 >nul
if exist "%browser%" (
 start "" "%browser%" --user-data-dir="%profile%" --no-first-run --no-default-browser-check --start-fullscreen --app="file:///%game:\=/%"
) else (
 start "" "%~dp0Concordia.html"
)
