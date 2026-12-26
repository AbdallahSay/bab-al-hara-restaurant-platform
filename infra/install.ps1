# One-command installation for a single restaurant (Windows).
# Usage:  .\infra\install.ps1
$ErrorActionPreference = 'Stop'

Set-Location (Join-Path $PSScriptRoot '..')

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host 'Docker is not installed. Install Docker Desktop (or Docker Engine) + Compose v2 first (see infra/DEPLOY.md).'
    exit 1
}

docker compose version | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Docker Compose v2 is not available. See infra/DEPLOY.md.'
    exit 1
}

function New-RandomPart {
    $chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    $bytes = New-Object byte[] 20
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

$generatedAdminPassword = $null
if (-not (Test-Path '.env')) {
    Copy-Item '.env.example' '.env'
    $saPassword = "Sa-$(New-RandomPart)9!"
    $adminPassword = "Adm-$(New-RandomPart)9!"
    $generatedAdminPassword = $adminPassword
    (Get-Content '.env') `
        -replace '^MSSQL_SA_PASSWORD=.*', "MSSQL_SA_PASSWORD=$saPassword" `
        -replace '^ADMIN_PASSWORD=.*', "ADMIN_PASSWORD=$adminPassword" |
        Set-Content '.env'
    Write-Host 'Created .env with generated strong passwords.'
} else {
    Write-Host 'Using existing .env (left unchanged).'
}

$envValues = @{}
Get-Content '.env' | Where-Object { $_ -match '^[A-Z_]+=' } | ForEach-Object {
    $parts = $_ -split '=', 2
    $envValues[$parts[0]] = $parts[1]
}
$adminEmail = $envValues['ADMIN_EMAIL']
$appPort = $envValues['APP_PORT']
if ([string]::IsNullOrWhiteSpace($appPort)) { $appPort = '8080' }

Write-Host 'Building and starting the stack (first run can take several minutes)...'
docker compose --env-file .env -f infra/compose.yaml up -d --build
if ($LASTEXITCODE -ne 0) { throw 'docker compose up failed.' }

Write-Host 'Waiting for the application to become ready...'
$ready = $false
for ($i = 0; $i -lt 60; $i++) {
    try {
        Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:$appPort/health/ready" -TimeoutSec 5 | Out-Null
        $ready = $true
        break
    } catch {
        Start-Sleep -Seconds 5
    }
}

if (-not $ready) {
    Write-Host 'The application did not become ready in time. Check logs with:'
    Write-Host '  docker compose --env-file .env -f infra/compose.yaml logs api'
    exit 1
}

Write-Host ''
Write-Host '=============================================================='
Write-Host 'Installation complete.'
Write-Host "  Customer site : http://localhost:$appPort/"
Write-Host "  Management    : http://localhost:$appPort/management/sign-in"
Write-Host "  Admin email   : $adminEmail"
if ($generatedAdminPassword) {
    Write-Host "  Admin password: $generatedAdminPassword"
    Write-Host '  ^^ Save this password now — it is shown only once.'
} else {
    Write-Host '  Admin password: the ADMIN_PASSWORD value in your .env file.'
}
Write-Host ''
Write-Host "Next: sign in to Management, open Settings, enter the restaurant's"
Write-Host 'name/logo/colors/contact details, then import the menu'
Write-Host '(Management -> Menu -> Import). See infra/DEPLOY.md.'
Write-Host '=============================================================='
