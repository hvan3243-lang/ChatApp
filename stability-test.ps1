# Stability Test for DecentralChat
$url = "https://chatappblockchain-production.up.railway.app"
$apiUrl = "https://chatappblockchain-production.up.railway.app/api/test"
$testCount = 0
$successCount = 0
$failCount = 0

Write-Host "Starting stability test for DecentralChat..." -ForegroundColor Green
Write-Host "URL: $url" -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop the test" -ForegroundColor Yellow
Write-Host ""

while ($true) {
    $testCount++
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    
    try {
        # Test main page
        $response = Invoke-WebRequest -Uri $url -TimeoutSec 10 -ErrorAction Stop
        
        if ($response.StatusCode -eq 200) {
            $successCount++
            Write-Host "[$timestamp] Test #$testCount - SUCCESS (Status: $($response.StatusCode))" -ForegroundColor Green
        } else {
            $failCount++
            Write-Host "[$timestamp] Test #$testCount - FAIL (Status: $($response.StatusCode))" -ForegroundColor Red
        }
        
        # Test API endpoint
        $apiResponse = Invoke-WebRequest -Uri $apiUrl -TimeoutSec 5 -ErrorAction Stop
        if ($apiResponse.StatusCode -eq 200) {
            Write-Host "  API Health: OK" -ForegroundColor Green
        }
        
    } catch {
        $failCount++
        Write-Host "[$timestamp] Test #$testCount - ERROR: $($_.Exception.Message)" -ForegroundColor Red
    }
    
    # Show statistics every 10 tests
    if ($testCount % 10 -eq 0) {
        $successRate = [math]::Round(($successCount / $testCount) * 100, 2)
        Write-Host ""
        Write-Host "=== STATISTICS ===" -ForegroundColor Cyan
        Write-Host "Total Tests: $testCount" -ForegroundColor White
        Write-Host "Success: $successCount" -ForegroundColor Green
        Write-Host "Failures: $failCount" -ForegroundColor Red
        Write-Host "Success Rate: $successRate%" -ForegroundColor Yellow
        Write-Host ""
    }
    
    Start-Sleep -Seconds 30
}