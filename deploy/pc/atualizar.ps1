# Atualiza para a versão nova do GitHub e religa tudo. Os dados ficam guardados.
. (Join-Path $PSScriptRoot "comum.ps1")
Push-Location $Repo
try {
  & (Join-Path $PSScriptRoot "parar.ps1")
  Escrever "Fazendo um backup antes de atualizar..."
  & docker @Compose up -d banco
  & docker @Compose run --rm backup sh /deploy/backup.sh agora
  Escrever "Baixando a versão nova..."
  & git pull --ff-only
  if ($LASTEXITCODE -ne 0) { throw "git pull falhou. Nada foi mudado." }
  & pnpm install --frozen-lockfile
  & docker @Compose build
  & (Join-Path $PSScriptRoot "iniciar.ps1")
} finally { Pop-Location }
