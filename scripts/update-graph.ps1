$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$graphifyCommand = Get-Command graphify -ErrorAction SilentlyContinue
$graphifyExecutable = if ($graphifyCommand) { $graphifyCommand.Source } else { Join-Path $env:USERPROFILE '.local/bin/graphify.exe' }
$previousBackupSetting = $env:GRAPHIFY_NO_BACKUP
try {
    $env:GRAPHIFY_NO_BACKUP = '1'
    & $graphifyExecutable update $projectRoot
    if ($LASTEXITCODE -ne 0) { throw 'Graphify update failed.' }
} finally {
    $env:GRAPHIFY_NO_BACKUP = $previousBackupSetting
}
