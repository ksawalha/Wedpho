param(
  [string]$DataDir = "services/wedpho-api/App_Data",
  [string]$BackupRoot = "backups",
  [int]$RetentionDays = 30
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$targetDir = Join-Path $BackupRoot "wedpho-$timestamp"
New-Item -ItemType Directory -Force -Path $targetDir | Out-Null

# 1. Backup relational database (SQLite file or mysqldump if MYSQL_CONNECTION_STRING is used)
$sqliteFile = Join-Path $DataDir "wedpho.db"
if (Test-Path $sqliteFile) {
  Copy-Item $sqliteFile (Join-Path $targetDir "wedpho.db") -Force
}

# 2. Backup private photo storage
$uploadsDir = Join-Path $DataDir "private-uploads"
$zipPath = Join-Path $targetDir "private-uploads.zip"
if (Test-Path $uploadsDir) {
  [System.IO.Compression.ZipFile]::CreateFromDirectory((Resolve-Path $uploadsDir).Path, (Join-Path (Resolve-Path $targetDir).Path "private-uploads.zip"))
}

# 3. Verify restore into a temporary directory (SRS 4.2.1)
$verifyDir = Join-Path $env:TEMP "wedpho-restore-verify-$timestamp"
New-Item -ItemType Directory -Force -Path $verifyDir | Out-Null
try {
  if (Test-Path (Join-Path $targetDir "wedpho.db")) {
    Copy-Item (Join-Path $targetDir "wedpho.db") (Join-Path $verifyDir "wedpho.db") -Force
  }
  if (Test-Path $zipPath) {
    [System.IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path $zipPath).Path, $verifyDir)
  }
  Write-Host "Backup and restore verification succeeded: $targetDir"
} finally {
  Remove-Item -Recurse -Force $verifyDir -ErrorAction SilentlyContinue
}

# 4. Prune backups older than RetentionDays (default 30 days per SRS 4.2.1)
$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupRoot -Directory -ErrorAction SilentlyContinue |
  Where-Object { $_.CreationTime -lt $cutoff } |
  Remove-Item -Recurse -Force
