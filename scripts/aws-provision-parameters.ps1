<# Initializes missing secrets only. Existing database/JWT secrets are never rotated. #>
param([string]$Prefix = '/anlyzr/test', [string]$Region = $(if ($env:AWS_REGION) { $env:AWS_REGION } else { 'eu-central-1' }))
$ErrorActionPreference = 'Stop'
function Ensure-Parameter([string]$Name, [scriptblock]$Factory) {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $probe = & aws ssm get-parameter --name $Name --region $Region --query 'Parameter.Name' --output text 2>&1
    $exitCode = $LASTEXITCODE
    $ErrorActionPreference = $prevEap
    if ($exitCode -eq 0) {
        Write-Host "Keeping existing parameter: $Name"
        return
    }
    if (($probe -join "`n") -notmatch 'ParameterNotFound') {
        throw "Cannot inspect $Name. Check AWS authentication/permissions; no values changed."
    }
    $value = & $Factory
    $ErrorActionPreference = 'Continue'
    $null = & aws ssm put-parameter --name $Name --value $value --type SecureString --region $Region 2>&1
    $putExit = $LASTEXITCODE
    $ErrorActionPreference = $prevEap
    if ($putExit -ne 0) { throw "Failed to create $Name; stopped. Existing values were not overwritten." }
    Write-Host "Created parameter: $Name"
}
function New-SecureToken {
    $bytes = New-Object byte[] 48
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    [Convert]::ToBase64String($bytes)
}
Ensure-Parameter "$Prefix/POSTGRES_PASSWORD" { New-SecureToken }
Ensure-Parameter "$Prefix/JWT_SECRET" { New-SecureToken }
Write-Host 'Secret initialization completed. No existing secrets were rotated.'
