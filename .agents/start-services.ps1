# Start Spring Boot and Cloudflare Tunnel Services
$ErrorActionPreference = "Stop"

$sbLog = "d:\anlyzr2\.agents\springboot.log"
$sbErr = "d:\anlyzr2\.agents\springboot_err.log"
$sbPidFile = "d:\anlyzr2\.agents\springboot.pid"

$cfLog = "d:\anlyzr2\.agents\cloudflared.log"
$cfPidFile = "d:\anlyzr2\.agents\cloudflared.pid"

# Cleanup any previous processes if pid files exist
if (Test-Path $sbPidFile) {
    $oldPid = Get-Content $sbPidFile -ErrorAction SilentlyContinue
    if ($oldPid) { Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue }
    Remove-Item $sbPidFile -Force -ErrorAction SilentlyContinue
}
if (Test-Path $cfPidFile) {
    $oldPid = Get-Content $cfPidFile -ErrorAction SilentlyContinue
    if ($oldPid) { Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue }
    Remove-Item $cfPidFile -Force -ErrorAction SilentlyContinue
}

if (Test-Path $sbLog) { Remove-Item $sbLog -Force -ErrorAction SilentlyContinue }
if (Test-Path $sbErr) { Remove-Item $sbErr -Force -ErrorAction SilentlyContinue }
if (Test-Path $cfLog) { Remove-Item $cfLog -Force -ErrorAction SilentlyContinue }

Write-Host "Starting Spring Boot on port 8080..."
$sbProc = Start-Process -FilePath "java" -ArgumentList "-Dspring.profiles.active=dev", "-jar", "d:\anlyzr2\backend\target\analyzr-backend-0.1.0.jar" -RedirectStandardOutput $sbLog -RedirectStandardError $sbErr -WindowStyle Hidden -PassThru
$sbProc.Id | Out-File -FilePath $sbPidFile -Encoding ascii

Write-Host "Waiting for Spring Boot to become healthy on http://127.0.0.1:8080/actuator/health..."
$sbHealthy = $false
$sw = [System.Diagnostics.Stopwatch]::StartNew()
while ($sw.Elapsed.TotalSeconds -lt 40) {
    try {
        $res = Invoke-RestMethod -Uri "http://127.0.0.1:8080/actuator/health" -Method Get -TimeoutSec 2 -ErrorAction Stop
        if ($res.status -eq "UP") {
            $sbHealthy = $true
            break
        }
    } catch {
        Start-Sleep -Milliseconds 800
    }
}

if (-not $sbHealthy) {
    Write-Error "Spring Boot failed to reach UP status within 40 seconds."
    if (Test-Path $sbErr) { Get-Content $sbErr -Tail 30 }
    exit 1
}
Write-Host "Spring Boot is UP on port 8080! PID: $($sbProc.Id)"

Write-Host "Starting Cloudflare quick tunnel forwarding to http://127.0.0.1:8080..."
$cfProc = Start-Process -FilePath "cloudflared" -ArgumentList "tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:8080", "--logfile", $cfLog -WindowStyle Hidden -PassThru
$cfProc.Id | Out-File -FilePath $cfPidFile -Encoding ascii

Write-Host "Waiting for tunnel URL and Edge registration..."
$tunnelUrl = $null
$registered = $false
$sw.Restart()

while ($sw.Elapsed.TotalSeconds -lt 35) {
    if (Test-Path $cfLog) {
        $content = Get-Content $cfLog -Raw -ErrorAction SilentlyContinue
        if ($content) {
            if (-not $tunnelUrl) {
                $m = [regex]::Match($content, 'https://[a-zA-Z0-9-]+\.trycloudflare\.com')
                if ($m.Success) {
                    $tunnelUrl = $m.Value
                    Write-Host "Extracted Tunnel URL: $tunnelUrl"
                }
            }
            if ($content -match "Registered tunnel connection") {
                $registered = $true
                Write-Host "Tunnel connection registered at Cloudflare edge!"
                break
            }
        }
    }
    Start-Sleep -Milliseconds 500
}

if (-not $tunnelUrl -or -not $registered) {
    Write-Error "Failed to obtain active tunnel registration within 35 seconds."
    exit 1
}

Write-Host "Waiting 12 seconds for authoritative DNS propagation..."
Start-Sleep -Seconds 12

Write-Host "Verifying actuator health via public tunnel: $tunnelUrl/actuator/health"
$publicHealthy = $false
for ($i = 0; $i -lt 5; $i++) {
    try {
        $pubRes = Invoke-RestMethod -Uri "$tunnelUrl/actuator/health" -Method Get -TimeoutSec 5 -ErrorAction Stop
        if ($pubRes.status -eq "UP") {
            $publicHealthy = $true
            break
        }
    } catch {
        Write-Host "Public health check attempt $($i+1) failed: $($_.Exception.Message). Retrying..."
        Start-Sleep -Seconds 3
    }
}

if (-not $publicHealthy) {
    Write-Error "Public health check via tunnel failed."
    exit 1
}

Write-Host "PUBLIC TUNNEL READY: $tunnelUrl"
[PSCustomObject]@{
    Status = "READY"
    TunnelUrl = $tunnelUrl
    SpringBootPid = $sbProc.Id
    CloudflaredPid = $cfProc.Id
} | Format-List
