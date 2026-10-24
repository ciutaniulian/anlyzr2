$ErrorActionPreference = 'Stop'
$global:awsMockParameters = @{}
$global:awsMockDenied = $false
$global:awsMockFailedWrite = $false
$global:awsMockWrites = 0
function global:aws {
    $global:LASTEXITCODE = 0
    $name = $args[([Array]::IndexOf($args, '--name') + 1)]
    if ($global:awsMockDenied) { $global:LASTEXITCODE = 254; return 'AccessDeniedException' }
    if ($args[1] -eq 'get-parameter') {
        if ($global:awsMockParameters.ContainsKey($name)) { return $name }
        $global:LASTEXITCODE = 254
        return 'ParameterNotFound'
    }
    if ($args[1] -eq 'put-parameter') {
        if ($args -contains '--overwrite') { throw 'Unsafe overwrite flag' }
        if ($global:awsMockFailedWrite) { $global:LASTEXITCODE = 254; return 'Write failed' }
        $global:awsMockParameters[$name] = $args[([Array]::IndexOf($args, '--value') + 1)]
        $global:awsMockWrites++
        return '{}'
    }
    throw 'Unexpected mock operation'
}
try {
    $provision = Join-Path $PSScriptRoot '../aws-provision-parameters.ps1'
    & $provision
    if ($global:awsMockWrites -ne 2) { throw 'Expected two creations' }
    $original = $global:awsMockParameters['/anlyzr/test/POSTGRES_PASSWORD']
    & $provision
    if ($global:awsMockWrites -ne 2 -or $original -ne $global:awsMockParameters['/anlyzr/test/POSTGRES_PASSWORD']) { throw 'Rerun rotated credentials' }
    Write-Output 'PASS existing secrets preserved on repeat'
    $global:awsMockDenied = $true
    $threw = $false
    try { & $provision } catch { $threw = $true }
    if (-not $threw -or $global:awsMockWrites -ne 2) { throw 'Access denied should stop' }
    Write-Output 'PASS permission failure does not write'
    $global:awsMockDenied = $false
    $global:awsMockFailedWrite = $true
    $global:awsMockParameters.Clear()
    $threw = $false
    try { & $provision } catch { $threw = $true }
    if (-not $threw) { throw 'Failed write should stop' }
    Write-Output 'PASS failed write is not reported successful'
} finally { Remove-Item Function:/aws }
