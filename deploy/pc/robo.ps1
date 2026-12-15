# Robô do Next Fit rodando direto neste PC, com o Chrome instalado e a sessão numa pasta fixa.
# Só lê. Se cair, volta sozinho em 30 segundos. O log fica em C:\CentralArena\logs\robo-AAAA-MM-DD.log
. (Join-Path $PSScriptRoot "comum.ps1")
New-Item -ItemType Directory -Force -Path $Logs | Out-Null
$env:NODE_ENV = "production"
while ($true) {
  $vars = Ler-Env
  foreach ($k in $vars.Keys) { Set-Item -Path "env:$k" -Value $vars[$k] }
  # O banco fica no Docker, visível só para este PC na porta 5433.
  $env:DATABASE_URL = "postgresql://arena:$($vars['SENHA_BANCO'])@127.0.0.1:5433/arena"
  if (-not $env:NEXTFIT_PASTA_SESSAO) { $env:NEXTFIT_PASTA_SESSAO = Join-Path $Base "sessao-nextfit" }
  $log = Join-Path $Logs ("robo-{0:yyyy-MM-dd}.log" -f (Get-Date))
  "[$(Get-Date -Format s)] robô iniciando" | Out-File -Append -Encoding utf8 $log
  Push-Location $Repo
  try { & cmd.exe /d /c "pnpm --filter @arena/nextfit exec tsx `"$(Join-Path $PSScriptRoot 'robo-windows.mjs')`" >> `"$log`" 2>&1" } finally { Pop-Location }
  "[$(Get-Date -Format s)] robô parou (código $LASTEXITCODE); reinicia em 30 s" | Out-File -Append -Encoding utf8 $log
  # guarda só 14 dias de log
  Get-ChildItem $Logs -Filter "robo-*.log" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 30
}
