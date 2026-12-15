# Funções usadas pelos outros scripts da Central Arena no PC.
# "Continue": no Windows PowerShell 5.1, mensagens normais do docker e do pnpm saem como erro; os scripts conferem os códigos de saída.
$ErrorActionPreference = "Continue"
$Repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Base = if ($env:CENTRAL_ARENA_PASTA) { $env:CENTRAL_ARENA_PASTA } else { "C:\CentralArena" }
$Logs = Join-Path $Base "logs"
$Compose = @("compose", "-f", (Join-Path $Repo "docker-compose.pc.yml"), "--env-file", (Join-Path $Repo ".env"))

function Escrever($texto) { Write-Host ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $texto) }

function Ler-Env {
  $vars = @{}
  $arq = Join-Path $Repo ".env"
  if (-not (Test-Path $arq)) { throw "Falta o arquivo .env. Rode primeiro deploy\pc\instalar.cmd." }
  foreach ($linha in Get-Content $arq -Encoding UTF8) {
    if ($linha -match '^\s*#' -or $linha -notmatch '=') { continue }
    $i = $linha.IndexOf('=')
    $vars[$linha.Substring(0, $i).Trim()] = $linha.Substring($i + 1).Trim()
  }
  return $vars
}

function Esperar-Docker {
  $docker = Get-Command docker -ErrorAction SilentlyContinue
  if (-not $docker) { throw "O Docker Desktop não está instalado." }
  for ($i = 0; $i -lt 60; $i++) {
    & docker info *> $null
    if ($LASTEXITCODE -eq 0) { return }
    if ($i -eq 0) {
      $exe = Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
      if (Test-Path $exe) { Escrever "Abrindo o Docker Desktop..."; Start-Process $exe }
    }
    Start-Sleep -Seconds 5
  }
  throw "O Docker Desktop não respondeu em 5 minutos."
}

# Programas instalados pelo winget e o pnpm (npm -g) entram no PATH mesmo sem reabrir o Windows.
# C:\CentralArena\ferramentas guarda o pnpm e o FFmpeg fora do AppData (que alguns apps enxergam numa cópia só deles).
function Recarregar-Path {
  $ferr = Join-Path $Base "ferramentas"
  $env:Path = "$ferr;$(Join-Path $ferr 'ffmpeg');" + [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User") + ";" + (Join-Path $env:APPDATA "npm")
}
Recarregar-Path

# Modo do PC: "docker" (Docker Desktop) ou "nativo" (Node + PostgreSQL instalados no Windows, sem Docker).
# O nativo é o padrão quando o Docker não está instalado (por exemplo, BIOS sem virtualização).
function Modo-PC {
  $arq = Join-Path $Repo ".env"
  if (Test-Path $arq) {
    $linha = Get-Content $arq -Encoding UTF8 | Where-Object { $_ -match '^\s*MODO_PC\s*=' } | Select-Object -First 1
    if ($linha) { return ($linha -split '=', 2)[1].Trim().ToLower() }
  }
  if (Get-Command docker -ErrorAction SilentlyContinue) { return "docker" } else { return "nativo" }
}

$PgBin = Get-ChildItem "$env:ProgramFiles\PostgreSQL\*\bin\pg_dump.exe" -ErrorAction SilentlyContinue | Sort-Object FullName | Select-Object -Last 1 | ForEach-Object { $_.DirectoryName }
$ServicosNativos = @("api", "agentes", "web", "vigia")

# Carrega o .env nas variáveis deste processo, com os endereços do modo nativo (tudo em 127.0.0.1).
function Carregar-Env-Nativo {
  $vars = Ler-Env
  foreach ($k in $vars.Keys) { Set-Item -Path "env:$k" -Value $vars[$k] }
  $porta = if ($vars['PORTA_BANCO']) { $vars['PORTA_BANCO'] } else { "5433" }
  $env:DATABASE_URL = "postgresql://arena:$($vars['SENHA_BANCO'])@127.0.0.1:$porta/arena"
  $env:HOST = "127.0.0.1"
  $env:PORT = "3001"
  $env:NODE_ENV = "production"
  if (-not $env:PASTA_VIDEOS) { $env:PASTA_VIDEOS = Join-Path $Base "videos" }
  if (-not $env:FONTE_CAPA) { $env:FONTE_CAPA = "C:/Windows/Fonts/arialbd.ttf" }
  return $vars
}

function Processo-Servico($nome) {
  $alvo = if ($nome -eq "robo") { "*deploy\pc\robo.ps1*" } else { "*deploy\pc\servico.ps1*-Nome $nome*" }
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like $alvo }
}

function Iniciar-Servico($nome) {
  if (Processo-Servico $nome) { Escrever "$nome já está rodando."; return }
  Escrever "Ligando $nome..."
  Start-Process powershell.exe -WindowStyle Hidden -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot 'servico.ps1')`"", "-Nome", $nome)
}

function Parar-Servico($nome) {
  # /T fecha junto o Node (e, no robô, a aba sem janela do Chrome).
  foreach ($p in @(Processo-Servico $nome)) { & taskkill /PID $p.ProcessId /T /F *> $null }
}

function Banco-Responde {
  if (-not $PgBin) { return $false }
  & (Join-Path $PgBin "pg_isready.exe") -h 127.0.0.1 -p 5433 -q
  return $LASTEXITCODE -eq 0
}

function Avisar-Ntfy($titulo, $texto, $prioridade = "high") {
  $vars = Ler-Env
  if (-not $vars['NTFY_TOPICO']) { return }
  $url = if ($vars['NTFY_URL']) { $vars['NTFY_URL'] } else { "https://ntfy.sh" }
  $cab = @{ Title = "Central Arena: $titulo"; Priority = $prioridade }
  if ($vars['NTFY_TOKEN']) { $cab.Authorization = "Bearer $($vars['NTFY_TOKEN'])" }
  try { Invoke-RestMethod -Method Post -Uri "$url/$($vars['NTFY_TOPICO'])" -Headers $cab -Body ([Text.Encoding]::UTF8.GetBytes($texto)) -TimeoutSec 15 | Out-Null } catch { }
}

function App-Responde {
  try { return (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "http://localhost:8080/api/saude").StatusCode -eq 200 } catch { return $false }
}
