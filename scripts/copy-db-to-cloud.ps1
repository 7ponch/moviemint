<#
Copies the local MovieMint database (films, series, users, reviews...) into an empty cloud Postgres.

  .\scripts\copy-db-to-cloud.ps1 -Target "postgresql://user:password@host/dbname?sslmode=require"

The source is DATABASE_URL from .env. Existing MovieMint tables in the target are replaced.
#>
param(
    [Parameter(Mandatory = $true)][string]$Target,
    [string]$PgBin = ""
)
$ErrorActionPreference = "Stop"

if (-not $PgBin) {
    $found = Get-ChildItem "C:\Program Files\PostgreSQL" -Directory -ErrorAction SilentlyContinue |
        Sort-Object { [int]($_.Name -replace '\D', '') } -Descending | Select-Object -First 1
    if (-not $found) { throw "PostgreSQL tools not found. Pass -PgBin 'C:\path\to\PostgreSQL\NN\bin'." }
    $PgBin = Join-Path $found.FullName "bin"
}
$pgDump = Join-Path $PgBin "pg_dump.exe"
$psql = Join-Path $PgBin "psql.exe"

# DATABASE_URL from .env, turned into a plain libpq URL
$line = Get-Content (Join-Path $PSScriptRoot "..\.env") | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
if (-not $line) { throw "DATABASE_URL not found in .env" }
$source = ($line -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"') -replace '^postgresql\+psycopg2://', 'postgresql://'
$Target = $Target.Trim() -replace '^postgresql\+psycopg2://', 'postgresql://' -replace '^postgres://', 'postgresql://'

$dump = Join-Path $env:TEMP "moviemint-dump.sql"
Write-Host "Dumping the local database..."
& $pgDump --dbname=$source --format=plain --no-owner --no-privileges --clean --if-exists --file=$dump
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }

Write-Host "Loading it into the cloud database..."
& $psql --dbname=$Target --quiet --single-transaction -v ON_ERROR_STOP=1 --file=$dump
if ($LASTEXITCODE -ne 0) { throw "psql failed - nothing was changed in the target" }

Remove-Item $dump
Write-Host "Done. The cloud database now has everything from your local one."
