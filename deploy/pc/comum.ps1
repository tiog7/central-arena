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

function App-Responde {
  try { return (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "http://localhost:8080/api/saude").StatusCode -eq 200 } catch { return $false }
}
