@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
set "OUTPUT=%CD%\.daymate-local\demo-results"
set "TEMP=%CD%\.daymate-local\demo-temp"
set "TMP=%TEMP%"
if not exist "%OUTPUT%" mkdir "%OUTPUT%"
if not exist "%TEMP%" mkdir "%TEMP%"
set "CI=1"
set "EXPO_OFFLINE=1"
set "EXPO_NO_DOTENV=1"
set "EXPO_NO_METRO_WORKSPACE_ROOT=1"
set "EXPO_PUBLIC_API_URL=http://127.0.0.1:4000"
set "EXPO_PUBLIC_DAYMATE_SETUP=0"
set "NODE_ENV=production"
if defined GRADLE_USER_HOME for /d %%J in ("%GRADLE_USER_HOME%\jdks\*17*") do if exist "%%J\bin\javac.exe" set "JAVA_HOME=%%J"
if defined JAVA_HOME set "PATH=%JAVA_HOME%\bin;%PATH%"
cd frontend || exit /b 1
node ../node_modules/expo/bin/cli prebuild --platform android --no-install || exit /b 1
cd android || exit /b 1
call gradlew.bat :app:assembleRelease --max-workers=2 --no-daemon -PdaymateUsbDemo=true -PreactNativeArchitectures=arm64-v8a,x86_64 --console=plain || exit /b 1
node -e "const b = require('fs').readFileSync('app/build/generated/assets/createBundleReleaseJsAndAssets/index.android.bundle'); if (!b.includes(process.env.EXPO_PUBLIC_API_URL)) throw Error('Wrong API endpoint in USB bundle')" || exit /b 1
copy /y app\build\outputs\apk\release\app-release.apk "%OUTPUT%\DayMate-Demo.apk" || exit /b 1
echo %OUTPUT%\DayMate-Demo.apk
