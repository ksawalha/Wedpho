$ErrorActionPreference = "Stop"

Write-Host "Starting Wedpho Prototype (single-process mode)..." -ForegroundColor Cyan
Write-Host "URL: http://127.0.0.1:5081" -ForegroundColor Green
Write-Host ""
Write-Host "Seeded demo accounts (first run):" -ForegroundColor Yellow
Write-Host "  Couple:       couple@wedpho.jo / WedphoCouple123!"
Write-Host "  Photographer: lina@wedpho.jo   / WedphoPhoto123!"
Write-Host "  Admin:        admin@wedpho.jo  / WedphoAdmin123!"
Write-Host ""

$env:ASPNETCORE_ENVIRONMENT = "Development"
dotnet build --no-restore services/wedpho-api/Wedpho.Api.csproj
dotnet run --no-build --project services/wedpho-api/Wedpho.Api.csproj
