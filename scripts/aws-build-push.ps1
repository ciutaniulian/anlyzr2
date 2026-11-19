param(
    [Parameter(Mandatory=$true)][string]$BackendRepository,
    [Parameter(Mandatory=$true)][string]$FrontendRepository,
    [Parameter(Mandatory=$true)][string]$Tag,
    [string]$Region = $(if ($env:AWS_REGION) { $env:AWS_REGION } else { 'eu-central-1' })
)
$ErrorActionPreference = 'Stop'
if ($Tag -notmatch '^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$') { throw 'Invalid immutable release tag.' }
$registry = $BackendRepository.Split('/')[0]
if ($FrontendRepository.Split('/')[0] -ne $registry) { throw 'Both repositories must use the same registry.' }
$password = & aws ecr get-login-password --region $Region
if ($LASTEXITCODE -ne 0) { throw 'ECR authentication failed.' }
$password | docker login --username AWS --password-stdin $registry
if ($LASTEXITCODE -ne 0) { throw 'Docker login failed.' }
docker buildx build --platform linux/arm64 --push -t "${BackendRepository}:$Tag" ./backend
if ($LASTEXITCODE -ne 0) { throw 'Backend ARM64 build/push failed.' }
docker buildx build --platform linux/arm64 --push -t "${FrontendRepository}:$Tag" .
if ($LASTEXITCODE -ne 0) { throw 'Frontend ARM64 build/push failed.' }
Write-Host 'ARM64 images pushed. Record their digests and keep the previous release for rollback.'
