# Inicia ou reinicia a API local do Resenha FC (scripts/api_admin.py na porta 8001)
# em processo totalmente isolado, conectada ao MotherDuck.

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$OutLog = Join-Path $Root 'api.log'
$ErrLog = Join-Path $Root 'api.err.log'

# 1. Encerra qualquer processo anterior na porta 8001
$conns = Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue
if ($conns) {
    $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($p in $pids) {
        if ($p -and $p -gt 0) {
            try {
                Stop-Process -Id $p -Force -ErrorAction Stop
                Write-Output "Encerrado processo anterior na porta 8001 (PID $p)."
            } catch {
                Write-Warning "Nao foi possivel encerrar PID ${p}: $($_.Exception.Message)"
            }
        }
    }
    Start-Sleep -Milliseconds 600
}

# 2. Localiza o executavel Python
$py = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $py) {
    throw "Executavel 'python' nao encontrado no PATH."
}

# 3. Sobe scripts/api_admin.py em console oculto isolado
$proc = Start-Process `
    -FilePath $py `
    -ArgumentList 'scripts/api_admin.py' `
    -WorkingDirectory $Root `
    -WindowStyle Hidden `
    -RedirectStandardOutput $OutLog `
    -RedirectStandardError $ErrLog `
    -PassThru

# 4. Aguarda a API responder em http://127.0.0.1:8001/api/health
$ok = $false
$healthJson = ''
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    if ($proc.HasExited) {
        break
    }
    try {
        $resp = Invoke-WebRequest -Uri 'http://127.0.0.1:8001/api/health' -UseBasicParsing -TimeoutSec 3
        if ($resp.StatusCode -eq 200) {
            $ok = $true
            $healthJson = $resp.Content
            break
        }
    } catch {
        # Ainda iniciando / conectando no MotherDuck
    }
}

if ($ok) {
    Write-Output "API do Resenha FC iniciada em http://127.0.0.1:8001 (PID $($proc.Id))."
    Write-Output "Health: $healthJson"
    exit 0
}

Write-Error "API nao respondeu na porta 8001. Verifique $ErrLog."
if (Test-Path $ErrLog) {
    Get-Content $ErrLog -Tail 30
}
exit 1
