param(
  [switch]$InitKeystore,
  [switch]$BuildDebug,
  [switch]$BuildAab
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$jdkPath = 'C:\Program Files\Java\jdk-23'
if (Test-Path $jdkPath) {
  $env:JAVA_HOME = $jdkPath
  $env:PATH = "$jdkPath\bin;$env:PATH"
}
$sdkPath = "$env:LOCALAPPDATA\Android\Sdk"
if (Test-Path $sdkPath) {
  $env:ANDROID_HOME = $sdkPath
}

$keystoreFile = Join-Path $root 'android\moss-upload-keystore.jks'
$propsFile = Join-Path $root 'android\keystore.properties'

if ($InitKeystore) {
  if (Test-Path $keystoreFile) {
    Write-Host "Keystore already exists at $keystoreFile"
    exit 0
  }
  $storePass = Read-Host -Prompt 'Enter a strong upload keystore password (min 6 chars)'
  $keyPass = Read-Host -Prompt 'Re-enter password for key alias (or press Enter to reuse)'
  if ([string]::IsNullOrWhiteSpace($keyPass)) { $keyPass = $storePass }
  $dname = 'CN=Moss and Kettle Indie, OU=Mobile, O=Moss and Kettle, L=Indie, ST=Dev, C=US'

  & "$jdkPath\bin\keytool.exe" -genkey -v `
    -keystore $keystoreFile `
    -alias 'moss-upload' `
    -keyalg RSA -keysize 2048 -validity 10000 `
    -storepass $storePass -keypass $keyPass `
    -dname $dname

  @(
    "storeFile=moss-upload-keystore.jks"
    "storePassword=$storePass"
    "keyAlias=moss-upload"
    "keyPassword=$keyPass"
  ) | Set-Content -Path $propsFile -Encoding UTF8

  Write-Host "Created upload keystore + keystore.properties. Back up $keystoreFile securely!"
  exit 0
}

Push-Location $root
try {
  npm run cap:sync
  Push-Location (Join-Path $root 'android')
  if ($BuildDebug) {
    .\gradlew.bat assembleDebug --console=plain
    Write-Host "Debug APK: android\app\build\outputs\apk\debug\app-debug.apk"
  }
  if ($BuildAab) {
    .\gradlew.bat bundleRelease --console=plain
    Write-Host "Release AAB: android\app\build\outputs\bundle\release\app-release.aab"
  }
} finally {
  Pop-Location -ErrorAction SilentlyContinue
  Pop-Location -ErrorAction SilentlyContinue
}
