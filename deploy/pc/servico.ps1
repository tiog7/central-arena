# Modo PC sem Docker: mantém um serviço da Central Arena rodando. Se cair, volta sozinho em 15 segundos.
# Uso (o iniciar.ps1 chama sozinho): servico.ps1 -Nome api|agentes|web|vigia
# Log: C:\CentralArena\logs\<nome>-AAAA-MM-DD.log (guarda 14 dias)
param([Parameter(Mandatory = $true)][ValidateSet("api", "agentes", "web", "vigia")][string]$Nome)
. (Join-Path $PSScriptRoot "comum.ps1")
New-Item -ItemType Directory -Force -Path $Logs | Out-Null
# Saída dos programas direto no log, em UTF-8 e linha a linha.
function Rodar($comando) { & cmd.exe /d /c "$comando >> `"$log`" 2>&1" }

while ($true) {
  $vars = Carregar-Env-Nativo
  $log = Join-Path $Logs ("$Nome-{0:yyyy-MM-dd}.log" -f (Get-Date))
  "[$(Get-Date -Format s)] $Nome iniciando" | Out-File -Append -Encoding utf8 $log
  Push-Location $Repo
  try {
    switch ($Nome) {
      "api" {
        # Igual ao Docker: aplica as migrações e o seed (idempotente) antes de subir.
        for ($i = 0; $i -lt 60 -and -not (Banco-Responde); $i++) { Start-Sleep -Seconds 5 }
        Rodar "pnpm --filter @arena/db migrate"
        if ($vars['SENHA_INICIAL_FABIANO'] -and $vars['SENHA_INICIAL_JAQUELINE']) { Rodar "pnpm --filter @arena/db seed" }
        else { "[$(Get-Date -Format s)] seed pulado: faltam as senhas iniciais no .env" | Out-File -Append -Encoding utf8 $log }
        Rodar "pnpm --filter @arena/api start"
      }
      "agentes" {
        New-Item -ItemType Directory -Force -Path $env:PASTA_VIDEOS | Out-Null
        Rodar "pnpm --filter @arena/agentes start"
      }
      "web" { Rodar "node `"$(Join-Path $PSScriptRoot 'servidor-web.mjs')`"" }
      "vigia" { & (Join-Path $PSScriptRoot "vigia.ps1") *>&1 | Out-File -Append -Encoding utf8 $log }
    }
  } finally { Pop-Location }
  "[$(Get-Date -Format s)] $Nome parou (código $LASTEXITCODE); reinicia em 15 s" | Out-File -Append -Encoding utf8 $log
  Get-ChildItem $Logs -Filter "$Nome-*.log" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 15
}
