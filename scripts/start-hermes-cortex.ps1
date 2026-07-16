# start-hermes-cortex.ps1
# Applies the Hermes CORS patch (if wiped by an update) then starts Hermes.
# Run this instead of starting Hermes directly.

$HERMES_DIR  = "C:\Users\trent.valentine\AppData\Local\hermes\hermes-agent"
$WEB_SERVER  = "$HERMES_DIR\hermes_cli\web_server.py"
$PYTHON      = "$HERMES_DIR\venv\Scripts\python.exe"

$CORTEX_ORIGIN = "^https://cortex\.desertecho\.org$"
$OLD_CORS      = 'allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",'
$NEW_CORS      = 'allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$|^https://cortex\.desertecho\.org$",'

# --- Apply CORS patch if needed ---
if (Test-Path $WEB_SERVER) {
    $content = Get-Content $WEB_SERVER -Raw
    if ($content -notmatch [regex]::Escape($CORTEX_ORIGIN)) {
        Write-Host "[cortex] CORS patch missing -- applying..." -ForegroundColor Yellow
        $patched = $content -replace [regex]::Escape($OLD_CORS), $NEW_CORS
        if ($patched -eq $content) {
            Write-Warning "[cortex] CORS patch target not found in web_server.py -- check manually."
        } else {
            Set-Content -Path $WEB_SERVER -Value $patched -NoNewline
            Write-Host "[cortex] CORS patch applied." -ForegroundColor Green
        }
    } else {
        Write-Host "[cortex] CORS patch already present." -ForegroundColor Green
    }
} else {
    Write-Warning "[cortex] web_server.py not found at: $WEB_SERVER"
}

# --- Start Hermes (from hermes-agent dir so modules resolve) ---
Write-Host "[cortex] Starting Hermes..." -ForegroundColor Cyan
Set-Location $HERMES_DIR
& $PYTHON -m hermes_cli.main -p default dashboard --skip-build --port 9119 --host 127.0.0.1 --open-profile cortex --no-open
