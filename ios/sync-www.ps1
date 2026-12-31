# Copies the latest shared web assets from MyGratefulJarAndroid into GlimpseiOS
# while preserving ios-bridge.js, ios-bridge.css, and their tags in index.html.

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$androidWww = Join-Path $scriptDir "..\MyGratefulJarAndroid\app\src\main\assets\www"
$iosWww = Join-Path $scriptDir "Glimpse\www"

if (-not (Test-Path $androidWww)) {
    throw "Android www folder not found at: $androidWww"
}

Copy-Item -Path (Join-Path $androidWww "*") -Destination $iosWww -Recurse -Force

$indexPath = Join-Path $iosWww "index.html"
$html = Get-Content -Path $indexPath -Raw -Encoding UTF8

if ($html -notmatch 'ios-bridge\.css') {
    $html = $html -replace '(<link rel="stylesheet" href="android-bridge\.css"\s*/>)', "`$1`n  <link rel=`"stylesheet`" href=`"ios-bridge.css`" />"
}
if ($html -notmatch 'ios-bridge\.js') {
    $html = $html -replace '(<script src="android-bridge\.js"></script>)', "`$1`n  <script src=`"ios-bridge.js`"></script>"
}

Set-Content -Path $indexPath -Value $html -NoNewline -Encoding UTF8
Write-Host "Synced www assets from Android -> iOS (ios-bridge preserved)."
