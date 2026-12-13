# Restaura um backup do banco. ATENÇÃO: troca TODOS os dados atuais pelos do backup.
# Uso: restaurar.cmd C:\CentralArena\backups\arena-AAAA-MM-DD.dump
param([Parameter(Mandatory = $true)][string]$Arquivo)
. (Join-Path $PSScriptRoot "comum.ps1")
if (-not (Test-Path $Arquivo)) { throw "Arquivo não encontrado: $Arquivo" }
$resp = Read-Host "Isto troca TODOS os dados atuais pelos de $Arquivo. Digite RESTAURAR para continuar"
if ($resp -ne "RESTAURAR") { Escrever "Cancelado."; exit 1 }
& (Join-Path $PSScriptRoot "parar.ps1")
if ((Modo-PC) -eq "nativo") {
  # Antes de trocar, guarda uma cópia dos dados de agora (nada se perde).
  $vars = Ler-Env
  $env:PGPASSWORD = $vars['SENHA_BANCO']
  $copia = Join-Path $Base ("backups\antes-de-restaurar-{0:yyyyMMdd-HHmmss}.dump" -f (Get-Date))
  & (Join-Path $PgBin "pg_dump.exe") -h 127.0.0.1 -p 5433 -U arena -d arena -Fc -f $copia
  if ($LASTEXITCODE -ne 0) { Remove-Item env:PGPASSWORD; throw "Não consegui guardar a cópia dos dados atuais; nada foi trocado." }
  Escrever "Cópia dos dados de agora: $copia"
  & (Join-Path $PgBin "pg_restore.exe") -h 127.0.0.1 -p 5433 -U arena -d arena --clean --if-exists $Arquivo
  Remove-Item env:PGPASSWORD
} else {
  & docker @Compose up -d banco
  Start-Sleep -Seconds 10
  & docker @Compose cp $Arquivo banco:/tmp/restaurar.dump
  & docker @Compose exec -T banco pg_restore -U arena -d arena --clean --if-exists /tmp/restaurar.dump
  & docker @Compose exec -T banco rm -f /tmp/restaurar.dump
}
& (Join-Path $PSScriptRoot "iniciar.ps1")
Escrever "Backup restaurado."
