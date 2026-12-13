# Liga a Central Arena: Docker (banco, API, site, agentes, backup, vigia) e o robô do Next Fit.
# Roda sozinho quando o Windows entra (tarefa "Central Arena" no Agendador de Tarefas).
. (Join-Path $PSScriptRoot "comum.ps1")
New-Item -ItemType Directory -Force -Path $Logs | Out-Null
Start-Transcript -Append -Path (Join-Path $Logs "iniciar.log") | Out-Null
try {
  Esperar-Docker
  $vars = Ler-Env
  $perfis = @()
  if ($vars['IP_LOCAL']) { $perfis = @("--profile", "celular") }
  Escrever "Subindo os serviços..."
  & docker @Compose @perfis up -d
  if ($LASTEXITCODE -ne 0) { throw "docker compose falhou ($LASTEXITCODE)" }
  for ($i = 0; $i -lt 36 -and -not (App-Responde); $i++) { Start-Sleep -Seconds 5 }
  if (App-Responde) { Escrever "App no ar em http://localhost:8080" } else { Escrever "O app ainda não respondeu; o Docker continua tentando." }
  $rodando = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like "*deploy\pc\robo.ps1*" }
  if ($rodando) { Escrever "Robô do Next Fit já está rodando." }
  else {
    Escrever "Ligando o robô do Next Fit..."
    Start-Process powershell.exe -WindowStyle Hidden -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $PSScriptRoot "robo.ps1"))
  }
} finally { Stop-Transcript | Out-Null }
