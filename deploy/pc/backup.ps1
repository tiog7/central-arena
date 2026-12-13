# Backup do banco agora (modo PC sem Docker). O vigia chama sozinho todo dia às 3h.
# Guarda os últimos 14 em C:\CentralArena\backups (ou PASTA_BACKUP_PC do .env). Nada vai para a internet.
. (Join-Path $PSScriptRoot "comum.ps1")
$vars = Ler-Env
$pasta = if ($vars['PASTA_BACKUP_PC']) { $vars['PASTA_BACKUP_PC'] } else { Join-Path $Base "backups" }
New-Item -ItemType Directory -Force -Path $pasta | Out-Null
if (-not $PgBin) { Escrever "PostgreSQL não encontrado."; exit 1 }
$arq = Join-Path $pasta ("arena-{0:yyyy-MM-dd}.dump" -f (Get-Date))
$env:PGPASSWORD = $vars['SENHA_BANCO']
& (Join-Path $PgBin "pg_dump.exe") -h 127.0.0.1 -p 5433 -U arena -d arena -Fc -f "$arq.tmp"
$ok = $LASTEXITCODE -eq 0
Remove-Item env:PGPASSWORD
if ($ok) {
  Move-Item -Force "$arq.tmp" $arq
  Escrever ("backup ok: {0} ({1} KB)" -f $arq, [math]::Round((Get-Item $arq).Length / 1KB))
  Get-ChildItem $pasta -Filter "arena-*.dump" | Sort-Object Name -Descending | Select-Object -Skip 14 | Remove-Item
  exit 0
}
Remove-Item -ErrorAction SilentlyContinue "$arq.tmp"
Escrever "backup FALHOU"
Avisar-Ntfy "backup falhou" "O backup diário do banco não foi feito neste PC. Veja C:\CentralArena\logs\vigia-*.log"
exit 1
