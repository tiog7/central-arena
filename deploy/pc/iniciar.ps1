# Liga a Central Arena e o robô do Next Fit. Se algo já estiver rodando, deixa como está.
# Roda sozinho quando o Windows entra e a cada 15 minutos (tarefa "Central Arena" no Agendador de Tarefas).
# Modo "nativo" (sem Docker): PostgreSQL do Windows + API, agentes, site e vigia com Node.
# Modo "docker": banco, API, site, agentes, backup e vigia pelo Docker Desktop.
param([switch]$Retomar)
. (Join-Path $PSScriptRoot "comum.ps1")
if ($Retomar) { Enable-ScheduledTask -TaskName "Central Arena" -ErrorAction SilentlyContinue | Out-Null }
New-Item -ItemType Directory -Force -Path $Logs | Out-Null
Start-Transcript -Append -Path (Join-Path $Logs "iniciar.log") | Out-Null
try {
  $vars = Ler-Env
  $modo = Modo-PC
  Escrever "Modo: $modo"
  if ($modo -eq "nativo") {
    $svc = Get-Service "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($svc -and $svc.Status -ne "Running") { try { Start-Service $svc.Name -ErrorAction Stop } catch { Escrever "Não consegui ligar o PostgreSQL ($($svc.Name)): $_" } }
    for ($i = 0; $i -lt 24 -and -not (Banco-Responde); $i++) { Start-Sleep -Seconds 5 }
    if (-not (Banco-Responde)) { Escrever "O banco (PostgreSQL) não respondeu; os serviços vão tentar de novo." }
    if (-not (Test-Path (Join-Path $Repo "apps\web\dist\index.html"))) {
      Escrever "Montando o app (só na primeira vez)..."
      Push-Location $Repo; & pnpm --filter "@arena/web" build; Pop-Location
    }
    foreach ($s in $ServicosNativos) { Iniciar-Servico $s }
  } else {
    Esperar-Docker
    $perfis = @()
    if ($vars['IP_LOCAL']) { $perfis = @("--profile", "celular") }
    Escrever "Subindo os serviços..."
    & docker @Compose @perfis up -d
    if ($LASTEXITCODE -ne 0) { throw "docker compose falhou ($LASTEXITCODE)" }
  }
  for ($i = 0; $i -lt 36 -and -not (App-Responde); $i++) { Start-Sleep -Seconds 5 }
  if (App-Responde) { Escrever "App no ar em http://localhost:8080" } else { Escrever "O app ainda não respondeu; os serviços continuam tentando." }
  if (Processo-Servico "robo") { Escrever "Robô do Next Fit já está rodando." }
  else {
    Escrever "Ligando o robô do Next Fit..."
    Start-Process powershell.exe -WindowStyle Hidden -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot 'robo.ps1')`"")
  }
} finally { Stop-Transcript | Out-Null }
