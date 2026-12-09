<#
.SYNOPSIS
  Manage a portable PostgreSQL 16 for local development (no Docker, no installer).
  Creates two databases: varidhi_dev (app) and varidhi_test (Vitest service tests).

.EXAMPLE
  .\scripts\db.ps1 setup    # download binaries if missing, init cluster, create role + databases
  .\scripts\db.ps1 start
  .\scripts\db.ps1 stop
  .\scripts\db.ps1 status
  .\scripts\db.ps1 psql     # open psql on varidhi_dev as the app user
  .\scripts\db.ps1 reset    # drop and recreate both databases (DESTROYS DATA)
#>
param(
    [Parameter(Position = 0)]
    [ValidateSet('setup', 'start', 'stop', 'status', 'psql', 'reset')]
    [string]$Command = 'status'
)

$ErrorActionPreference = 'Stop'

$PgVersion = '16.16-1'
$Root      = Split-Path -Parent $PSScriptRoot
$ToolsDir  = Join-Path $Root 'tools'
$PgHome    = Join-Path $ToolsDir 'pgsql'
$PgBin     = Join-Path $PgHome 'bin'
$DataDir   = Join-Path $ToolsDir 'pgdata'
$LogFile   = Join-Path $ToolsDir 'postgres.log'

# 5434: 5432 and 5433 are used by other local projects on this machine.
$Port      = if ($env:DB_PORT) { $env:DB_PORT } else { '5434' }
$DbUser    = 'varidhi'
$DbPass    = 'varidhi_dev_pw'
$Databases = @('varidhi_dev', 'varidhi_test')

function Invoke-Pg([string]$exe, [string[]]$pgArgs) {
    & (Join-Path $PgBin $exe) @pgArgs
    if ($LASTEXITCODE -ne 0) { throw "$exe failed with exit code $LASTEXITCODE" }
}

function Test-Running {
    & (Join-Path $PgBin 'pg_ctl.exe') status -D $DataDir *> $null
    return ($LASTEXITCODE -eq 0)
}

function Install-Binaries {
    if (Test-Path (Join-Path $PgBin 'postgres.exe')) { return }
    New-Item -ItemType Directory -Force $ToolsDir | Out-Null
    $zip = Join-Path $ToolsDir "postgresql-$PgVersion.zip"
    if (-not (Test-Path $zip)) {
        $url = "https://get.enterprisedb.com/postgresql/postgresql-$PgVersion-windows-x64-binaries.zip"
        Write-Host "Downloading PostgreSQL $PgVersion (~360 MB) ..."
        curl.exe -L --fail -o $zip $url
        if ($LASTEXITCODE -ne 0) { throw 'Download failed' }
    }
    Write-Host 'Extracting ...'
    tar.exe -xf $zip -C $ToolsDir
    if ($LASTEXITCODE -ne 0) { throw 'Extract failed' }
    foreach ($d in 'pgAdmin 4', 'symbols', 'doc', 'StackBuilder') {
        $p = Join-Path $PgHome $d
        if (Test-Path $p) { Remove-Item -Recurse -Force $p }
    }
    Remove-Item $zip
}

function Start-Db {
    if (Test-Running) { Write-Host "PostgreSQL already running on port $Port"; return }
    Invoke-Pg 'pg_ctl.exe' @('start', '-D', $DataDir, '-l', $LogFile, '-o', "-p $Port", '-w')
    Write-Host "PostgreSQL started on port $Port"
}

function Invoke-Sql([string]$sql, [string]$db = 'postgres') {
    Invoke-Pg 'psql.exe' @('-h', 'localhost', '-p', $Port, '-U', 'postgres', '-d', $db, '-v', 'ON_ERROR_STOP=1', '-q', '-c', $sql)
}

function Get-Scalar([string]$sql) {
    return & (Join-Path $PgBin 'psql.exe') -h localhost -p $Port -U postgres -d postgres -tAc $sql
}

function New-AppDatabases {
    if ((Get-Scalar "SELECT 1 FROM pg_roles WHERE rolname='$DbUser'") -ne '1') {
        # CREATEDB lets Prisma create its shadow database during `migrate dev`.
        Invoke-Sql "CREATE ROLE $DbUser LOGIN CREATEDB PASSWORD '$DbPass'"
    }
    foreach ($db in $Databases) {
        if ((Get-Scalar "SELECT 1 FROM pg_database WHERE datname='$db'") -ne '1') {
            Invoke-Sql "CREATE DATABASE $db OWNER $DbUser ENCODING 'UTF8' TEMPLATE template0"
        }
        Invoke-Sql 'CREATE EXTENSION IF NOT EXISTS pg_trgm' $db
    }
    Write-Host "Databases $($Databases -join ', ') (user '$DbUser') ready on localhost:$Port"
}

switch ($Command) {
    'setup' {
        Install-Binaries
        if (-not (Test-Path (Join-Path $DataDir 'PG_VERSION'))) {
            Write-Host 'Initialising cluster ...'
            # Local superuser 'postgres' with trust auth on localhost only (dev machine).
            Invoke-Pg 'initdb.exe' @('-D', $DataDir, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C')
        }
        Start-Db
        New-AppDatabases
    }
    'start'  { Start-Db }
    'stop'   {
        if (Test-Running) { Invoke-Pg 'pg_ctl.exe' @('stop', '-D', $DataDir, '-m', 'fast', '-w'); Write-Host 'Stopped' }
        else { Write-Host 'Not running' }
    }
    'status' {
        if (-not (Test-Path (Join-Path $PgBin 'postgres.exe'))) { Write-Host 'Not installed. Run: .\scripts\db.ps1 setup'; break }
        if (Test-Running) { Write-Host "Running on port $Port" } else { Write-Host 'Stopped' }
    }
    'psql'   {
        $env:PGPASSWORD = $DbPass
        & (Join-Path $PgBin 'psql.exe') -h localhost -p $Port -U $DbUser -d 'varidhi_dev'
    }
    'reset'  {
        Start-Db
        foreach ($db in $Databases) { Invoke-Sql "DROP DATABASE IF EXISTS $db WITH (FORCE)" }
        New-AppDatabases
    }
}
