# Vitrine: uma cópia da Central só com dados inventados, em http://localhost:8090.
# Serve para conferir o visual e tirar prints sem mostrar nenhum aluno real. Usa o banco de testes (arena_test).
# Entrar: dono@vitrine.local ou recepcao@vitrine.local, senha "vitrine-arena" (só valem na vitrine).
# Parar: feche as duas janelas do PowerShell que ela abriu (ou reinicie o PC). A Central de verdade não é tocada.
. (Join-Path $PSScriptRoot "comum.ps1")
$vars = Carregar-Env-Nativo
$env:DATABASE_URL = $env:DATABASE_URL -replace '/arena(\?|$)', '/arena_test$1'
if ($env:DATABASE_URL -notmatch '_test') { throw "Não achei o banco de testes." }
Push-Location $Repo
try {
  pnpm --filter @arena/db migrate | Out-Null
  pnpm --filter @arena/db vitrine
} finally { Pop-Location }
$env:PORT = "3101"; $env:HOST = "127.0.0.1"; $env:JWT_SECRET = [guid]::NewGuid().ToString() + [guid]::NewGuid().ToString()
Remove-Item env:NTFY_TOPICO, env:SLACK_WEBHOOK_URL, env:VAPID_PUBLICA, env:VAPID_PRIVADA -ErrorAction SilentlyContinue
Start-Process powershell.exe -WindowStyle Minimized -ArgumentList @("-NoProfile", "-Command", "Set-Location '$Repo'; pnpm --filter @arena/api start")
$env:PORTA_WEB = "8090"
Start-Process powershell.exe -WindowStyle Minimized -ArgumentList @("-NoProfile", "-Command", "node '$(Join-Path $PSScriptRoot 'servidor-web.mjs')'")
Escrever "Vitrine em http://localhost:8090 (dados inventados)."
