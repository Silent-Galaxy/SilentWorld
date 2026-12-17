$ErrorActionPreference = 'Continue'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

function Invoke-Native {
    param(
        [Parameter(Mandatory)][string]$Command,
        [string[]]$Arguments = @()
    )
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed ($LASTEXITCODE): $Command $($Arguments -join ' ')"
    }
}

function Refresh-SessionPath {
    $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $env:Path = "$machinePath;$userPath"
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw 'Git is not installed. Please install Git for Windows first.'
}

Write-Host '==> 1/3 Preparing Git & commit...' -ForegroundColor Cyan
if (-not (Test-Path '.git')) {
    Invoke-Native 'git' @('init')
    Invoke-Native 'git' @('branch', '-M', 'main')
}

$gitName = (& git config user.name 2>$null)
$gitEmail = (& git config user.email 2>$null)
if ([string]::IsNullOrWhiteSpace($gitName)) {
    $gitName = Read-Host 'Enter your Git name (one-time)'
    Invoke-Native 'git' @('config', 'user.name', $gitName)
}
if ([string]::IsNullOrWhiteSpace($gitEmail)) {
    $gitEmail = Read-Host 'Enter your Git email (one-time)'
    Invoke-Native 'git' @('config', 'user.email', $gitEmail)
}

Invoke-Native 'git' @('add', '-A')
$hasHead = $false
& git rev-parse --verify HEAD 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) { $hasHead = $true }
$pending = (& git status --porcelain)
if (-not $hasHead -or $pending) {
    $commitMsg = if ($hasHead) { 'chore: update deploy' } else { 'chore: initial commit' }
    Invoke-Native 'git' @('commit', '-m', $commitMsg)
}

Write-Host '==> 2/3 Creating/pushing GitHub repository...' -ForegroundColor Cyan
$originUrl = (& git remote get-url origin 2>$null)
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($originUrl)) {
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            Write-Host 'Installing GitHub CLI (gh)...' -ForegroundColor Yellow
            Invoke-Native 'winget' @('install', '--id', 'GitHub.cli', '-e', '--source', 'winget', '--accept-package-agreements', '--accept-source-agreements')
            Refresh-SessionPath
        }
    }

    if (Get-Command gh -ErrorAction SilentlyContinue) {
        & gh auth status 2>$null | Out-Null
        if ($LASTEXITCODE -ne 0) {
            Write-Host 'Opening browser for GitHub login (one-time)...' -ForegroundColor Yellow
            Invoke-Native 'gh' @('auth', 'login', '--web', '--git-protocol', 'https')
        }
        & gh auth setup-git 2>$null | Out-Null
        $repoName = Split-Path -Leaf $projectRoot
        & gh repo create $repoName --private --source=. --remote=origin --push
        if ($LASTEXITCODE -ne 0) {
            $customName = Read-Host "Repo '$repoName' failed or exists. Enter another GitHub repo name"
            Invoke-Native 'gh' @('repo', 'create', $customName.Trim(), '--private', '--source=.', '--remote=origin', '--push')
        }
    } else {
        $manualUrl = Read-Host 'GitHub CLI unavailable. Paste an empty GitHub repo URL (or Enter to skip)'
        if (-not [string]::IsNullOrWhiteSpace($manualUrl)) {
            Invoke-Native 'git' @('remote', 'add', 'origin', $manualUrl.Trim())
            Invoke-Native 'git' @('push', '-u', 'origin', 'main')
        }
    }
} else {
    $branch = (& git rev-parse --abbrev-ref HEAD).Trim()
    Invoke-Native 'git' @('push', '-u', 'origin', $branch)
}

Write-Host '==> 3/3 Building & deploying to Cloudflare...' -ForegroundColor Cyan
Invoke-Native 'npm' @('run', 'build')
& npx --yes wrangler whoami 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Opening browser for Cloudflare login (one-time)...' -ForegroundColor Yellow
    Invoke-Native 'npx' @('--yes', 'wrangler', 'login')
}
Invoke-Native 'npx' @('--yes', 'wrangler', 'deploy')
Write-Host 'Done! Live on Cloudflare and backed up on GitHub.' -ForegroundColor Green