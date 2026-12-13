# Restaura um backup do banco. ATENÇÃO: troca TODOS os dados atuais pelos do backup.
# Uso: restaurar.cmd C:\CentralArena\backups\arena-AAAA-MM-DD.dump
param([Parameter(Mandatory = $true)][string]$Arquivo)
. (Join-Path $PSScriptRoot "comum.ps1")
if (-not (Test-Path $Arquivo)) { throw "Arquivo não encontrado: $Arquivo" }
$resp = Read-Host "Isto troca TODOS os dados atuais pelos de $Arquivo. Digite RESTAURAR para continuar"
if ($resp -ne "RESTAURAR") { Escrever "Cancelado."; exit 1 }
& (Join-Path $PSScriptRoot "parar.ps1")
& docker @Compose up -d banco
Start-Sleep -Seconds 10
& docker @Compose cp $Arquivo banco:/tmp/restaurar.dump
& docker @Compose exec -T banco pg_restore -U arena -d arena --clean --if-exists /tmp/restaurar.dump
& docker @Compose exec -T banco rm -f /tmp/restaurar.dump
& (Join-Path $PSScriptRoot "iniciar.ps1")
Escrever "Backup restaurado."
